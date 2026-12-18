import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  FolderPlus,
  MessageSquareText,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { CollectedFile } from '../lib/folderReader';
import type { NoteChunk, StudySet, UploadedFile } from '../types';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { UploadDropzone } from '../components/upload/UploadDropzone';
import { QuizGeneratorModal } from '../components/upload/QuizGeneratorModal';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [studySets, setStudySets] = useState<StudySet[]>([]);
  const [selectedSetId, setSelectedSetId] = useState<string>(searchParams.get('set') || '');
  const [activeSet, setActiveSet] = useState<StudySet | null>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [totalChunks, setTotalChunks] = useState(0);

  const [newSetName, setNewSetName] = useState('');
  const [creatingSet, setCreatingSet] = useState(false);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadPhase, setUploadPhase] = useState<'uploading' | 'processing' | null>(null);
  const [uploadNotice, setUploadNotice] = useState<{
    ready: number;
    failed: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    file: UploadedFile;
    chunks: NoteChunk[];
  } | null>(null);

  const loadStudySets = async (preferId?: string) => {
    const res = await api.listStudySets();
    setStudySets(res.studySets);
    const target = preferId || selectedSetId || res.studySets[0]?.id || '';
    if (target) {
      setSelectedSetId(target);
      setSearchParams({ set: target }, { replace: true });
    }
    return res.studySets;
  };

  const loadSetDetails = async (id: string) => {
    if (!id) {
      setActiveSet(null);
      setFiles([]);
      setTotalChunks(0);
      return;
    }
    const detail = await api.getStudySet(id);
    setActiveSet(detail.studySet);
    setFiles(detail.files);
    setTotalChunks(detail.totalChunks);
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const sets = await loadStudySets();
        const initialId = searchParams.get('set') || sets[0]?.id || '';
        if (initialId) {
          await loadSetDetails(initialId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load study library.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSelectSet = async (id: string) => {
    setSelectedSetId(id);
    setSearchParams({ set: id }, { replace: true });
    setUploadNotice(null);
    setError(null);
    try {
      await loadSetDetails(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load study set.');
    }
  };

  const handleCreateSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSetName.trim()) return;
    setCreatingSet(true);
    setError(null);
    try {
      const res = await api.createStudySet(newSetName.trim());
      setNewSetName('');
      await loadStudySets(res.studySet.id);
      await loadSetDetails(res.studySet.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create study set.');
    } finally {
      setCreatingSet(false);
    }
  };

  const handleFilesSelected = async (collected: CollectedFile[]) => {
    setError(null);
    setUploadNotice(null);
    let targetSetId = selectedSetId;

    // Auto-create a default study set if user drops files before creating one
    if (!targetSetId) {
      const firstPath = collected[0]?.relativePath || '';
      const inferredFolder = firstPath.includes('/') ? firstPath.split('/')[0] : 'My Study Notes';
      try {
        const created = await api.createStudySet(inferredFolder);
        targetSetId = created.studySet.id;
        await loadStudySets(targetSetId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not initialize study set.');
        return;
      }
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadPhase('uploading');
    try {
      const res = await api.uploadFiles(targetSetId, collected, (pct, phase) => {
        setUploadProgress(pct);
        setUploadPhase(phase);
      });
      setUploadNotice(res.summary);
      await loadStudySets(targetSetId);
      await loadSetDetails(targetSetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setUploadPhase(null);
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!selectedSetId) return;
    try {
      await api.deleteFile(selectedSetId, fileId);
      await loadStudySets(selectedSetId);
      await loadSetDetails(selectedSetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete file.');
    }
  };

  const handlePreviewFile = async (fileId: string) => {
    if (!selectedSetId) return;
    try {
      const data = await api.getFileChunks(selectedSetId, fileId);
      setPreviewData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load extracted text preview.');
    }
  };

  const readyCount = useMemo(() => files.filter((f) => f.status === 'ready').length, [files]);
  const errorCount = useMemo(() => files.filter((f) => f.status === 'error').length, [files]);

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading Study Library..." />;
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Upload Notes &amp; Study Library
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Organize notes into Study Sets, upload nested folders or files, and generate quizzes instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedSetId && readyCount > 0 && (
            <>
              <Link
                to={`/chat?set=${encodeURIComponent(selectedSetId)}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition-colors"
              >
                <MessageSquareText className="h-4 w-4 text-sky-400" />
                Ask Your Notes
              </Link>
              <button
                onClick={() => setQuizModalOpen(true)}
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                Generate AI Quiz
              </button>
            </>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Study Set Picker + Creator */}
      <GlassCard className="p-5">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Active Study Set
            </label>
            {studySets.length > 0 ? (
              <select
                value={selectedSetId}
                onChange={(e) => handleSelectSet(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              >
                {studySets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.ready_files ?? 0} ready file{s.ready_files === 1 ? '' : 's'})
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-700 px-3.5 py-2.5 text-sm text-slate-400">
                No study sets yet — create one on the right or drop a folder below.
              </div>
            )}
          </div>

          <form onSubmit={handleCreateSet} className="lg:col-span-6 flex gap-2.5">
            <div className="flex-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Create New Study Set
              </label>
              <input
                type="text"
                value={newSetName}
                onChange={(e) => setNewSetName(e.target.value)}
                placeholder="e.g. Biology 101 — Cell Metabolism"
                className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creatingSet || !newSetName.trim()}
              className="self-end inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/20 px-4 py-2.5 text-sm font-semibold text-violet-100 hover:bg-violet-500/30 disabled:opacity-45 transition-colors cursor-pointer"
            >
              <FolderPlus className="h-4 w-4" />
              {creatingSet ? 'Creating...' : 'Create'}
            </button>
          </form>
        </div>
      </GlassCard>

      {/* Upload Dropzone */}
      <UploadDropzone
        uploading={uploading}
        progress={uploadProgress}
        phase={uploadPhase}
        onFilesSelected={handleFilesSelected}
      />

      {/* Upload batch summary */}
      {uploadNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-100">
          <span>
            Processed <strong>{uploadNotice.total}</strong> file{uploadNotice.total === 1 ? '' : 's'}:{' '}
            <span className="text-emerald-300 font-semibold">{uploadNotice.ready} ready</span>
            {uploadNotice.failed > 0 && (
              <>
                {' '}
                • <span className="text-rose-300 font-semibold">{uploadNotice.failed} failed/unsupported</span>
              </>
            )}
          </span>
          {readyCount > 0 && (
            <button
              onClick={() => setQuizModalOpen(true)}
              className="text-xs font-semibold text-white underline underline-offset-4 hover:text-sky-300 cursor-pointer"
            >
              Generate Quiz Now →
            </button>
          )}
        </div>
      )}

      {/* Uploaded Files List */}
      <GlassCard className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              {activeSet ? `${activeSet.name} — Uploaded Materials` : 'Uploaded Materials'}
            </h2>
            <p className="text-xs text-slate-400">
              {readyCount} readable file{readyCount === 1 ? '' : 's'} • {totalChunks} indexed text sections
              {errorCount > 0 ? ` • ${errorCount} with errors` : ''}
            </p>
          </div>
          {readyCount > 0 && (
            <button
              onClick={() => setQuizModalOpen(true)}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Quiz ({readyCount} file{readyCount === 1 ? '' : 's'})
            </button>
          )}
        </div>

        {files.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-7 w-7" />}
            title="No study materials uploaded yet"
            description="Drop a folder containing PDF, DOCX, PPTX, or TXT notes above to extract text and start generating AI quizzes."
          />
        ) : (
          <div className="space-y-2.5">
            {files.map((f) => (
              <div
                key={f.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                  f.status === 'ready'
                    ? 'border-white/10 bg-slate-900/50 hover:border-white/20'
                    : 'border-rose-500/30 bg-rose-500/5'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {f.status === 'ready' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <span className="font-medium text-sm text-white truncate">{f.relative_path}</span>
                    <StatusBadge tone={f.status === 'ready' ? 'blue' : 'rose'}>
                      {f.extension.replace('.', '').toUpperCase() || 'FILE'}
                    </StatusBadge>
                    <span className="text-xs text-slate-400">{formatBytes(f.size_bytes)}</span>
                  </div>

                  {f.status === 'ready' ? (
                    <p className="text-xs text-slate-400 pl-6">
                      {f.page_or_section_count} page/section{f.page_or_section_count === 1 ? '' : 's'} •{' '}
                      {f.char_count.toLocaleString()} extracted characters
                    </p>
                  ) : (
                    <p className="text-xs text-rose-300 pl-6">{f.error_message}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {f.status === 'ready' && (
                    <button
                      onClick={() => handlePreviewFile(f.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-400" />
                      Preview Text
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteFile(f.id)}
                    className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    title="Remove file"
                    aria-label="Remove file"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Quiz Generator Modal */}
      <QuizGeneratorModal
        open={quizModalOpen}
        studySetName={activeSet?.name || 'Study Set'}
        onClose={() => setQuizModalOpen(false)}
        onGenerate={async (cfg) => {
          const res = await api.generateQuiz({
            studySetId: selectedSetId,
            ...cfg,
          });
          setQuizModalOpen(false);
          navigate(`/quiz/${res.quizId}`);
        }}
      />

      {/* Extracted Text Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-bold text-white">{previewData.file.relative_path}</h3>
                <p className="text-xs text-slate-400">
                  {previewData.chunks.length} extracted sections •{' '}
                  {previewData.file.char_count.toLocaleString()} characters
                </p>
              </div>
              <button
                onClick={() => setPreviewData(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-2">
              {previewData.chunks.map((chunk) => (
                <div
                  key={chunk.id}
                  className="rounded-xl border border-white/10 bg-slate-950/70 p-4 space-y-2"
                >
                  <StatusBadge tone="violet">{chunk.source_label}</StatusBadge>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-300 leading-relaxed">
                    {chunk.content}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
