import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { selectBalancedChunks, selectRelevantChunks } from '../services/retrievalService.js';
import { generateQuizQuestions, evaluateAndExplainAnswer } from '../services/geminiService.js';
import { evaluateDeterministicAnswer } from '../services/validationService.js';

const router = Router();

const GenerateQuizSchema = z.object({
  studySetId: z.string().min(1),
  title: z.string().trim().max(160).optional(),
  count: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).default(10),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  questionTypes: z
    .array(z.enum(['mcq', 'true_false', 'fill_blank']))
    .min(1)
    .default(['mcq', 'true_false', 'fill_blank']),
  focusTopics: z.array(z.string().trim()).optional().default([]),
});

const SmartRevisionSchema = z.object({
  studySetId: z.string().min(1),
  mode: z.enum(['missed_questions', 'weak_topics']),
  count: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).default(5),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
});

const SubmitAnswerSchema = z.object({
  questionId: z.string().min(1),
  userAnswer: z.string().trim().min(1, 'Please select or enter an answer before submitting.'),
});

function getChunksForStudySet(db, studySetId) {
  return db
    .prepare(`
      SELECT c.*, f.relative_path, f.original_name
      FROM note_chunks c
      JOIN uploaded_files f ON f.id = c.file_id
      WHERE c.study_set_id = ? AND f.status = 'ready'
      ORDER BY f.relative_path ASC, c.chunk_index ASC
    `)
    .all(studySetId);
}

