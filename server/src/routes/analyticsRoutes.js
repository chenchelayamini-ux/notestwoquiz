import { Router } from 'express';
import { getDb } from '../db/database.js';

const router = Router();

router.get('/overview', (req, res) => {
  const db = getDb();
  const studySetId = req.query.studySetId ? String(req.query.studySetId) : null;

  const setFilter = studySetId ? 'WHERE q.study_set_id = ?' : '';
  const setArgs = studySetId ? [studySetId] : [];

  const totals = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM study_sets) AS total_study_sets,
        (SELECT COUNT(*) FROM uploaded_files WHERE status = 'ready' ${studySetId ? 'AND study_set_id = ?' : ''}) AS ready_files,
        (SELECT COUNT(*) FROM quizzes q ${setFilter}) AS total_quizzes,
        (SELECT COUNT(*) FROM quizzes q ${setFilter ? `${setFilter} AND` : 'WHERE'} q.status = 'completed') AS completed_quizzes,
        (SELECT ROUND(AVG(q.accuracy), 1) FROM quizzes q ${setFilter ? `${setFilter} AND` : 'WHERE'} q.status = 'completed') AS avg_accuracy,
        (SELECT COALESCE(SUM(q.time_taken_seconds), 0) FROM quizzes q ${setFilter ? `${setFilter} AND` : 'WHERE'} q.status = 'completed') AS total_study_seconds
    `)
    .get(...(studySetId ? [studySetId, studySetId, studySetId, studySetId, studySetId] : []));

  const recentQuizzes = db
    .prepare(`
      SELECT q.*, s.name AS study_set_name
      FROM quizzes q
      JOIN study_sets s ON s.id = q.study_set_id
      ${setFilter}
      ORDER BY q.started_at DESC
      LIMIT 20
    `)
    .all(...setArgs)
    .map((q) => ({
      ...q,
      questionTypes: JSON.parse(q.question_types || '[]'),
      focusTopics: JSON.parse(q.focus_topics || '[]'),
    }));

  const attemptTrend = db
    .prepare(`
      SELECT q.id, q.title, q.mode, q.difficulty, q.score, q.total_questions, q.accuracy, q.time_taken_seconds, q.completed_at
      FROM quizzes q
      ${setFilter ? `${setFilter} AND` : 'WHERE'} q.status = 'completed'
      ORDER BY q.completed_at ASC
      LIMIT 25
    `)
    .all(...setArgs);

  const topicStats = db
    .prepare(`
      SELECT
        qq.topic,
        q.study_set_id,
        s.name AS study_set_name,
        COUNT(*) AS total,
        SUM(CASE WHEN qq.is_correct = 1 THEN 1 ELSE 0 END) AS correct,
        SUM(CASE WHEN qq.is_correct = 0 THEN 1 ELSE 0 END) AS incorrect
      FROM quiz_questions qq
      JOIN quizzes q ON q.id = qq.quiz_id
      JOIN study_sets s ON s.id = q.study_set_id
      ${setFilter ? `${setFilter} AND` : 'WHERE'} qq.is_correct IS NOT NULL
      GROUP BY qq.topic, q.study_set_id
      ORDER BY (CAST(SUM(CASE WHEN qq.is_correct = 1 THEN 1 ELSE 0 END) AS REAL) / COUNT(*)) ASC, total DESC
    `)
    .all(...setArgs)
    .map((t) => ({
      ...t,
      accuracy: Math.round((t.correct / Math.max(1, t.total)) * 1000) / 10,
    }));

  const weakTopics = topicStats.filter((t) => t.accuracy < 70);

  const missedCountRow = db
    .prepare(`
      SELECT COUNT(*) AS missed_count
      FROM quiz_questions qq
      JOIN quizzes q ON q.id = qq.quiz_id
      ${setFilter ? `${setFilter} AND` : 'WHERE'} qq.is_correct = 0
    `)
    .get(...setArgs);

  res.json({
    totals: {
      totalStudySets: totals?.total_study_sets || 0,
      readyFiles: totals?.ready_files || 0,
      totalQuizzes: totals?.total_quizzes || 0,
      completedQuizzes: totals?.completed_quizzes || 0,
      avgAccuracy: totals?.avg_accuracy ?? 0,
      totalStudySeconds: totals?.total_study_seconds || 0,
      missedQuestionsCount: missedCountRow?.missed_count || 0,
    },
    attemptTrend,
    topicStats,
    weakTopics,
    recentQuizzes,
  });
});

export default router;
