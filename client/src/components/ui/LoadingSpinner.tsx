import React from 'react';
import { Sparkles } from 'lucide-react';

export function LoadingSpinner({
  label = 'Loading...',
  sublabel,
  fullScreen = false,
}: {
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-4 text-center ${
        fullScreen ? 'min-h-[60vh]' : 'py-12'
      }`}
    >
      <div className="relative flex h-14 w-14 items-center justify-center">
        <div className="absolute inset-0 rounded-full border-2 border-violet-500/20" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-violet-400 border-r-sky-400" />
        <Sparkles className="h-5 w-5 text-violet-300 animate-pulse" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-100">{label}</p>
        {sublabel && <p className="mt-1 text-xs text-slate-400 max-w-sm">{sublabel}</p>}
      </div>
    </div>
  );
}
