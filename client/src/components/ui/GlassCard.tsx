import React from 'react';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: 'default' | 'subtle' | 'highlight';
}

export function GlassCard({ children, className = '', variant = 'default', ...rest }: GlassCardProps) {
  const variantClasses =
    variant === 'subtle'
      ? 'glass-subtle'
      : variant === 'highlight'
        ? 'glass-panel border-violet-500/35 shadow-[0_0_40px_-12px_rgba(124,58,237,0.35)]'
        : 'glass-panel';

  return (
    <div className={`rounded-2xl ${variantClasses} ${className}`} {...rest}>
      {children}
    </div>
  );
}
