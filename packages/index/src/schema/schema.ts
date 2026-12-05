/** Sem migrações: ao subir este número, o banco é apagado e recriado. */
export const SCHEMA_VERSION = 5;

export const SCHEMA_SQL = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE documents (
  path TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('course','lesson','today','session','progress','profile','plan','discovery','assessment','review')),
  course_id TEXT, lesson_id TEXT, date TEXT, title TEXT,
  sha256 TEXT NOT NULL, mtime_ms INTEGER NOT NULL, size INTEGER NOT NULL,
  valid INTEGER NOT NULL CHECK (valid IN (0,1)), issue TEXT, indexed_at TEXT NOT NULL
);
CREATE INDEX documents_by_kind ON documents(kind, course_id);
CREATE TABLE courses (
  id TEXT PRIMARY KEY, path TEXT NOT NULL REFERENCES documents(path) ON DELETE CASCADE,
  title TEXT NOT NULL, goal TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE outline_items (
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE, position INTEGER NOT NULL,
  lesson_id TEXT NOT NULL, title TEXT NOT NULL, minutes INTEGER,
  PRIMARY KEY (course_id, lesson_id)
);
CREATE TABLE lessons (
  course_id TEXT NOT NULL, lesson_id TEXT NOT NULL,
  path TEXT NOT NULL REFERENCES documents(path) ON DELETE CASCADE,
  title TEXT NOT NULL, summary TEXT NOT NULL, objective TEXT NOT NULL, minutes INTEGER NOT NULL,
  exercise_kind TEXT NOT NULL, has_check INTEGER NOT NULL,
  PRIMARY KEY (course_id, lesson_id)
);
CREATE TABLE lesson_prerequisites (
  course_id TEXT NOT NULL, lesson_id TEXT NOT NULL, requires_lesson_id TEXT NOT NULL,
  PRIMARY KEY (course_id, lesson_id, requires_lesson_id),
  FOREIGN KEY (course_id, lesson_id) REFERENCES lessons(course_id, lesson_id) ON DELETE CASCADE
);
CREATE TABLE completions (
  course_id TEXT NOT NULL, lesson_id TEXT NOT NULL, completed_at TEXT NOT NULL,
  PRIMARY KEY (course_id, lesson_id)
);
CREATE TABLE sessions (
  date TEXT PRIMARY KEY, path TEXT NOT NULL REFERENCES documents(path) ON DELETE CASCADE,
  source TEXT NOT NULL, generation_state TEXT NOT NULL, items_total INTEGER NOT NULL, items_done INTEGER NOT NULL,
  minutes_planned INTEGER NOT NULL, minutes_done INTEGER NOT NULL
);
CREATE TABLE session_items (
  date TEXT NOT NULL REFERENCES sessions(date) ON DELETE CASCADE, item_id TEXT NOT NULL,
  kind TEXT NOT NULL, status TEXT NOT NULL, minutes INTEGER NOT NULL, course_id TEXT NOT NULL, lesson_id TEXT NOT NULL,
  PRIMARY KEY (date, item_id)
);
CREATE TABLE assessments (
  id TEXT PRIMARY KEY, course_id TEXT NOT NULL, lesson_id TEXT NOT NULL, card_id TEXT,
  status TEXT NOT NULL, score INTEGER, answered_at TEXT NOT NULL
);
CREATE TABLE review_cards (
  key TEXT PRIMARY KEY, course_id TEXT NOT NULL, lesson_id TEXT NOT NULL, card_id TEXT NOT NULL,
  kind TEXT NOT NULL, due TEXT NOT NULL, pending INTEGER NOT NULL CHECK (pending IN (0,1))
);
CREATE INDEX review_cards_by_due ON review_cards(due);
CREATE TABLE concept_requires (
  course_id TEXT NOT NULL, concept_id TEXT NOT NULL, label TEXT NOT NULL,
  requires_id TEXT NOT NULL, requires_label TEXT NOT NULL,
  PRIMARY KEY (course_id, concept_id, requires_id)
);
CREATE INDEX concept_requires_by_concept ON concept_requires(concept_id);
CREATE TABLE mistakes (
  assessment_id TEXT PRIMARY KEY, mistake_id TEXT NOT NULL, label TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('opcao','corretor')),
  course_id TEXT NOT NULL, lesson_id TEXT NOT NULL, answered_at TEXT NOT NULL
);
CREATE INDEX mistakes_by_id ON mistakes(mistake_id);
CREATE INDEX mistakes_by_course ON mistakes(course_id, answered_at);
CREATE VIRTUAL TABLE search USING fts5(
  path UNINDEXED, kind UNINDEXED, course_id UNINDEXED, lesson_id UNINDEXED,
  title, body, tokenize = 'unicode61 remove_diacritics 2'
);
`;
