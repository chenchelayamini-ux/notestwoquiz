import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Clock,
  FolderUp,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AnalyticsOverview, Difficulty, QuestionCount, StudySet } from '../types';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { AttemptTrendChart, TopicMasteryChart } from '../components/charts/PerformanceChart';

function formatDuration(seconds: number): string {
  if (!seconds) return '0s';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [studySets, setStudySets] = useState<StudySet[]>([]);
  const [selectedSetId, setSelectedSetId] = useState<string>('');
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revisionLoading, setRevisionLoading] = useState<string | null>(null);

  const loadData = async (setId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [setsRes, analyticsRes] = await Promise.all([
        api.listStudySets(),
        api.getAnalytics(setId || undefined),
      ]);
      setStudySets(setsRes.studySets);
      setAnalytics(analyticsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedSetId);
  }, [selectedSetId]);

  const handleSmartRevision = async (mode: 'missed_questions' | 'weak_topics') => {
    const targetSetId =
      selectedSetId ||
      analytics?.weakTopics[0]?.study_set_id ||
      analytics?.recentQuizzes[0]?.study_set_id ||
      studySets[0]?.id;

    if (!targetSetId) {
      setError('Create a study set and complete a quiz first.');
      return;
    }

    setRevisionLoading(mode);
    setError(null);
    try {
      const res = await api.generateSmartRevision({
        studySetId: targetSetId,
        mode,
        count: 5 as QuestionCount,
        difficulty: 'medium' as Difficulty,
      });
      navigate(`/quiz/${res.quizId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch Smart Revision quiz.');
    } finally {
      setRevisionLoading(null);
    }
  };

  if (loading && !analytics) {
    return <LoadingSpinner fullScreen label="Loading Performance Dashboard..." />;
  }

  const totals = analytics?.totals;

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Performance Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track accuracy across attempts, inspect weak topics, and launch Smart Revision quizzes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedSetId}
            onChange={(e) => setSelectedSetId(e.target.value)}
            className="rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none"
          >
            <option value="">All Study Sets</option>
            {studySets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <Link
            to="/upload"
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white"
          >
            <FolderUp className="h-4 w-4" />
            Upload &amp; Generate Quiz
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassCard className="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Notes Ready</span>
            <BookOpen className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-3 text-3xl font-bold text-white">{totals?.readyFiles ?? 0}</div>
          <p className="mt-1 text-xs text-slate-400">
            Across {totals?.totalStudySets ?? 0} study set{totals?.totalStudySets === 1 ? '' : 's'}
          </p>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Average Accuracy</span>
            <Target className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-3 text-3xl font-bold text-white">
            {totals?.completedQuizzes ? `${totals.avgAccuracy}%` : '—'}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {totals?.completedQuizzes ?? 0} completed quiz{totals?.completedQuizzes === 1 ? '' : 'zes'}
          </p>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Study Time Logged</span>
            <Clock className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-3 text-3xl font-bold text-white">
            {formatDuration(totals?.totalStudySeconds ?? 0)}
          </div>
          <p className="mt-1 text-xs text-slate-400">Active interactive quiz time</p>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Smart Revision Queue</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3 text-3xl font-bold text-white">
            {totals?.missedQuestionsCount ?? 0}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {analytics?.weakTopics.length ?? 0} weak topic{analytics?.weakTopics.length === 1 ? '' : 's'} detected
          </p>
        </GlassCard>
      </div>

      {/* Smart Revision Banner */}
      {((totals?.missedQuestionsCount ?? 0) > 0 || (analytics?.weakTopics.length ?? 0) > 0) && (
        <GlassCard variant="highlight" className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2">
                <StatusBadge tone="violet">
                  <Sparkles className="h-3.5 w-3.5" />
                  Smart Revision Engine
                </StatusBadge>
              </div>
              <h2 className="text-lg font-bold text-white">
                Turn Your Weakest Topics Into Strengths
              </h2>
              <p className="text-sm text-slate-300">
                {analytics?.weakTopics.length
                  ? `Focus areas detected: ${analytics.weakTopics
                      .slice(0, 4)
                      .map((t) => `${t.topic} (${Math.round(t.accuracy)}%)`)
                      .join(', ')}.`
                  : `You have ${totals?.missedQuestionsCount} missed questions ready for targeted practice.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleSmartRevision('missed_questions')}
                disabled={Boolean(revisionLoading) || (totals?.missedQuestionsCount ?? 0) === 0}
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${revisionLoading === 'missed_questions' ? 'animate-spin' : ''}`}
                />
                {revisionLoading === 'missed_questions'
                  ? 'Building Revision Quiz...'
                  : 'Retry Missed Concepts'}
              </button>
              <button
                onClick={() => handleSmartRevision('weak_topics')}
                disabled={Boolean(revisionLoading)}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-100 hover:bg-sky-500/25 transition-colors cursor-pointer"
              >
                <Target
                  className={`h-4 w-4 ${revisionLoading === 'weak_topics' ? 'animate-spin' : ''}`}
                />
                {revisionLoading === 'weak_topics'
                  ? 'Generating Practice...'
                  : 'Practice Weak Topics'}
              </button>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-sky-400" />
                Accuracy Progress Across Attempts
              </h2>
              <p className="text-xs text-slate-400">Your score trajectory over completed quizzes</p>
            </div>
          </div>
          <AttemptTrendChart attempts={analytics?.attemptTrend || []} />
        </GlassCard>

        <GlassCard className="p-6 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-violet-400" />
              Topic Mastery Breakdown
            </h2>
            <p className="text-xs text-slate-400">Topics under 70% accuracy are flagged as weak</p>
          </div>
          <TopicMasteryChart topics={analytics?.topicStats || []} />
        </GlassCard>
      </div>

      {/* Recent Quizzes */}
      <GlassCard className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Recent Quiz Attempts</h2>
          <Link to="/upload" className="text-xs font-medium text-sky-400 hover:text-sky-300">
            + Create New Quiz
          </Link>
        </div>

        {!analytics?.recentQuizzes.length ? (
          <EmptyState
            icon={<Sparkles className="h-7 w-7" />}
            title="No quizzes taken yet"
            description="Upload a folder of PDF, DOCX, PPTX, or TXT notes to generate your first AI-powered quiz."
            action={
              <Link
                to="/upload"
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
              >
                <FolderUp className="h-4 w-4" />
                Upload Notes
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                  <th className="pb-3 pr-4">Quiz</th>
                  <th className="pb-3 pr-4">Study Set</th>
                  <th className="pb-3 pr-4">Difficulty</th>
                  <th className="pb-3 pr-4">Score</th>
                  <th className="pb-3 pr-4">Time</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {analytics.recentQuizzes.map((q) => (
                  <tr key={q.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 pr-4 font-medium text-white">
                      <div>{q.title}</div>
                      {q.mode !== 'standard' && (
                        <span className="text-[11px] text-violet-300">Smart Revision</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-300">{q.studySetName}</td>
                    <td className="py-3.5 pr-4 capitalize">
                      <StatusBadge
                        tone={
                          q.difficulty === 'hard'
                            ? 'rose'
                            : q.difficulty === 'medium'
                              ? 'blue'
                              : 'emerald'
                        }
                      >
                        {q.difficulty}
                      </StatusBadge>
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-slate-100">
                      {q.score}/{q.total_questions}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        ({Math.round(q.accuracy)}%)
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-400">
                      {formatDuration(q.time_taken_seconds)}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusBadge tone={q.status === 'completed' ? 'emerald' : 'amber'}>
                        {q.status === 'completed' ? 'Completed' : 'In Progress'}
                      </StatusBadge>
                    </td>
                    <td className="py-3.5 text-right">
                      <Link
                        to={q.status === 'completed' ? `/results/${q.id}` : `/quiz/${q.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                      >
                        <Play className="h-3 w-3" />
                        {q.status === 'completed' ? 'View Results' : 'Resume'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
