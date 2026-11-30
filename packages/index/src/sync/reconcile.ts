import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { courseIdSchema, lessonIdSchema, summarizeSession } from "@tino/core";
import type { Course, IndexSource, IndexSyncReport, Lesson, VaultManifestEntry } from "@tino/core";

type Loaded = { entry: VaultManifestEntry; title: string | null; issue: string | null; course?: Course; lesson?: Lesson };

const knownRowsSchema = z.array(z.object({ path: z.string(), sha256: z.string(), kind: z.string() }));
const countSchema = z.object({ n: z.number() });

/** Compara o manifesto do vault com `documents` e aplica só a diferença, numa transação. */
export async function reconcile(db: DatabaseSync, source: IndexSource, now: Date): Promise<IndexSyncReport> {
  const started = performance.now();
  const stamp = now.toISOString();
  const manifest = await source.manifest();
  const known = new Map(knownRowsSchema.parse(db.prepare("SELECT path, sha256, kind FROM documents").all()).map((row) => [row.path, row]));
  const present = new Set(manifest.map((entry) => entry.path));
  const removed = [...known.values()].filter((row) => !present.has(row.path));
  const changed = manifest.filter((entry) => known.get(entry.path)?.sha256 !== entry.sha256);
  const touchedKinds = new Set([...removed.map((row) => row.kind), ...changed.map((entry) => entry.kind)]);

  // Leituras fora da transação: o banco só fica travado enquanto grava.
  const loaded: Loaded[] = [];
  for (const entry of changed) {
    if (entry.kind === "course") {
      const result = await source.readCourse(courseIdSchema.parse(entry.courseId));
      loaded.push(result.ok ? { entry, title: result.value.title, issue: null, course: result.value } : { entry, title: null, issue: result.error.message });
    } else if (entry.kind === "lesson") {
      const ref = { courseId: courseIdSchema.parse(entry.courseId), lessonId: lessonIdSchema.parse(entry.lessonId) };
      const result = await source.readLesson(ref);
      loaded.push(result.ok ? { entry, title: result.value.title, issue: null, lesson: result.value } : { entry, title: null, issue: result.error.message });
    } else {
      loaded.push({ entry, title: null, issue: null });
    }
  }

  const sessionsDirty = touchedKinds.has("session") || touchedKinds.has("today");
  // Sessões são poucas e pequenas: quando qualquer uma muda, a tabela é refeita inteira.
  const sessions = sessionsDirty ? await source.listSessions("0000-01-01") : [];
  const today = sessionsDirty ? await source.readToday() : null;
  const sessionDates = new Set(sessions.map((session) => session.date));
  const progress = touchedKinds.has("progress") ? await source.readProgress() : null;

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
  const insertConcept = db.prepare("INSERT OR IGNORE INTO concepts (id) VALUES (?)");
  const insertLessonConcept = db.prepare("INSERT INTO lesson_concepts (course_id, lesson_id, concept_id) VALUES (?, ?, ?)");
  const insertSessionItem = db.prepare("INSERT INTO session_items (date, item_id, kind, status, minutes, course_id, lesson_id) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const insertCompletion = db.prepare("INSERT INTO completions (course_id, lesson_id, completed_at) VALUES (?, ?, ?)");
  const upsertDocument = db.prepare(
    `INSERT INTO documents (path, kind, course_id, lesson_id, date, title, sha256, mtime_ms, size, valid, issue, indexed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET kind = excluded.kind, course_id = excluded.course_id, lesson_id = excluded.lesson_id,
       date = excluded.date, title = excluded.title, sha256 = excluded.sha256, mtime_ms = excluded.mtime_ms,
       size = excluded.size, valid = excluded.valid, issue = excluded.issue, indexed_at = excluded.indexed_at`,
  );

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const row of removed) {
      deleteDocument.run(row.path);
      deleteSearch.run(row.path);
    }

    for (const { entry, title, issue, course, lesson } of loaded) {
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
        for (const concept of lesson.concepts ?? []) {
          insertConcept.run(concept);
          insertLessonConcept.run(courseId, lesson.id, concept);
        }
        // Sem `rubric` nem `check.answer`: o que o aluno ainda não viu não pode aparecer na busca.
        const body = [lesson.summary, lesson.objective, lesson.explanation, lesson.example, lesson.exercise.prompt, lesson.check?.question ?? ""].join("\n");
        db.prepare("INSERT INTO search (path, kind, course_id, lesson_id, title, body) VALUES (?, 'lesson', ?, ?, ?, ?)").run(entry.path, courseId, lesson.id, lesson.title, body);
      }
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

    if (progress) {
      db.exec("DELETE FROM completions");
      for (const [key, value] of Object.entries(progress.lessons)) {
        const [courseId, lessonId] = key.split("/");
        insertCompletion.run(courseId ?? "", lessonId ?? "", value.completedAt);
      }
    }

    if (touchedKinds.has("lesson") || touchedKinds.has("course")) {
      db.exec("DELETE FROM concept_edges");
      db.exec(
        `INSERT OR IGNORE INTO concept_edges (from_concept, to_concept, source)
         SELECT lc.concept_id, pc.concept_id, 'lesson-prerequisite'
         FROM lesson_prerequisites p
         JOIN lesson_concepts lc ON lc.course_id = p.course_id AND lc.lesson_id = p.lesson_id
         JOIN lesson_concepts pc ON pc.course_id = p.course_id AND pc.lesson_id = p.requires_lesson_id
         WHERE lc.concept_id <> pc.concept_id`,
      );
      db.exec("DELETE FROM concepts WHERE id NOT IN (SELECT concept_id FROM lesson_concepts)");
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
