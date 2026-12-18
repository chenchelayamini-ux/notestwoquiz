import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { selectRelevantChunks } from '../services/retrievalService.js';
import { answerNotesQuestion } from '../services/geminiService.js';

const router = Router();

const ChatMessageSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a question about your notes.').max(2000),
});

router.get('/:studySetId', (req, res) => {
  const db = getDb();
  const studySet = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(req.params.studySetId);
  if (!studySet) {
    return res.status(404).json({ error: 'Study set not found.' });
  }

  const messages = db
    .prepare(`
      SELECT id, study_set_id, role, content, sources_json, missing_info, created_at
      FROM chat_messages
      WHERE study_set_id = ?
      ORDER BY created_at ASC
    `)
    .all(req.params.studySetId)
    .map((m) => ({
      id: m.id,
      studySetId: m.study_set_id,
      role: m.role,
      content: m.content,
      sources: JSON.parse(m.sources_json || '[]'),
      missingInfo: m.missing_info === 1,
      createdAt: m.created_at,
    }));

  res.json({ studySet, messages });
});

router.post('/:studySetId', async (req, res, next) => {
  try {
    const parsed = ChatMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
    }

    const db = getDb();
    const studySet = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(req.params.studySetId);
    if (!studySet) {
      return res.status(404).json({ error: 'Study set not found.' });
    }

    const chunks = db
      .prepare(`
        SELECT c.*, f.relative_path, f.original_name
        FROM note_chunks c
        JOIN uploaded_files f ON f.id = c.file_id
        WHERE c.study_set_id = ? AND f.status = 'ready'
      `)
      .all(studySet.id);

    if (chunks.length === 0) {
      return res.status(400).json({
        error: 'Upload readable notes to this study set before chatting with Ask Your Notes.',
      });
    }

    const userMsgId = randomUUID();
    const userCreatedAt = new Date().toISOString();

    const historyRows = db
      .prepare(`
        SELECT role, content
        FROM chat_messages
        WHERE study_set_id = ?
        ORDER BY created_at DESC
        LIMIT 8
      `)
      .all(studySet.id)
      .reverse();

    const relevantChunks = selectRelevantChunks(chunks, parsed.data.message, 10, 32000);
    const aiReply = await answerNotesQuestion({
      question: parsed.data.message,
      chatHistory: historyRows,
      contextChunks: relevantChunks,
    });

    const assistantMsgId = randomUUID();
    const assistantCreatedAt = new Date(Date.now() + 1).toISOString();

    const insertMsg = db.prepare(`
      INSERT INTO chat_messages (id, study_set_id, role, content, sources_json, missing_info, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertMsg.run(userMsgId, studySet.id, 'user', parsed.data.message, '[]', 0, userCreatedAt);
    insertMsg.run(
      assistantMsgId,
      studySet.id,
      'assistant',
      aiReply.answer,
      JSON.stringify(aiReply.sources || []),
      aiReply.missingInfo ? 1 : 0,
      assistantCreatedAt
    );

    res.status(201).json({
      userMessage: {
        id: userMsgId,
        studySetId: studySet.id,
        role: 'user',
        content: parsed.data.message,
        sources: [],
        missingInfo: false,
        createdAt: userCreatedAt,
      },
      assistantMessage: {
        id: assistantMsgId,
        studySetId: studySet.id,
        role: 'assistant',
        content: aiReply.answer,
        sources: aiReply.sources || [],
        missingInfo: Boolean(aiReply.missingInfo),
        createdAt: assistantCreatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:studySetId', (req, res) => {
  const db = getDb();
  db.prepare(`DELETE FROM chat_messages WHERE study_set_id = ?`).run(req.params.studySetId);
  res.json({ cleared: true });
});

export default router;
