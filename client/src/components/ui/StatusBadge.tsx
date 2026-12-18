import React from 'react';

type Tone = 'violet' | 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';

const TONE_MAP: Record<Tone, string> = {
  violet: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  blue: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  slate: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

export function StatusBadge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
