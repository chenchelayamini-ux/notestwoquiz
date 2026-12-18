import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { getDb } from '../db/database.js';
import { extractFromFile } from '../services/extractors/index.js';

const router = Router();

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await fs.mkdir(config.uploadDir, { recursive: true });
      cb(null, config.uploadDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const safeExt = path.extname(file.originalname || '').replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `${randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: config.maxFileSizeBytes,
    files: 150,
  },
});

const CreateStudySetSchema = z.object({
  name: z.string().trim().min(2, 'Study set name must be at least 2 characters').max(120),
  description: z.string().trim().max(500).optional().default(''),
});

router.get('/', (req, res) => {
  const db = getDb();
  const sets = db
    .prepare(`
      SELECT
        s.id,
        s.name,
        s.description,
        s.created_at,
        COUNT(DISTINCT f.id) AS total_files,
        COUNT(DISTINCT CASE WHEN f.status = 'ready' THEN f.id END) AS ready_files,
        COUNT(DISTINCT CASE WHEN f.status = 'error' THEN f.id END) AS error_files,
        COALESCE(SUM(CASE WHEN f.status = 'ready' THEN f.char_count ELSE 0 END), 0) AS total_chars,
        (SELECT COUNT(*) FROM quizzes q WHERE q.study_set_id = s.id) AS quiz_count,
        (SELECT ROUND(AVG(q.accuracy), 1) FROM quizzes q WHERE q.study_set_id = s.id AND q.status = 'completed') AS avg_accuracy
      FROM study_sets s
      LEFT JOIN uploaded_files f ON f.study_set_id = s.id
      GROUP BY s.id
      ORDER BY s.created_at DESC
    `)
    .all();

  res.json({ studySets: sets });
});

router.post('/', (req, res) => {
  const parsed = CreateStudySetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid study set input.' });
  }

  const db = getDb();
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`INSERT INTO study_sets (id, name, description, created_at) VALUES (?, ?, ?, ?)`).run(
    id,
    parsed.data.name,
    parsed.data.description,
    createdAt
  );

  const created = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(id);
  res.status(201).json({ studySet: created });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const studySet = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(req.params.id);
  if (!studySet) {
    return res.status(404).json({ error: 'Study set not found.' });
  }

  const files = db
    .prepare(`
      SELECT id, study_set_id, original_name, relative_path, extension, size_bytes, status, error_message, char_count, page_or_section_count, created_at
      FROM uploaded_files
      WHERE study_set_id = ?
      ORDER BY created_at DESC, relative_path ASC
    `)
    .all(req.params.id);

  const chunkCountRow = db
    .prepare(`SELECT COUNT(*) AS count FROM note_chunks WHERE study_set_id = ?`)
    .get(req.params.id);

  res.json({
    studySet,
    files,
    totalChunks: chunkCountRow?.count || 0,
  });
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const info = db.prepare(`DELETE FROM study_sets WHERE id = ?`).run(req.params.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Study set not found.' });
  }
  res.json({ deleted: true });
});

router.post('/:id/files', upload.array('files', 150), async (req, res) => {
  const db = getDb();
  const studySet = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(req.params.id);

  if (!studySet) {
    // Cleanup uploaded temp files
    for (const file of req.files || []) {
      await fs.unlink(file.path).catch(() => {});
    }
    return res.status(404).json({ error: 'Study set not found.' });
  }

  const files = req.files || [];
  if (files.length === 0) {
    return res.status(400).json({ error: 'No files were uploaded.' });
  }

  let relativePaths = [];
  if (req.body.relativePaths) {
    try {
      const parsed = JSON.parse(req.body.relativePaths);
      if (Array.isArray(parsed)) relativePaths = parsed;
    } catch {
      if (Array.isArray(req.body.relativePaths)) relativePaths = req.body.relativePaths;
    }
  }

  const results = [];
  let readyCount = 0;
  let errorCount = 0;

  const insertFileStmt = db.prepare(`
    INSERT INTO uploaded_files (
      id, study_set_id, original_name, relative_path, extension, size_bytes,
      status, error_message, char_count, page_or_section_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertChunkStmt = db.prepare(`
    INSERT INTO note_chunks (
      id, study_set_id, file_id, chunk_index, source_label, content, char_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const relPath = (relativePaths[i] || file.originalname || 'unknown').replace(/\\/g, '/');
    const ext = path.extname(file.originalname || '').toLowerCase() || '(none)';
    const fileId = randomUUID();
    const createdAt = new Date().toISOString();

    try {
      const extracted = await extractFromFile(file.path, file.originalname);
      const totalChars = extracted.sections.reduce((sum, s) => sum + s.content.length, 0);

      db.exec('BEGIN');
      try {
        insertFileStmt.run(
          fileId,
          studySet.id,
          file.originalname,
          relPath,
          extracted.extension,
          file.size,
          'ready',
          null,
          totalChars,
          extracted.pageOrSectionCount,
          createdAt
        );

        extracted.sections.forEach((sec, idx) => {
          insertChunkStmt.run(
            randomUUID(),
            studySet.id,
            fileId,
            idx,
            sec.sourceLabel,
            sec.content,
            sec.content.length
          );
        });
        db.exec('COMMIT');
      } catch (dbErr) {
        db.exec('ROLLBACK');
        throw dbErr;
      }

      readyCount++;
      results.push({
        id: fileId,
        original_name: file.originalname,
        relative_path: relPath,
        extension: extracted.extension,
        size_bytes: file.size,
        status: 'ready',
        error_message: null,
        char_count: totalChars,
        page_or_section_count: extracted.pageOrSectionCount,
        created_at: createdAt,
      });
    } catch (err) {
      const errorMessage = err?.message || 'Failed to read or extract text from this file.';
      insertFileStmt.run(
        fileId,
        studySet.id,
        file.originalname,
        relPath,
        ext,
        file.size,
        'error',
        errorMessage,
        0,
        0,
        createdAt
      );
      errorCount++;
      results.push({
        id: fileId,
        original_name: file.originalname,
        relative_path: relPath,
        extension: ext,
        size_bytes: file.size,
        status: 'error',
        error_message: errorMessage,
        char_count: 0,
        page_or_section_count: 0,
        created_at: createdAt,
      });
    } finally {
      await fs.unlink(file.path).catch(() => {});
    }
  }

  res.status(201).json({
    uploaded: results,
    summary: {
      total: files.length,
      ready: readyCount,
      failed: errorCount,
    },
  });
});

router.get('/:id/files/:fileId/chunks', (req, res) => {
  const db = getDb();
  const file = db
    .prepare(`SELECT * FROM uploaded_files WHERE id = ? AND study_set_id = ?`)
    .get(req.params.fileId, req.params.id);

  if (!file) {
    return res.status(404).json({ error: 'File not found in this study set.' });
  }

  const chunks = db
    .prepare(`
      SELECT id, chunk_index, source_label, content, char_count
      FROM note_chunks
      WHERE file_id = ?
      ORDER BY chunk_index ASC
    `)
    .all(req.params.fileId);

  res.json({ file, chunks });
});

router.delete('/:id/files/:fileId', (req, res) => {
  const db = getDb();
  const info = db
    .prepare(`DELETE FROM uploaded_files WHERE id = ? AND study_set_id = ?`)
    .run(req.params.fileId, req.params.id);

  if (info.changes === 0) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.json({ deleted: true });
});

export default router;
