import React, { useRef, useState } from 'react';
import { FileText, FolderUp, UploadCloud, Sparkles } from 'lucide-react';
import { collectFromDataTransfer, collectFromFileList, type CollectedFile } from '../../lib/folderReader';

interface UploadDropzoneProps {
  disabled?: boolean;
  uploading: boolean;
  progress: number;
  phase: 'uploading' | 'processing' | null;
  onFilesSelected: (files: CollectedFile[]) => void;
}

export function UploadDropzone({
  disabled,
  uploading,
  progress,
  phase,
  onFilesSelected,
}: UploadDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled || uploading) return;

    const collected = await collectFromDataTransfer(e.dataTransfer);
    if (collected.length > 0) {
      onFilesSelected(collected);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(collectFromFileList(e.target.files));
      e.target.value = '';
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && !uploading) setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setDragging(false);
      }}
      onDrop={handleDrop}
      className={`relative rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-200 ${
        dragging
          ? 'border-sky-400 bg-sky-500/10 shadow-[0_0_40px_-10px_rgba(56,189,248,0.4)]'
          : 'border-slate-700/80 bg-slate-900/40 hover:border-violet-500/50 hover:bg-slate-900/60'
      } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.pptx,.txt"
        onChange={handleFileInput}
        className="hidden"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        onChange={handleFileInput}
        className="hidden"
      />

      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/25 to-sky-500/25 border border-violet-500/30 text-sky-300 shadow-inner">
        <UploadCloud className="h-8 w-8" />
      </div>

      <h3 className="mt-4 text-lg font-semibold text-white">
        Drop an entire study folder (even nested subfolders) or files here
      </h3>
      <p className="mt-1.5 text-sm text-slate-400 max-w-xl mx-auto">
        Supports <span className="text-slate-200 font-medium">PDF, DOCX, PPTX, and TXT</span> up to 50 MB per file.
        Unsupported or corrupted files are flagged cleanly without stopping the rest of your notes.
      </p>

      {uploading ? (
        <div className="mx-auto mt-6 max-w-md space-y-2.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="flex items-center gap-1.5 text-sky-300">
              <Sparkles className="h-3.5 w-3.5 animate-pulse" />
              {phase === 'processing'
                ? 'Extracting & indexing text from documents...'
                : 'Uploading study materials...'}
            </span>
            <span className="text-slate-300">{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
              style={{ width: `${Math.max(8, progress)}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            <FolderUp className="h-4 w-4" />
            Upload Folder
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <FileText className="h-4 w-4 text-violet-300" />
            Select Individual Files
          </button>
        </div>
      )}
    </div>
  );
}
