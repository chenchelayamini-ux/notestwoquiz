import React from 'react';
import type { TopicStat } from '../../types';

interface AttemptPoint {
  id: string;
  title: string;
  accuracy: number;
  score: number;
  total_questions: number;
  completed_at: string;
}

export function AttemptTrendChart({ attempts }: { attempts: AttemptPoint[] }) {
  if (!attempts || attempts.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-slate-700/70 text-xs text-slate-400">
        Complete at least one quiz to visualize your accuracy trend.
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padL = 40;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const points = attempts.map((a, idx) => {
    const x =
      attempts.length === 1
        ? padL + plotW / 2
        : padL + (idx / (attempts.length - 1)) * plotW;
    const y = padT + plotH - (Math.max(0, Math.min(100, a.accuracy)) / 100) * plotH;
    return { x, y, ...a, idx };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${padT + plotH} L ${points[0].x} ${padT + plotH} Z`
      : '';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[360px] h-52">
        <defs>
          <linearGradient id="trendLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <linearGradient id="trendAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(148,163,184,0.12)"
                strokeDasharray="4 4"
              />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#64748b" fontSize="10">
                {tick}%
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#trendAreaGrad)" />}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="url(#trendLineGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p) => (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5">
              <title>{`${p.title}: ${p.accuracy}% (${p.score}/${p.total_questions})`}</title>
            </circle>
            <text x={p.x} y={padT + plotH + 18} textAnchor="middle" fill="#94a3b8" fontSize="10">
              #{p.idx + 1}
            </text>
            <text x={p.x} y={p.y - 10} textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="600">
              {Math.round(p.accuracy)}%
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function TopicMasteryChart({ topics }: { topics: TopicStat[] }) {
  if (!topics || topics.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-700/70 text-xs text-slate-400">
        Topic accuracy will appear here once you answer quiz questions.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {topics.slice(0, 8).map((t, i) => {
        const isWeak = t.accuracy < 70;
        const barColor =
          t.accuracy >= 80
            ? 'from-emerald-500 to-teal-400'
            : t.accuracy >= 70
              ? 'from-sky-500 to-violet-500'
              : 'from-rose-500 to-amber-500';
        return (
          <div key={`${t.topic}-${i}`} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200 truncate pr-2" title={t.topic}>
                {t.topic}
              </span>
              <span className="shrink-0 font-semibold text-slate-300">
                {Math.round(t.accuracy)}%{' '}
                <span className="text-slate-500 font-normal">
                  ({t.correct}/{t.total})
                </span>
                {isWeak && (
                  <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                    Weak
                  </span>
                )}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
                style={{ width: `${Math.max(4, Math.min(100, t.accuracy))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
