import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BrainCircuit,
  FolderUp,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Sparkles,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { HealthStatus } from '../../types';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'Upload & Library', icon: FolderUp },
  { to: '/chat', label: 'Ask Your Notes', icon: MessageSquareText },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
  }, []);

  return (
    <div className="relative min-h-screen bg-[#050816] text-slate-100 ambient-grid">
      {/* Ambient radial lighting */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-violet-600/15 blur-[130px]" />
        <div className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-sky-500/12 blur-[140px]" />
      </div>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#050816]/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-lg shadow-violet-500/25">
            <BrainCircuit className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-white">
            Note2Quiz <span className="text-sky-400">AI</span>
          </span>
        </Link>
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/5"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      <div className="relative mx-auto flex max-w-[1440px]">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-white/10 bg-[#070b1d]/95 p-5 backdrop-blur-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <Link to="/" className="flex items-center gap-3 px-2 py-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-lg shadow-violet-600/30">
              <BrainCircuit className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white">
                Note2Quiz <span className="text-sky-400">AI</span>
              </div>
              <p className="text-[11px] text-slate-400">Notes Into Knowledge</p>
            </div>
          </Link>

          <nav className="mt-8 flex-1 space-y-1.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600/25 to-sky-500/15 text-white border border-violet-500/35 shadow-sm'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-100 border border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Gemini Engine Status */}
          <div className="mt-auto space-y-3">
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  Gemini Engine
                </span>
                {health ? (
                  health.geminiConfigured ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                      <AlertCircle className="h-3.5 w-3.5" /> Key Missing
                    </span>
                  )
                ) : (
                  <span className="text-slate-500">Checking...</span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                {health && !health.geminiConfigured
                  ? 'Add GEMINI_API_KEY in server/.env to enable AI quiz generation & chat.'
                  : `Model: ${health?.model || 'gemini-3.5-flash-lite'} • Server-side key`}
              </p>
            </div>

            <Link
              to="/upload"
              className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
            >
              <FolderUp className="h-4 w-4" />
              New Study Quiz
            </Link>
          </div>
        </aside>

        {/* Backdrop for mobile drawer */}
        {mobileOpen && (
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* Main Content */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {health && !health.geminiConfigured && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-100">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Gemini API Key not configured:</strong> File upload &amp; text extraction work immediately, and AI Quiz / Ask Your Notes require{' '}
                  <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">GEMINI_API_KEY</code> in{' '}
                  <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">server/.env</code>.
                </span>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
