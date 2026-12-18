import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  FolderUp,
  MessageSquareText,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ChatMessage, StudySet } from '../types';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';

const STARTER_PROMPTS = [
  'Summarize the key concepts across my uploaded notes.',
  'What are the most important definitions I should memorize for the exam?',
  'Explain the main differences or comparisons covered in these slides/pages.',
];

export function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [studySets, setStudySets] = useState<StudySet[]>([]);
  const [selectedSetId, setSelectedSetId] = useState(searchParams.get('set') || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const setsRes = await api.listStudySets();
        setStudySets(setsRes.studySets);
        const target = searchParams.get('set') || setsRes.studySets[0]?.id || '';
        setSelectedSetId(target);
        if (target) {
          const hist = await api.getChatHistory(target);
          setMessages(hist.messages);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Ask Your Notes.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSelectSet = async (id: string) => {
    setSelectedSetId(id);
    setSearchParams({ set: id }, { replace: true });
    setError(null);
    try {
      const hist = await api.getChatHistory(id);
      setMessages(hist.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chat history.');
    }
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || !selectedSetId || sending) return;
    if (!promptText) setInput('');
    setSending(true);
    setError(null);

    // Optimistic user bubble
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        studySetId: selectedSetId,
        role: 'user',
        content: text,
        sources: [],
        missingInfo: false,
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const res = await api.sendChatMessage(selectedSetId, text);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setError(err instanceof Error ? err.message : 'Failed to get AI response.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (!selectedSetId) return;
    try {
      await api.clearChatHistory(selectedSetId);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear chat history.');
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading Ask Your Notes Assistant..." />;
  }

  const activeSet = studySets.find((s) => s.id === selectedSetId);
  const hasReadyFiles = (activeSet?.ready_files ?? 0) > 0;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 h-[calc(100vh-7.5rem)] min-h-[560px]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <MessageSquareText className="h-7 w-7 text-sky-400" />
            Ask Your Notes
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ask questions about your uploaded materials and receive answers with exact source references.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {studySets.length > 0 && (
            <select
              value={selectedSetId}
              onChange={(e) => handleSelectSet(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
            >
              {studySets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.ready_files ?? 0} files)
                </option>
              ))}
            </select>
          )}
          {messages.length > 0 && (
            <button
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {!selectedSetId || !hasReadyFiles ? (
        <EmptyState
          icon={<FolderUp className="h-7 w-7" />}
          title="Upload study notes to start chatting"
          description="Select a Study Set with extracted PDF, DOCX, PPTX, or TXT files so the AI assistant can answer strictly from your notes."
          action={
            <Link
              to="/upload"
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              <FolderUp className="h-4 w-4" />
              Upload Study Materials
            </Link>
          }
        />
      ) : (
        <GlassCard className="flex flex-1 flex-col overflow-hidden p-4 sm:p-6">
          {/* Messages Thread */}
          <div className="flex-1 space-y-5 overflow-y-auto pr-2">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center py-8">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/25 to-sky-500/25 border border-violet-500/30 text-sky-300">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h2 className="text-lg font-semibold text-white">
                  Chat with “{activeSet?.name}”
                </h2>
                <p className="mt-1 max-w-md text-xs sm:text-sm text-slate-400">
                  Every answer is grounded in your uploaded documents and includes file &amp; page citations.
                </p>

                <div className="mt-6 flex flex-wrap justify-center gap-2.5 max-w-2xl">
                  {STARTER_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => handleSend(p)}
                      className="rounded-xl border border-white/12 bg-white/5 px-3.5 py-2 text-xs text-slate-200 hover:border-sky-400/50 hover:bg-sky-500/10 transition-colors cursor-pointer text-left"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {m.role === 'assistant' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 text-white">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed space-y-3 ${
                      m.role === 'user'
                        ? 'bg-gradient-to-r from-violet-600/35 to-sky-600/35 border border-violet-400/30 text-white'
                        : 'border border-white/10 bg-slate-900/75 text-slate-200'
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {m.role === 'assistant' && m.missingInfo && (
                      <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        Some or all of this topic is not covered in your uploaded notes.
                      </div>
                    )}

                    {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Sources Cited
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {m.sources.map((src, idx) => (
                            <div
                              key={`${src.file}-${idx}`}
                              className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-xs"
                              title={src.snippet}
                            >
                              <div className="flex items-center gap-1.5 font-medium text-sky-200">
                                <BookOpen className="h-3 w-3 text-sky-400" />
                                {src.file} • {src.section}
                              </div>
                              {src.snippet && (
                                <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2 max-w-xs">
                                  “{src.snippet}”
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {m.role === 'user' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-800 text-slate-200">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-3 text-xs text-sky-300">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 text-white">
                  <Sparkles className="h-4 w-4 animate-spin" />
                </div>
                <StatusBadge tone="blue">Searching your notes &amp; composing grounded reply...</StatusBadge>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="mt-4 flex items-center gap-2.5 border-t border-white/10 pt-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask anything about your uploaded lecture slides, PDFs, or notes..."
              className="flex-1 rounded-xl border border-white/15 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white cursor-pointer"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </GlassCard>
      )}
    </div>
  );
}
