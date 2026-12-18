import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  MessageSquareText,
  RefreshCw,
  Target,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Difficulty, QuestionCount, QuizResults } from '../types';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ScoreRing } from '../components/charts/ScoreRing';
import { TopicMasteryChart } from '../components/charts/PerformanceChart';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function ResultsPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();

  const [results, setResults] = useState<QuizResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revisionLoading, setRevisionLoading] = useState<string | null>(null);

  useEffect(() => {
    if (!quizId) return;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.getQuizResults(quizId);
        setResults(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load results.');
      } finally {
        setLoading(false);
      }
    })();
  }, [quizId]);

  const handleSmartRevision = async (mode: 'missed_questions' | 'weak_topics') => {
    if (!results) return;
    setRevisionLoading(mode);
    setError(null);
    try {
      const res = await api.generateSmartRevision({
        studySetId: results.quiz.study_set_id,
        mode,
        count: 5 as QuestionCount,
        difficulty: results.quiz.difficulty as Difficulty,
      });
      navigate(`/quiz/${res.quizId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start Smart Revision.');
    } finally {
      setRevisionLoading(null);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Analyzing Your Quiz Performance..." />;
  }

  if (!results) {
    return <ErrorBanner message={error || 'Quiz results not found.'} />;
  }

  const { quiz, summary, topicBreakdown, weakTopics, questions } = results;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{quiz.title}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Study Set: {quiz.studySetName} • Difficulty:{' '}
            <span className="capitalize text-slate-200">{quiz.difficulty}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/chat?set=${encodeURIComponent(quiz.study_set_id)}`}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10"
          >
            <MessageSquareText className="h-4 w-4 text-sky-400" />
            Ask Notes About This
          </Link>
          <Link
            to={`/upload?set=${encodeURIComponent(quiz.study_set_id)}`}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
          >
            New Quiz
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Top Performance Summary */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard variant="highlight" className="p-6 lg:col-span-5 flex flex-col sm:flex-row items-center gap-6">
          <ScoreRing percentage={summary.percentage} label="Score" />
          <div className="space-y-3 text-center sm:text-left">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Score
              </div>
              <div className="text-3xl font-extrabold text-white">
                {summary.score} / {summary.totalQuestions}
              </div>
            </div>
            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
              <StatusBadge tone="emerald">
                <CheckCircle2 className="h-3.5 w-3.5" /> {summary.correctCount} Correct
              </StatusBadge>
              <StatusBadge tone="rose">
                <XCircle className="h-3.5 w-3.5" /> {summary.incorrectCount} Incorrect
              </StatusBadge>
            </div>
            <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              Time taken: <span className="text-slate-200 font-semibold">{formatDuration(summary.timeTakenSeconds)}</span>
              <span>({summary.avgSecondsPerQuestion}s / question)</span>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-white mb-4">Topic Performance Chart</h2>
          <TopicMasteryChart topics={topicBreakdown} />
        </GlassCard>
      </div>

      {/* Weak Topics & Smart Revision */}
      {(summary.incorrectCount > 0 || weakTopics.length > 0) && (
        <GlassCard className="p-6 border-violet-500/30">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4" />
                Weak Topics Identified &amp; Smart Revision
              </div>
              <p className="text-sm text-slate-300">
                {weakTopics.length > 0
                  ? `You scored below 70% on: ${weakTopics
                      .map((w) => `${w.topic} (${Math.round(w.accuracy)}%)`)
                      .join(', ')}.`
                  : `You missed ${summary.incorrectCount} question${summary.incorrectCount === 1 ? '' : 's'} — reinforce those concepts right now.`}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {summary.incorrectCount > 0 && (
                <button
                  onClick={() => handleSmartRevision('missed_questions')}
                  disabled={Boolean(revisionLoading)}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${revisionLoading === 'missed_questions' ? 'animate-spin' : ''}`}
                  />
                  {revisionLoading === 'missed_questions'
                    ? 'Generating...'
                    : 'Smart Revision: Missed Questions'}
                </button>
              )}
              <button
                onClick={() => handleSmartRevision('weak_topics')}
                disabled={Boolean(revisionLoading)}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-100 hover:bg-sky-500/25 cursor-pointer"
              >
                <Target
                  className={`h-4 w-4 ${revisionLoading === 'weak_topics' ? 'animate-spin' : ''}`}
                />
                {revisionLoading === 'weak_topics' ? 'Building Quiz...' : 'Practice Weak Topics'}
              </button>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Detailed Question Review */}
      <GlassCard className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-white">Question-by-Question Review</h2>
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className={`rounded-xl border p-5 space-y-3 ${
                q.isCorrect
                  ? 'border-emerald-500/25 bg-emerald-500/[0.04]'
                  : 'border-rose-500/30 bg-rose-500/[0.05]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400">Q{idx + 1}</span>
                  <StatusBadge tone={q.isCorrect ? 'emerald' : 'rose'}>
                    {q.isCorrect ? 'Correct' : 'Incorrect'}
                  </StatusBadge>
                  <StatusBadge tone="violet">{q.topic}</StatusBadge>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-sky-300">
                  <BookOpen className="h-3.5 w-3.5" />
                  {q.sourceFile} • {q.sourceSection}
                </span>
              </div>

              <p className="text-base font-semibold text-white">{q.question}</p>

              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                  <span className="text-slate-400">Your Answer: </span>
                  <span className={q.isCorrect ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
                    {q.userAnswer || 'Not answered'}
                  </span>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                  <span className="text-slate-400">Correct Answer: </span>
                  <span className="text-emerald-300 font-semibold">{q.correctAnswer}</span>
                </div>
              </div>

              <div className="rounded-lg bg-slate-950/60 p-3.5 text-xs sm:text-sm text-slate-300 space-y-1.5">
                {!q.isCorrect && q.feedback?.whySelectedIncorrect && (
                  <p className="text-rose-200">
                    <strong>Why your answer was incorrect:</strong> {q.feedback.whySelectedIncorrect}
                  </p>
                )}
                <p>
                  <strong className="text-emerald-300">Explanation:</strong>{' '}
                  {q.feedback?.whyCorrectRight || q.baseExplanation}
                </p>
                {q.feedback?.missingFromNotesNote && (
                  <p className="text-amber-300 text-xs">
                    <strong>Note coverage gap:</strong> {q.feedback.missingFromNotesNote}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
