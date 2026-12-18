import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function ErrorBanner({
  message,
  title = 'Something went wrong',
  onDismiss,
}: {
  message: string;
  title?: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
      <div className="flex-1">
        <p className="font-semibold text-rose-100">{title}</p>
        <p className="mt-0.5 text-rose-200/90 leading-relaxed">{message}</p>
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="rounded-lg p-1 text-rose-300 hover:bg-rose-500/20 transition-colors"
          aria-label="Dismiss error"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
