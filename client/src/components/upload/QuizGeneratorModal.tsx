import React, { useState } from 'react';
import { Sparkles, X, Check, SlidersHorizontal } from 'lucide-react';
import type { Difficulty, QuestionCount, QuestionType } from '../../types';
import { ErrorBanner } from '../ui/ErrorBanner';

interface QuizGeneratorModalProps {
  open: boolean;
  studySetName: string;
  onClose: () => void;
  onGenerate: (config: {
    count: QuestionCount;
    difficulty: Difficulty;
    questionTypes: QuestionType[];
    focusTopics: string[];
  }) => Promise<void>;
}

const COUNTS: QuestionCount[] = [5, 10, 15, 20];
const DIFFICULTIES: Array<{ value: Difficulty; label: string; desc: string }> = [
  { value: 'easy', label: 'Easy', desc: 'Core definitions & direct facts' },
  { value: 'medium', label: 'Medium', desc: 'Conceptual links & comprehension' },
  { value: 'hard', label: 'Hard', desc: 'Deep synthesis & tricky edge cases' },
];
const TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: 'mcq', label: 'Multiple Choice (MCQ)' },
  { value: 'true_false', label: 'True / False' },
  { value: 'fill_blank', label: 'Fill in the Blank' },
];

export function QuizGeneratorModal({
  open,
  studySetName,
  onClose,
  onGenerate,
}: QuizGeneratorModalProps) {
  const [count, setCount] = useState<QuestionCount>(10);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>([
    'mcq',
    'true_false',
    'fill_blank',
  ]);
  const [focusInput, setFocusInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleType = (t: QuestionType) => {
    setQuestionTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length === 1 ? prev : prev.filter((item) => item !== t);
      }
      return [...prev, t];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const focusTopics = focusInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onGenerate({ count, difficulty, questionTypes, focusTopics });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate quiz.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-xl rounded-2xl p-6 sm:p-7 relative">
        <button
          onClick={onClose}
          disabled={loading}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 text-white">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Generate AI Quiz</h2>
            <p className="text-xs text-slate-400">Strictly grounded in: {studySetName}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
              Number of Questions
            </label>
            <div className="grid grid-cols-4 gap-2.5">
              {COUNTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCount(c)}
                  className={`rounded-xl border py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                    count === c
                      ? 'border-sky-400 bg-sky-500/20 text-white shadow-[0_0_20px_-6px_rgba(56,189,248,0.6)]'
                      : 'border-white/10 bg-slate-900/60 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {c} Qs
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
              Difficulty Level
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDifficulty(d.value)}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    difficulty === d.value
                      ? 'border-violet-400 bg-violet-500/20 text-white'
                      : 'border-white/10 bg-slate-900/60 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <div className="text-sm font-semibold">{d.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400 leading-tight">{d.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
              Question Formats
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TYPES.map((t) => {
                const active = questionTypes.includes(t.value);
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => toggleType(t.value)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'border-sky-400/70 bg-sky-500/15 text-sky-100'
                        : 'border-white/10 bg-slate-900/60 text-slate-400 hover:bg-white/5'
                    }`}
                  >
                    <span>{t.label}</span>
                    {active && <Check className="h-3.5 w-3.5 text-sky-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Optional Topic Focus <span className="text-slate-500 font-normal">(comma-separated)</span>
            </label>
            <input
              type="text"
              value={focusInput}
              onChange={(e) => setFocusInput(e.target.value)}
              placeholder="e.g. Neural Networks, Backpropagation, Gradient Descent"
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Sparkles className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Generating & Validating Quiz...' : `Generate ${count} Questions`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