function insertQuizWithQuestions(db, { studySetId, title, mode, difficulty, requestedCount, questionTypes, focusTopics, questions }) {
  const quizId = randomUUID();
  const startedAt = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO quizzes (
        id, study_set_id, title, mode, difficulty, requested_count, actual_count,
        question_types, focus_topics, status, score, total_questions, accuracy, time_taken_seconds, started_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', 0, ?, 0, 0, ?)
    `).run(
      quizId,
      studySetId,
      title,
      mode,
      difficulty,
      requestedCount,
      questions.length,
      JSON.stringify(questionTypes),
      JSON.stringify(focusTopics || []),
      questions.length,
      startedAt
    );

    const insertQ = db.prepare(`
      INSERT INTO quiz_questions (
        id, quiz_id, question_index, type, question_text, options_json,
        correct_answer, acceptable_answers_json, topic, source_file, source_section,
        source_excerpt, base_explanation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    questions.forEach((q, idx) => {
      insertQ.run(
        randomUUID(),
        quizId,
        idx,
        q.type,
        q.question,
        JSON.stringify(q.options || []),
        q.correctAnswer,
        JSON.stringify(q.acceptableAnswers || []),
        q.topic,
        q.sourceFile,
        q.sourceSection,
        q.sourceExcerpt || '',
        q.explanation
      );
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return quizId;
}

router.post('/generate', async (req, res, next) => {
  try {
    const parsed = GenerateQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quiz settings.' });
    }

    const { studySetId, count, difficulty, questionTypes, focusTopics } = parsed.data;
    const db = getDb();

    const studySet = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(studySetId);
    if (!studySet) {
      return res.status(404).json({ error: 'Study set not found.' });
    }

    const allChunks = getChunksForStudySet(db, studySetId);
    if (allChunks.length === 0) {
      return res.status(400).json({
        error: 'No readable study notes found in this study set. Upload PDF, DOCX, PPTX, or TXT files first.',
      });
    }

    const prevQuestions = db
      .prepare(`
        SELECT qq.question_text
        FROM quiz_questions qq
        JOIN quizzes q ON q.id = qq.quiz_id
        WHERE q.study_set_id = ?
      `)
      .all(studySetId)
      .map((r) => r.question_text);

    const selectedChunks =
      focusTopics.length > 0
        ? selectRelevantChunks(allChunks, focusTopics.join(' '), 18, 48000)
        : selectBalancedChunks(allChunks, 48000);

    const generated = await generateQuizQuestions({
      chunks: selectedChunks,
      count,
      difficulty,
      questionTypes,
      existingQuestions: prevQuestions,
      focusTopics,
    });

    if (generated.length === 0) {
      return res.status(422).json({
        error: 'Could not generate validated questions from the uploaded notes. Try uploading more detailed notes.',
      });
    }

    const quizTitle =
      parsed.data.title ||
      `${studySet.name} — ${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} Quiz`;

    const quizId = insertQuizWithQuestions(db, {
      studySetId,
      title: quizTitle,
      mode: 'standard',
      difficulty,
      requestedCount: count,
      questionTypes,
      focusTopics,
      questions: generated,
    });

    res.status(201).json({
      quizId,
      title: quizTitle,
      totalQuestions: generated.length,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/smart-revision', async (req, res, next) => {
  try {
    const parsed = SmartRevisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Smart Revision request.' });
    }

    const { studySetId, mode, count, difficulty } = parsed.data;
    const db = getDb();
    const studySet = db.prepare(`SELECT * FROM study_sets WHERE id = ?`).get(studySetId);
    if (!studySet) {
      return res.status(404).json({ error: 'Study set not found.' });
    }

    const allChunks = getChunksForStudySet(db, studySetId);
    if (allChunks.length === 0) {
      return res.status(400).json({ error: 'No readable notes available in this study set.' });
    }

    const missedRows = db
      .prepare(`
        SELECT qq.*
        FROM quiz_questions qq
        JOIN quizzes q ON q.id = qq.quiz_id
        WHERE q.study_set_id = ? AND qq.is_correct = 0
        ORDER BY qq.answered_at DESC
      `)
      .all(studySetId);

    const topicRows = db
      .prepare(`
        SELECT
          qq.topic,
          COUNT(*) AS total,
          SUM(CASE WHEN qq.is_correct = 1 THEN 1 ELSE 0 END) AS correct
        FROM quiz_questions qq
        JOIN quizzes q ON q.id = qq.quiz_id
        WHERE q.study_set_id = ? AND qq.is_correct IS NOT NULL
        GROUP BY qq.topic
      `)
      .all(studySetId);

    const weakTopics = topicRows
      .filter((t) => t.total > 0 && (t.correct / t.total) * 100 < 75)
      .sort((a, b) => a.correct / a.total - b.correct / b.total)
      .map((t) => t.topic);

    if (mode === 'missed_questions' && missedRows.length === 0) {
      return res.status(400).json({
        error: 'No missed questions found yet! Complete a quiz with at least one incorrect answer first.',
      });
    }

    if (mode === 'weak_topics' && weakTopics.length === 0 && missedRows.length === 0) {
      return res.status(400).json({
        error: 'No weak topics detected yet! Complete a quiz first so we can analyze your topic mastery.',
      });
    }

    const targetTopics =
      weakTopics.length > 0
        ? weakTopics
        : Array.from(new Set(missedRows.map((m) => m.topic))).slice(0, 6);

    const queryText = [
      ...targetTopics,
      ...missedRows.slice(0, 8).map((m) => `${m.topic} ${m.source_section}`),
    ].join(' ');

    const relevantChunks = selectRelevantChunks(allChunks, queryText, 18, 48000);

    const existingStems = db
      .prepare(`
        SELECT qq.question_text
        FROM quiz_questions qq
        JOIN quizzes q ON q.id = qq.quiz_id
        WHERE q.study_set_id = ?
      `)
      .all(studySetId)
      .map((r) => r.question_text);

    const generated = await generateQuizQuestions({
      chunks: relevantChunks,
      count,
      difficulty,
      questionTypes: ['mcq', 'true_false', 'fill_blank'],
      existingQuestions: existingStems,
      focusTopics: targetTopics,
      missedQuestionsContext: mode === 'missed_questions' ? missedRows : [],
    });

    if (generated.length === 0) {
      return res.status(422).json({
        error: 'Unable to generate Smart Revision questions from your notes. Please try again.',
      });
    }

    const label = mode === 'missed_questions' ? 'Smart Revision (Missed Concepts)' : 'Weak Topics Practice';
    const quizTitle = `${studySet.name} — ${label}`;

    const quizId = insertQuizWithQuestions(db, {
      studySetId,
      title: quizTitle,
      mode: mode === 'missed_questions' ? 'smart_revision_missed' : 'smart_revision_weak_topics',
      difficulty,
      requestedCount: count,
      questionTypes: ['mcq', 'true_false', 'fill_blank'],
      focusTopics: targetTopics,
      questions: generated,
    });

    res.status(201).json({
      quizId,
      title: quizTitle,
      focusTopics: targetTopics,
      totalQuestions: generated.length,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:quizId', (req, res) => {
  const db = getDb();
  const quiz = db.prepare(`SELECT * FROM quizzes WHERE id = ?`).get(req.params.quizId);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz not found.' });
  }

  const studySet = db.prepare(`SELECT id, name FROM study_sets WHERE id = ?`).get(quiz.study_set_id);

  const rows = db
    .prepare(`SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY question_index ASC`)
    .all(quiz.id);

  // CRITICAL: Never expose correctAnswer or explanations for unanswered questions
  const sanitizedQuestions = rows.map((row) => {
    const isAnswered = row.answered_at !== null;
    const base = {
      id: row.id,
      questionIndex: row.question_index,
      type: row.type,
      question: row.question_text,
      options: JSON.parse(row.options_json || '[]'),
      topic: row.topic,
      answered: isAnswered,
    };

    if (!isAnswered) {
      return base;
    }

    return {
      ...base,
      userAnswer: row.user_answer,
      isCorrect: row.is_correct === 1,
      correctAnswer: row.correct_answer,
      sourceFile: row.source_file,
      sourceSection: row.source_section,
      sourceExcerpt: row.source_excerpt,
      feedback: row.ai_feedback_json ? JSON.parse(row.ai_feedback_json) : null,
    };
  });

  res.json({
    quiz: {
      ...quiz,
      questionTypes: JSON.parse(quiz.question_types || '[]'),
      focusTopics: JSON.parse(quiz.focus_topics || '[]'),
      studySetName: studySet?.name || 'Study Set',
    },
    questions: sanitizedQuestions,
  });
});

router.post('/:quizId/answer', async (req, res, next) => {
  try {
    const parsed = SubmitAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid answer submission.' });
    }

    const { questionId, userAnswer } = parsed.data;
    const db = getDb();

    const quiz = db.prepare(`SELECT * FROM quizzes WHERE id = ?`).get(req.params.quizId);
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found.' });
    }

    const questionRow = db
      .prepare(`SELECT * FROM quiz_questions WHERE id = ? AND quiz_id = ?`)
      .get(questionId, quiz.id);

    if (!questionRow) {
      return res.status(404).json({ error: 'Question not found in this quiz.' });
    }

    // If already answered, return stored evaluation idempotently
    if (questionRow.answered_at !== null) {
      return res.json({
        questionId: questionRow.id,
        isCorrect: questionRow.is_correct === 1,
        userAnswer: questionRow.user_answer,
        correctAnswer: questionRow.correct_answer,
        sourceFile: questionRow.source_file,
        sourceSection: questionRow.source_section,
        sourceExcerpt: questionRow.source_excerpt,
        feedback: questionRow.ai_feedback_json ? JSON.parse(questionRow.ai_feedback_json) : null,
      });
    }

    const { isCorrect: deterministicCorrect, needsSemanticCheck } = evaluateDeterministicAnswer(
      questionRow,
      userAnswer
    );

    const allChunks = getChunksForStudySet(db, quiz.study_set_id);
    const contextChunks = selectRelevantChunks(
      allChunks,
      `${questionRow.topic} ${questionRow.question_text} ${questionRow.correct_answer} ${userAnswer}`,
      6,
      14000
    );

    const feedback = await evaluateAndExplainAnswer({
      questionRow,
      userAnswer,
      deterministicCorrect,
      needsSemanticCheck,
      contextChunks,
    });

    const isCorrectInt = feedback.isCorrect ? 1 : 0;
    const answeredAt = new Date().toISOString();

    db.prepare(`
      UPDATE quiz_questions
      SET user_answer = ?, is_correct = ?, ai_feedback_json = ?, answered_at = ?
      WHERE id = ?
    `).run(userAnswer, isCorrectInt, JSON.stringify(feedback), answeredAt, questionRow.id);

    // Recalculate running quiz score
    const stats = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_count,
          SUM(CASE WHEN answered_at IS NOT NULL THEN 1 ELSE 0 END) AS answered_count
        FROM quiz_questions
        WHERE quiz_id = ?
      `)
      .get(quiz.id);

    const score = stats?.correct_count || 0;
    const accuracy = stats?.total > 0 ? Math.round((score / stats.total) * 1000) / 10 : 0;

    db.prepare(`UPDATE quizzes SET score = ?, accuracy = ? WHERE id = ?`).run(score, accuracy, quiz.id);

    res.json({
      questionId: questionRow.id,
      isCorrect: feedback.isCorrect,
      userAnswer,
      correctAnswer: questionRow.correct_answer,
      sourceFile: questionRow.source_file,
      sourceSection: questionRow.source_section,
      sourceExcerpt: questionRow.source_excerpt,
      feedback,
      quizProgress: {
        answeredCount: stats?.answered_count || 0,
        totalQuestions: stats?.total || quiz.total_questions,
        score,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:quizId/complete', (req, res) => {
  const db = getDb();
  const quiz = db.prepare(`SELECT * FROM quizzes WHERE id = ?`).get(req.params.quizId);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz not found.' });
  }

  const timeTakenSeconds = Math.max(0, Math.round(Number(req.body?.timeTakenSeconds || 0)));
  const stats = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_count
      FROM quiz_questions
      WHERE quiz_id = ?
    `)
    .get(quiz.id);

  const total = stats?.total || quiz.total_questions || 1;
  const score = stats?.correct_count || 0;
  const accuracy = Math.round((score / total) * 1000) / 10;
  const completedAt = quiz.completed_at || new Date().toISOString();

  db.prepare(`
    UPDATE quizzes
    SET status = 'completed', score = ?, accuracy = ?, time_taken_seconds = ?, completed_at = ?
    WHERE id = ?
  `).run(score, accuracy, timeTakenSeconds || quiz.time_taken_seconds, completedAt, quiz.id);

  res.json({
    quizId: quiz.id,
    status: 'completed',
    score,
    totalQuestions: total,
    accuracy,
    timeTakenSeconds: timeTakenSeconds || quiz.time_taken_seconds,
  });
});

router.get('/:quizId/results', (req, res) => {
  const db = getDb();
  const quiz = db.prepare(`SELECT * FROM quizzes WHERE id = ?`).get(req.params.quizId);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz not found.' });
  }

  const studySet = db.prepare(`SELECT id, name FROM study_sets WHERE id = ?`).get(quiz.study_set_id);
  const questions = db
    .prepare(`SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY question_index ASC`)
    .all(quiz.id);

  const topicMap = new Map();
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const review = questions.map((q) => {
    const isAnswered = q.answered_at !== null;
    const isCorrect = q.is_correct === 1;
    if (!isAnswered) unansweredCount++;
    else if (isCorrect) correctCount++;
    else incorrectCount++;

    const entry = topicMap.get(q.topic) || { topic: q.topic, total: 0, correct: 0, incorrect: 0 };
    entry.total++;
    if (isCorrect) entry.correct++;
    else entry.incorrect++;
    topicMap.set(q.topic, entry);

    return {
      id: q.id,
      questionIndex: q.question_index,
      type: q.type,
      question: q.question_text,
      options: JSON.parse(q.options_json || '[]'),
      topic: q.topic,
      userAnswer: q.user_answer,
      isCorrect,
      answered: isAnswered,
      correctAnswer: q.correct_answer,
      sourceFile: q.source_file,
      sourceSection: q.source_section,
      sourceExcerpt: q.source_excerpt,
      baseExplanation: q.base_explanation,
      feedback: q.ai_feedback_json ? JSON.parse(q.ai_feedback_json) : null,
    };
  });

  const topicBreakdown = Array.from(topicMap.values()).map((t) => ({
    ...t,
    accuracy: Math.round((t.correct / Math.max(1, t.total)) * 1000) / 10,
  }));

  const weakTopics = topicBreakdown.filter((t) => t.accuracy < 70);

  res.json({
    quiz: {
      ...quiz,
      questionTypes: JSON.parse(quiz.question_types || '[]'),
      focusTopics: JSON.parse(quiz.focus_topics || '[]'),
      studySetName: studySet?.name || 'Study Set',
    },
    summary: {
      score: correctCount,
      totalQuestions: questions.length,
      percentage: Math.round((correctCount / Math.max(1, questions.length)) * 1000) / 10,
      accuracy: quiz.accuracy,
      correctCount,
      incorrectCount,
      unansweredCount,
      timeTakenSeconds: quiz.time_taken_seconds,
      avgSecondsPerQuestion:
        questions.length > 0 ? Math.round(quiz.time_taken_seconds / questions.length) : 0,
    },
    topicBreakdown,
    weakTopics,
    questions: review,
  });
});

export default router;
