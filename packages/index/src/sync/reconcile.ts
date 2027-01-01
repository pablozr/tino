import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { MTIME_SETTLE_MS, conceptLabel, courseIdSchema, lessonIdSchema, parseReviewCardKey, resolveTrailUnits, summarizeSession } from "@tino/core";
import type { Course, DiscoveryEntry, IndexSource, KnownManifestEntry, IndexSyncReport, Lesson, Result, VaultManifestEntry } from "@tino/core";

type ConceptRow = [courseId: string, conceptId: string, label: string, requiresId: string, requiresLabel: string];
type Loaded = { entry: VaultManifestEntry; title: string | null; issue: string | null; course?: Course; lesson?: Lesson; discovery?: DiscoveryEntry };

const knownRowsSchema = z.array(z.object({ path: z.string(), sha256: z.string(), kind: z.string(), course_id: z.string().nullable(), mtime_ms: z.number(), size: z.number(), indexed_at: z.string() }));
const countSchema = z.object({ n: z.number() });

/**
 * Compara o manifesto do vault com `documents` e aplica só a diferença, numa transação.
 * Com `reuseStamps`, o vault pula o hash dos arquivos cujo tamanho e mtime batem com o que está indexado.
 */
export async function reconcile(db: DatabaseSync, source: IndexSource, now: Date, reuseStamps = false): Promise<IndexSyncReport> {
  const started = performance.now();
  const stamp = now.toISOString();
  const known = new Map(knownRowsSchema.parse(db.prepare("SELECT path, sha256, kind, course_id, mtime_ms, size, indexed_at FROM documents").all()).map((row) => [row.path, row]));
  const stamps = reuseStamps
    ? new Map<string, KnownManifestEntry>(
        [...known].map(([path, row]) => [path, { sha256: row.sha256, mtimeMs: row.mtime_ms, size: row.size, hashedAtMs: Date.parse(row.indexed_at) }]),
      )
    : undefined;
  const manifest = await source.manifest(stamps);
  const present = new Set(manifest.map((entry) => entry.path));
  const presentKinds = new Set(manifest.map((entry) => entry.kind));
  const presentCourses = new Set(manifest.filter((entry) => entry.kind === "course").map((entry) => entry.courseId));
  const presentLessons = new Set(manifest.filter((entry) => entry.kind === "lesson").map((entry) => `${entry.courseId}/${entry.lessonId}`));
  const removed = [...known.values()].filter((row) => !present.has(row.path));
  const changed = manifest.filter((entry) => known.get(entry.path)?.sha256 !== entry.sha256);
  const touchedKinds = new Set([...removed.map((row) => row.kind), ...changed.map((entry) => entry.kind)]);

  // Leituras fora da transação: o banco só fica travado enquanto grava.
  const loaded: Loaded[] = [];
  const loadedCourses = new Map<string, Result<Course>>();
  const loadedLessons = new Map<string, Result<Lesson>>();
  for (const entry of changed) {
    if (entry.kind === "course") {
      const courseId = courseIdSchema.parse(entry.courseId);
      const result = await source.readCourse(courseId);
      loadedCourses.set(courseId, result);
      loaded.push(result.ok ? { entry, title: result.value.title, issue: null, course: result.value } : { entry, title: null, issue: result.error.message });
    } else if (entry.kind === "lesson") {
      const ref = { courseId: courseIdSchema.parse(entry.courseId), lessonId: lessonIdSchema.parse(entry.lessonId) };
      const result = await source.readLesson(ref);
      loadedLessons.set(`${ref.courseId}/${ref.lessonId}`, result);
      loaded.push(result.ok ? { entry, title: result.value.title, issue: null, lesson: result.value } : { entry, title: null, issue: result.error.message });
    } else if (entry.kind === "discovery") {
      const result = await source.readDiscovery(entry.path);
      loaded.push(result.ok ? { entry, title: result.value.topic, issue: null, discovery: result.value } : { entry, title: null, issue: result.error.message });
    } else {
      loaded.push({ entry, title: null, issue: null });
    }
  }

  const sessionsDirty = touchedKinds.has("session") || touchedKinds.has("today");
  // Sessões são poucas e pequenas: quando qualquer uma muda, a tabela é refeita inteira.
  const sessions = sessionsDirty ? await source.listSessions("0000-01-01") : [];
  const today = sessionsDirty && presentKinds.has("today") ? await source.readToday() : null;
  const sessionDates = new Set(sessions.map((session) => session.date));
  const progress = touchedKinds.has("progress") && presentKinds.has("progress") ? await source.readProgress() : null;
  const assessments = touchedKinds.has("assessment") ? await source.listAssessments() : null;
  const reviewState = touchedKinds.has("review") && presentKinds.has("review") ? await source.readReviewState() : null;

  // Arestas de conceito: refeitas por curso sempre que o curso ou uma de suas aulas muda ou some.
  const dirtyCourses = new Set<string>();
  for (const row of removed) if ((row.kind === "course" || row.kind === "lesson") && row.course_id !== null) dirtyCourses.add(row.course_id);
  for (const entry of changed) if ((entry.kind === "course" || entry.kind === "lesson") && entry.courseId !== null) dirtyCourses.add(entry.courseId);
  const conceptRows = new Map<string, ConceptRow[]>();
  for (const courseId of dirtyCourses) {
    const rows: ConceptRow[] = [];
    // Registrado antes de ler: curso que sumiu fica com lista vazia e tem as arestas apagadas.
    conceptRows.set(courseId, rows);
    if (!presentCourses.has(courseId)) continue;
    const course = loadedCourses.get(courseId) ?? await source.readCourse(courseIdSchema.parse(courseId));
    if (!course.ok) continue;
    const written = course.value.outline.filter((item) => presentLessons.has(`${courseId}/${item.id}`));
    const read = await Promise.all(written.map(async ({ id }) => {
      const result = loadedLessons.get(`${courseId}/${id}`) ?? await source.readLesson({ courseId, lessonId: id });
      return [id, result] as const;
    }));
    const lessons = new Map<string, Lesson>();
    for (const [id, result] of read) if (result.ok) lessons.set(id, result.value);
    const nodes = resolveTrailUnits(course.value, lessons).flatMap((unit) => unit.nodes);
    const labels = new Map(nodes.map((node) => [node.id, node.label]));
    for (const node of nodes) {
      if (node.lessonOnly) continue;
      for (const r of node.requires) rows.push([course.value.id, node.id, node.label, r, labels.get(r) ?? conceptLabel(r)]);
    }
  }

  for (const doc of loaded) {
    if (doc.entry.kind === "session" && !sessionDates.has(doc.entry.date ?? "")) doc.issue = "sessão inválida";
    if (doc.entry.kind === "today" && today === null) doc.issue = "hoje.json inválido ou ausente";
  }

  // Preparadas uma vez: os laços abaixo só executam.
  const deleteDocument = db.prepare("DELETE FROM documents WHERE path = ?");
  const deleteSearch = db.prepare("DELETE FROM search WHERE path = ?");
  const deleteCourse = db.prepare("DELETE FROM courses WHERE path = ?");
  const deleteLesson = db.prepare("DELETE FROM lessons WHERE path = ?");
  const insertOutlineItem = db.prepare("INSERT INTO outline_items (course_id, position, lesson_id, title, minutes) VALUES (?, ?, ?, ?, ?)");
  const insertPrerequisite = db.prepare("INSERT INTO lesson_prerequisites (course_id, lesson_id, requires_lesson_id) VALUES (?, ?, ?)");
  const insertSessionItem = db.prepare("INSERT INTO session_items (date, item_id, kind, status, minutes, course_id, lesson_id) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const insertCompletion = db.prepare("INSERT INTO completions (course_id, lesson_id, completed_at) VALUES (?, ?, ?)");
  const upsertDocument = db.prepare(
    `INSERT INTO documents (path, kind, course_id, lesson_id, date, title, sha256, mtime_ms, size, valid, issue, indexed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET kind = excluded.kind, course_id = excluded.course_id, lesson_id = excluded.lesson_id,
       date = excluded.date, title = excluded.title, sha256 = excluded.sha256, mtime_ms = excluded.mtime_ms,
       size = excluded.size, valid = excluded.valid, issue = excluded.issue, indexed_at = excluded.indexed_at`,
  );
  const refreshStamp = db.prepare("UPDATE documents SET mtime_ms = ?, size = ?, indexed_at = ? WHERE path = ?");

  db.exec("BEGIN IMMEDIATE");
  try {
    // Conteúdo igual, mas com um carimbo que o vault não aceitaria para pular o hash: renova, senão o arquivo seria hasheado em toda passada.
    for (const entry of manifest) {
      const row = known.get(entry.path);
      if (row?.sha256 !== entry.sha256) continue;
      const stale = row.mtime_ms !== entry.mtimeMs || row.size !== entry.size || entry.mtimeMs >= Date.parse(row.indexed_at) - MTIME_SETTLE_MS;
      if (stale) refreshStamp.run(entry.mtimeMs, entry.size, stamp, entry.path);
    }

    for (const row of removed) {
      deleteDocument.run(row.path);
      deleteSearch.run(row.path);
    }

    for (const { entry, title, issue, course, lesson, discovery } of loaded) {
      upsertDocument.run(entry.path, entry.kind, entry.courseId, entry.lessonId, entry.date, title, entry.sha256, entry.mtimeMs, entry.size, issue === null ? 1 : 0, issue, stamp);
      deleteCourse.run(entry.path);
      deleteLesson.run(entry.path);
      deleteSearch.run(entry.path);

      if (course) {
        db.prepare("INSERT INTO courses (id, path, title, goal, created_at) VALUES (?, ?, ?, ?, ?)").run(course.id, entry.path, course.title, course.goal, course.createdAt);
        course.outline.forEach((item, position) => {
          insertOutlineItem.run(course.id, position, item.id, item.title, item.minutes ?? null);
        });
        const body = [course.goal, course.description, ...course.outline.map((item) => item.title)].join("\n");
        db.prepare("INSERT INTO search (path, kind, course_id, lesson_id, title, body) VALUES (?, 'course', ?, NULL, ?, ?)").run(entry.path, course.id, course.title, body);
      }

      if (lesson) {
        const courseId = courseIdSchema.parse(entry.courseId);
        db.prepare(
          `INSERT INTO lessons (course_id, lesson_id, path, title, summary, objective, minutes, exercise_kind, has_check)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(courseId, lesson.id, entry.path, lesson.title, lesson.summary, lesson.objective, lesson.minutes, lesson.exercise.kind, lesson.check ? 1 : 0);
        for (const required of lesson.prerequisites ?? []) {
          insertPrerequisite.run(courseId, lesson.id, required);
        }
        // Sem `rubric`, `check.answer` nem as respostas dos passos: o que o aluno ainda não viu não pode aparecer na busca.
        const steps = (lesson.steps ?? []).flatMap((step) => [step.title, step.text]);
        const body = [lesson.summary, lesson.objective, lesson.explanation, ...steps, lesson.example, lesson.exercise.prompt, lesson.check?.question ?? ""].join("\n");
        db.prepare("INSERT INTO search (path, kind, course_id, lesson_id, title, body) VALUES (?, 'lesson', ?, ?, ?, ?)").run(entry.path, courseId, lesson.id, lesson.title, body);
      }

      if (discovery) {
        const body = [discovery.brief, ...discovery.proposals.map((p) => [p.title, p.why, ...p.whatYouWillLearn].join("\n"))].join("\n\n");
        db.prepare("INSERT INTO search (path, kind, course_id, lesson_id, title, body) VALUES (?, 'discovery', NULL, NULL, ?, ?)").run(entry.path, discovery.topic, body);
      }
    }

    const insertConceptRequire = db.prepare("INSERT INTO concept_requires (course_id, concept_id, label, requires_id, requires_label) VALUES (?, ?, ?, ?, ?)");
    for (const [courseId, rows] of conceptRows) {
      db.prepare("DELETE FROM concept_requires WHERE course_id = ?").run(courseId);
      for (const row of rows) insertConceptRequire.run(...row);
    }

    if (sessionsDirty) {
      const paths = new Map(manifest.filter((entry) => entry.kind === "session").map((entry) => [entry.date, entry.path]));
      const todayPath = manifest.find((entry) => entry.kind === "today")?.path;
      db.exec("DELETE FROM sessions");
      // `hoje.json` vem por último e prevalece sobre `sessoes/<mesma data>.json`.
      const rows = sessions.map((session) => ({ path: paths.get(session.date), session }));
      if (today) rows.push({ path: todayPath, session: today });
      for (const { path, session } of rows) {
        if (path === undefined) continue;
        const summary = summarizeSession(session);
        db.prepare("DELETE FROM sessions WHERE date = ?").run(session.date);
        db.prepare(
          `INSERT INTO sessions (date, path, source, generation_state, items_total, items_done, minutes_planned, minutes_done)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(session.date, path, session.source, session.generation.state, summary.itemsTotal, summary.itemsDone, summary.minutesPlanned, summary.minutesDone);
        for (const item of session.items) {
          insertSessionItem.run(
            session.date, item.id, item.kind, item.status, item.minutes, item.lessonRef.courseId, item.lessonRef.lessonId,
          );
        }
      }
    }

    if (touchedKinds.has("progress")) {
      db.exec("DELETE FROM completions");
      for (const [key, value] of Object.entries(progress?.lessons ?? {})) {
        const [courseId, lessonId] = key.split("/");
        insertCompletion.run(courseId ?? "", lessonId ?? "", value.completedAt);
      }
    }

    if (assessments) {
      db.exec("DELETE FROM assessments");
      const insertAssessment = db.prepare("INSERT INTO assessments (id, course_id, lesson_id, card_id, status, score, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const a of assessments) {
        insertAssessment.run(a.id, a.item.courseId, a.item.lessonId, a.item.target === "card" ? a.item.cardId : null, a.status, a.score, a.answeredAt);
      }
      db.exec("DELETE FROM mistakes");
      const insertMistake = db.prepare("INSERT INTO mistakes (assessment_id, mistake_id, label, source, course_id, lesson_id, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const a of assessments) {
        if (a.status !== "corrigida" || !a.mistake) continue;
        insertMistake.run(a.id, a.mistake.id, a.mistake.label, a.mistake.source, a.item.courseId, a.item.lessonId, a.answeredAt);
      }
    }

    if (touchedKinds.has("review")) {
      db.exec("DELETE FROM review_cards");
      const insertReviewCard = db.prepare("INSERT INTO review_cards (key, course_id, lesson_id, card_id, kind, due, pending) VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const [key, card] of Object.entries(reviewState?.cards ?? {})) {
        const { courseId, lessonId, cardId } = parseReviewCardKey(key);
        insertReviewCard.run(key, courseId, lessonId, cardId, card.kind, card.fsrs.due, card.pendingAssessmentId === null ? 0 : 1);
      }
    }

    db.prepare("INSERT INTO meta (key, value) VALUES ('last_sync_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(stamp);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  const invalid = countSchema.parse(db.prepare("SELECT count(*) AS n FROM documents WHERE valid = 0").get()).n;
  const added = changed.filter((entry) => !known.has(entry.path)).length;
  return {
    scanned: manifest.length,
    added,
    updated: changed.length - added,
    removed: removed.length,
    invalid,
    durationMs: Math.round(performance.now() - started),
  };
}
