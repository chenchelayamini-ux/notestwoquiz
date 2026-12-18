import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Send,
  Sparkles,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { QuizMeta, QuizQuestion } from '../types';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { ErrorBanner } from '../components/ui/ErrorBanner';

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QuizPage() {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState<QuizMeta | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!quizId) return;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getQuiz(quizId);
        setQuiz(res.quiz);
        setQuestions(res.questions);
        // Jump to first unanswered question if resuming
        const firstUnanswered = res.questions.findIndex((q) => !q.answered);
        setCurrentIdx(firstUnanswered >= 0 ? firstUnanswered : 0);
        setElapsedSeconds(res.quiz.time_taken_seconds || 0);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load quiz.');
      } finally {
        setLoading(false);
      }
    })();
  }, [quizId]);

  useEffect(() => {
    if (!quiz || quiz.status === 'completed') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quiz]);

  const currentQuestion = questions[currentIdx];

  useEffect(() => {
    if (currentQuestion?.answered) {
      setSelectedAnswer(currentQuestion.userAnswer || '');
    } else {
      setSelectedAnswer('');
    }
  }, [currentIdx, currentQuestion?.id]);

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizId || !currentQuestion || !selectedAnswer.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitAnswer(quizId, currentQuestion.id, selectedAnswer.trim());
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === currentQuestion.id
            ? {
                ...q,
                answered: true,
                userAnswer: res.userAnswer,
                isCorrect: res.isCorrect,
                correctAnswer: res.correctAnswer,
                sourceFile: res.sourceFile,
                sourceSection: res.sourceSection,
                sourceExcerpt: res.sourceExcerpt,
                feedback: res.feedback,
              }
            : q
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not evaluate answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextOrFinish = async () => {
    if (!quizId) return;
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
      return;
    }

    setFinishing(true);
    try {
      await api.completeQuiz(quizId, elapsedSeconds);
      navigate(`/results/${quizId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to finish quiz.');
      setFinishing(false);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Preparing Interactive Quiz..." />;
  }

  if (!quiz || questions.length === 0) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Quiz could not be loaded.'} />
        <Link to="/upload" className="text-sm text-sky-400 hover:underline">
          ← Back to Upload &amp; Library
        </Link>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => q.answered).length;
  const progressPct = Math.round(((currentIdx + (currentQuestion?.answered ? 1 : 0)) / questions.length) * 100);
  const allAnswered = answeredCount === questions.length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Top Quiz Bar */}
      <GlassCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="violet">{quiz.studySetName}</StatusBadge>
              <StatusBadge
                tone={
                  quiz.difficulty === 'hard' ? 'rose' : quiz.difficulty === 'medium' ? 'blue' : 'emerald'
                }
              >
                {quiz.difficulty.toUpperCase()}
              </StatusBadge>
              {quiz.mode !== 'standard' && <StatusBadge tone="amber">Smart Revision</StatusBadge>}
            </div>
            <h1 className="mt-2 font-display text-lg sm:text-xl font-bold text-white">{quiz.title}</h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3 py-1.5 text-sm font-mono text-sky-300">
              <Clock className="h-4 w-4" />
              {formatTimer(elapsedSeconds)}
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Progress</div>
              <div className="text-sm font-bold text-white">
                Question {currentIdx + 1} of {questions.length}
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 space-y-2.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>

          {/* Step dots */}
          <div className="flex flex-wrap gap-1.5">
            {questions.map((q, idx) => {
              let dotClass = 'border-white/15 bg-slate-900/70 text-slate-400';
              if (idx === currentIdx) {
                dotClass = 'border-sky-400 bg-sky-500/25 text-white ring-2 ring-sky-400/30';
              } else if (q.answered) {
                dotClass = q.isCorrect
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                  : 'border-rose-500/50 bg-rose-500/20 text-rose-300';
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-7 min-w-7 rounded-lg border px-2 text-xs font-semibold transition-all cursor-pointer ${dotClass}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </GlassCard>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Question Card */}
      {currentQuestion && (
        <GlassCard variant="highlight" className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <StatusBadge tone="blue">
              {currentQuestion.type === 'mcq'
                ? 'Multiple Choice'
                : currentQuestion.type === 'true_false'
                  ? 'True / False'
                  : 'Fill in the Blank'}
            </StatusBadge>
            <span className="text-xs font-medium text-violet-300">
              Topic: {currentQuestion.topic}
            </span>
          </div>

          <h2 className="text-lg sm:text-xl font-semibold text-white leading-relaxed">
            {currentQuestion.question}
          </h2>

          <form onSubmit={handleSubmitAnswer} className="mt-6 space-y-5">
            {currentQuestion.type === 'fill_blank' ? (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Type Your Answer
                </label>
                <input
                  type="text"
                  value={selectedAnswer}
                  onChange={(e) => setSelectedAnswer(e.target.value)}
                  disabled={currentQuestion.answered || submitting}
                  placeholder="Enter the missing term or concept..."
                  className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-4 py-3 text-base text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none disabled:opacity-75"
                />
              </div>
            ) : (
              <div className="space-y-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isSelected = selectedAnswer === opt;
                  const isCorrectOpt = currentQuestion.answered && currentQuestion.correctAnswer === opt;
                  const isWrongSelected =
                    currentQuestion.answered && isSelected && !currentQuestion.isCorrect;

                  let cardStyle =
                    'border-white/12 bg-slate-900/60 text-slate-200 hover:border-violet-400/50 hover:bg-slate-900/90';
                  if (currentQuestion.answered) {
                    if (isCorrectOpt) {
                      cardStyle = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100';
                    } else if (isWrongSelected) {
                      cardStyle = 'border-rose-500/60 bg-rose-500/15 text-rose-100';
                    } else {
                      cardStyle = 'border-white/5 bg-slate-900/35 text-slate-400';
                    }
                  } else if (isSelected) {
                    cardStyle =
                      'border-sky-400 bg-sky-500/20 text-white shadow-[0_0_24px_-8px_rgba(56,189,248,0.6)]';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={currentQuestion.answered || submitting}
                      onClick={() => setSelectedAnswer(opt)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm sm:text-base transition-all ${
                        currentQuestion.answered ? 'cursor-default' : 'cursor-pointer'
                      } ${cardStyle}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black/25 font-mono text-xs font-bold">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt}</span>
                      </div>
                      {currentQuestion.answered && isCorrectOpt && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                      )}
                      {currentQuestion.answered && isWrongSelected && (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {!currentQuestion.answered && (
              <div className="flex items-center justify-between pt-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <HelpCircle className="h-3.5 w-3.5" />
                  Answers and explanations unlock right after you submit.
                </span>
                <button
                  type="submit"
                  disabled={!selectedAnswer.trim() || submitting}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Evaluating & Explaining...' : 'Submit Answer'}
                </button>
              </div>
            )}
          </form>

          {/* Post-Submission Immediate Feedback */}
          {currentQuestion.answered && (
            <div className="mt-6 space-y-4 border-t border-white/10 pt-6">
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                  currentQuestion.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100'
                    : 'border-rose-500/40 bg-rose-500/12 text-rose-100'
                }`}
              >
                <div className="flex items-center gap-2.5 font-semibold">
                  {currentQuestion.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      Correct! Great job.
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-rose-400" />
                      Incorrect
                    </>
                  )}
                </div>
                <div className="text-sm">
                  Correct Answer:{' '}
                  <span className="font-bold text-white">{currentQuestion.correctAnswer}</span>
                </div>
              </div>

              {/* AI Explanation Panel */}
              <div className="rounded-xl border border-violet-500/25 bg-slate-950/75 p-5 space-y-3 text-sm">
                <div className="flex items-center gap-2 font-semibold text-violet-300">
                  <Sparkles className="h-4 w-4" />
                  Grounded AI Explanation
                </div>

                {!currentQuestion.isCorrect && currentQuestion.feedback?.whySelectedIncorrect && (
                  <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-rose-200/95">
                    <span className="font-semibold text-rose-300">Why your choice was incorrect: </span>
                    {currentQuestion.feedback.whySelectedIncorrect}
                  </div>
                )}

                <p className="text-slate-200 leading-relaxed">
                  <span className="font-semibold text-emerald-300">Why the answer is right: </span>
                  {currentQuestion.feedback?.whyCorrectRight || currentQuestion.feedback?.simpleExplanation}
                </p>

                {currentQuestion.feedback?.missingFromNotesNote && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                    <span>{currentQuestion.feedback.missingFromNotesNote}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 text-sky-300 font-medium">
                    <BookOpen className="h-3.5 w-3.5" />
                    Source: {currentQuestion.sourceFile} • {currentQuestion.sourceSection}
                  </span>
                </div>

                {currentQuestion.sourceExcerpt && (
                  <blockquote className="border-l-2 border-sky-400/50 pl-3 text-xs italic text-slate-400">
                    “{currentQuestion.sourceExcerpt}”
                  </blockquote>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {allAnswered && currentIdx < questions.length - 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      setFinishing(true);
                      await api.completeQuiz(quiz.id, elapsedSeconds);
                      navigate(`/results/${quiz.id}`);
                    }}
                    className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/5 cursor-pointer"
                  >
                    Finish &amp; View Results
                  </button>
                )}

                <div className="ml-auto">
                  <button
                    type="button"
                    onClick={handleNextOrFinish}
                    disabled={finishing}
                    className="btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white cursor-pointer"
                  >
                    {currentIdx < questions.length - 1
                      ? 'Next Question'
                      : finishing
                        ? 'Calculating Results...'
                        : 'Finish & View Results'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </GlassCard>
      )}
    </div>
  );
}
