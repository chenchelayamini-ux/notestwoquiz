import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  FileSpreadsheet,
  FolderTree,
  LineChart,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusBadge } from '../components/ui/StatusBadge';

export function LandingPage() {
  return (
    <div className="relative min-h-screen bg-[#050816] text-slate-100 ambient-grid overflow-hidden">
      {/* Ambient Hero Glows */}
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-32 left-1/3 h-[420px] w-[420px] rounded-full bg-violet-600/20 blur-[150px]" />
        <div className="absolute top-1/2 right-1/5 h-[380px] w-[380px] rounded-full bg-sky-500/15 blur-[150px]" />
      </div>

      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050816]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-lg shadow-violet-600/30">
              <BrainCircuit className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Note2Quiz <span className="text-sky-400">AI</span>
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-white transition-colors">
              How It Works
            </a>
            <Link to="/dashboard" className="hover:text-white transition-colors">
              Dashboard
            </Link>
            <Link to="/chat" className="hover:text-white transition-colors">
              Ask Your Notes
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5 transition-colors"
            >
              Open Dashboard
            </Link>
            <Link
              to="/upload"
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white"
            >
              Upload Notes
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 lg:px-8 lg:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <StatusBadge tone="violet">
              <Sparkles className="h-3.5 w-3.5" />
              Powered by Google Gemini • Grounded in Your Notes
            </StatusBadge>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
              Turn Your Notes Into{' '}
              <span className="gradient-text">Active Knowledge</span> in Seconds.
            </h1>

            <p className="max-w-2xl text-base sm:text-lg text-slate-300 leading-relaxed">
              Drop an entire folder of lecture PDFs, Word docs, PowerPoint decks, or text notes.
              Note2Quiz AI reads every page and slide, builds validated quizzes, explains every
              mistake in plain language, and targets your weak topics automatically.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/upload"
                className="btn-primary inline-flex items-center gap-2.5 rounded-xl px-6 py-3.5 text-base font-semibold text-white"
              >
                Upload Study Folder
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-base font-semibold text-slate-200 hover:bg-white/10 transition-colors"
              >
                View Analytics Dashboard
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs sm:text-sm text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Nested Folders (PDF, DOCX, PPTX, TXT)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-sky-400" />
                Page &amp; Slide Source Citations
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-violet-400" />
                Zero Hallucinated Answers
              </span>
            </div>
          </div>

          {/* Interactive SaaS Preview Card */}
          <div className="lg:col-span-5">
            <GlassCard variant="highlight" className="p-6 animate-float-slow">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                    Live Answer Evaluation
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    Machine Learning — Lecture 4
                  </p>
                </div>
                <StatusBadge tone="emerald">Grounded</StatusBadge>
              </div>

              <div className="mt-4 space-y-3">
                <p className="text-sm font-medium text-slate-100">
                  Which mechanism prevents overfitting by randomly deactivating neurons during training?
                </p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-rose-200">
                    <span>Batch Normalization</span>
                    <span className="font-semibold">Selected</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-emerald-200">
                    <span>Dropout Regularization</span>
                    <span className="font-semibold">Correct Answer</span>
                  </div>
                </div>

                <div className="rounded-xl border border-violet-500/25 bg-slate-950/70 p-3.5 text-xs space-y-1.5">
                  <p className="font-semibold text-violet-300">AI Tutor Explanation</p>
                  <p className="text-slate-300 leading-relaxed">
                    Batch Normalization stabilizes layer inputs, whereas <strong>Dropout</strong> randomly zeroes neuron activations each step so the network cannot rely on single pathways.
                  </p>
                  <p className="text-[11px] text-sky-300 pt-1">
                    Source: ML_Week4/regularization.pptx • Slide 9
                  </p>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            Built for Deep Exam Mastery
          </h2>
          <p className="mt-3 text-slate-400">
            Every feature works together to turn passive lecture folders into active recall, diagnostics, and guided revision.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: FolderTree,
              title: 'Nested Folder Ingestion',
              desc: 'Upload entire course directories at once. Recursively extracts PDF pages, DOCX sections, PPTX slides & speaker notes, and TXT files.',
              tone: 'text-sky-400',
            },
            {
              icon: ShieldCheck,
              title: 'Validated AI Quiz Engine',
              desc: 'Generates 5 to 20 MCQs, True/False, and Fill-in-the-blank items in Easy, Medium, or Hard mode — verified by schema & deduplication checks.',
              tone: 'text-violet-400',
            },
            {
              icon: BookOpenCheck,
              title: 'Instant Grounded Feedback',
              desc: 'Answers stay locked until submission. Immediately see why your choice was wrong, why the right answer works, and the exact page/slide.',
              tone: 'text-emerald-400',
            },
            {
              icon: LineChart,
              title: 'Performance Analytics',
              desc: 'Track accuracy trends across attempts, study duration, score distribution, and automatically flagged weak topics.',
              tone: 'text-sky-400',
            },
            {
              icon: RefreshCw,
              title: 'Smart Revision Mode',
              desc: 'Automatically builds new practice quizzes from previously missed concepts and weak topics to turn gaps into strengths.',
              tone: 'text-violet-400',
            },
            {
              icon: MessageSquareText,
              title: 'Ask Your Notes AI Chat',
              desc: 'Chat directly with your uploaded materials. Get crisp markdown answers with file & page citations — or an honest notice if notes lack info.',
              tone: 'text-emerald-400',
            },
          ].map((f) => (
            <GlassCard key={f.title} className="p-6 hover:border-violet-500/35 transition-colors">
              <div className={`mb-4 inline-flex rounded-xl bg-white/5 p-3 ${f.tone}`}>
                <f.icon className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-semibold text-white">{f.title}</h3>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">{f.desc}</p>
            </GlassCard>
          ))}
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section id="workflow" className="relative mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 lg:px-8">
        <GlassCard className="p-8 sm:p-10">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Upload Folder or Files',
                desc: 'Create a Study Set and drop your course folder. Watch real-time extraction status for every PDF, DOCX, PPTX, and TXT.',
              },
              {
                step: '02',
                title: 'Take Interactive Quiz',
                desc: 'Choose 5–20 questions and difficulty. Answer one question at a time and unlock instant grounded AI explanations.',
              },
              {
                step: '03',
                title: 'Revise Weak Topics',
                desc: 'Inspect your Performance Dashboard, launch Smart Revision on missed concepts, or ask follow-up questions in AI Chat.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-2">
                <span className="font-mono text-xs font-bold text-sky-400">STEP {item.step}</span>
                <h3 className="text-lg font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <FileSpreadsheet className="h-4 w-4 text-violet-400" />
              All quiz attempts and chat threads are persisted locally in SQLite.
            </div>
            <Link
              to="/upload"
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              Start Studying Now
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </GlassCard>
      </section>
    </div>
  );
}
