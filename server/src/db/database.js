import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

let dbInstance = null;

export function getDb(customPath = null) {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const targetPath = customPath || config.dbPath;
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  try {
    db.exec('PRAGMA journal_mode = WAL;');
  } catch {
    // Fallback to default journal mode on ephemeral/serverless filesystems
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS study_sets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      id TEXT PRIMARY KEY,
      study_set_id TEXT NOT NULL REFERENCES study_sets(id) ON DELETE CASCADE,
      original_name TEXT NOT NULL,
      relative_path TEXT NOT NULL,
      extension TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      char_count INTEGER DEFAULT 0,
      page_or_section_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS note_chunks (
      id TEXT PRIMARY KEY,
      study_set_id TEXT NOT NULL REFERENCES study_sets(id) ON DELETE CASCADE,
      file_id TEXT NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      source_label TEXT NOT NULL,
      content TEXT NOT NULL,
      char_count INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chunks_study_set ON note_chunks(study_set_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_file ON note_chunks(file_id);

    CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      study_set_id TEXT NOT NULL REFERENCES study_sets(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'standard',
      difficulty TEXT NOT NULL,
      requested_count INTEGER NOT NULL,
      actual_count INTEGER NOT NULL,
      question_types TEXT NOT NULL,
      focus_topics TEXT DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'in_progress',
      score INTEGER DEFAULT 0,
      total_questions INTEGER NOT NULL,
      accuracy REAL DEFAULT 0,
      time_taken_seconds INTEGER DEFAULT 0,
      started_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_quizzes_study_set ON quizzes(study_set_id);

    CREATE TABLE IF NOT EXISTS quiz_questions (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      question_index INTEGER NOT NULL,
      type TEXT NOT NULL,
      question_text TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      acceptable_answers_json TEXT DEFAULT '[]',
      topic TEXT NOT NULL,
      source_file TEXT NOT NULL,
      source_section TEXT NOT NULL,
      source_excerpt TEXT DEFAULT '',
      base_explanation TEXT NOT NULL,
      user_answer TEXT,
      is_correct INTEGER,
      ai_feedback_json TEXT,
      answered_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_questions_quiz ON quiz_questions(quiz_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      study_set_id TEXT NOT NULL REFERENCES study_sets(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      sources_json TEXT DEFAULT '[]',
      missing_info INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_study_set ON chat_messages(study_set_id);
  `);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function resetDbForTests() {
  dbInstance = null;
}
