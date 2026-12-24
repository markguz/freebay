'use client';

interface DividerWithTextProps {
  text?: string;
  className?: string;
}

export default function DividerWithText({
  text = 'OR',
  className = '',
}: DividerWithTextProps) {
  return (
    <div
      className={`relative flex items-center w-full ${className}`}
      role="separator"
      aria-label={text}
    >
      <div className="grow border-t border-slate-200 dark:border-slate-800" />
      <span className="shrink mx-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {text}
      </span>
      <div className="grow border-t border-slate-200 dark:border-slate-800" />
    </div>
  );
}
