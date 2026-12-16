import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { IntegrationStatus, SecurityLight, TestStatus } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[#4F46E5] text-white hover:bg-[#4338CA] shadow-xs disabled:bg-slate-200 disabled:text-slate-400',
    secondary:
      'bg-slate-900 text-white hover:bg-slate-800 shadow-xs disabled:bg-slate-200 disabled:text-slate-400',
    outline:
      'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 shadow-xs disabled:bg-rose-200',
  };
  const sizes = {
    sm: 'h-8 px-3 text-xs rounded-lg',
    md: 'h-9 px-4 text-sm rounded-lg',
    lg: 'h-10 px-5 text-sm rounded-lg',
  };
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function StatusBadge({ status }: { status: IntegrationStatus }) {
  const styles: Record<IntegrationStatus, string> = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    validated: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    testing: 'bg-amber-50 text-amber-700 border-amber-200',
    generated: 'bg-violet-50 text-violet-700 border-violet-200',
    analyzing: 'bg-sky-50 text-sky-700 border-sky-200',
    draft: 'bg-slate-100 text-slate-600 border-slate-200',
    failed: 'bg-rose-50 text-rose-700 border-rose-200',
    rolled_back: 'bg-orange-50 text-orange-700 border-orange-200',
  };
  const labels: Record<IntegrationStatus, string> = {
    active: 'Active (Prod)',
    validated: 'Sandbox Validated',
    testing: 'In Testing',
    generated: 'Code Generated',
    analyzing: 'Analyzed',
    draft: 'Draft',
    failed: 'Failed',
    rolled_back: 'Rolled Back',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        styles[status]
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          status === 'active' && 'bg-emerald-500',
          status === 'validated' && 'bg-indigo-500',
          status === 'testing' && 'bg-amber-500',
          status === 'failed' && 'bg-rose-500',
          status === 'generated' && 'bg-violet-500',
          status === 'rolled_back' && 'bg-orange-500',
          (status === 'draft' || status === 'analyzing') && 'bg-slate-400'
        )}
      />
      {labels[status]}
    </span>
  );
}

export function TestStatusBadge({ status }: { status: TestStatus }) {
  const map: Record<TestStatus, { cls: string; text: string }> = {
    passed: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: 'Passed' },
    failed: { cls: 'bg-rose-50 text-rose-700 border-rose-200', text: 'Failed' },
    warning: { cls: 'bg-amber-50 text-amber-700 border-amber-200', text: 'Warning' },
    not_executed: { cls: 'bg-slate-100 text-slate-600 border-slate-200', text: 'Not Executed' },
  };
  const { cls, text } = map[status];
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium', cls)}>
      {text}
    </span>
  );
}

export function SecurityLightBadge({ light }: { light: SecurityLight }) {
  const map: Record<SecurityLight, { cls: string; label: string }> = {
    green: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Green · Secure' },
    yellow: { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Yellow · Review' },
    red: { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Red · Action Required' },
  };
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium', map[light].cls)}>
      <span
        className={cn(
          'h-2 w-2 rounded-full',
          light === 'green' && 'bg-emerald-500',
          light === 'yellow' && 'bg-amber-500',
          light === 'red' && 'bg-rose-500'
        )}
      />
      {map[light].label}
    </span>
  );
}

export function AppLogoMark({ appName }: { appName: string }) {
  const lower = appName.toLowerCase();
  const palette = lower.includes('calendly')
    ? 'bg-blue-50 text-blue-700 border-blue-200'
    : lower.includes('slack')
      ? 'bg-purple-50 text-purple-700 border-purple-200'
      : lower.includes('salesforce')
        ? 'bg-sky-50 text-sky-700 border-sky-200'
        : lower.includes('jira')
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
          : 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <div
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold',
        palette
      )}
    >
      {appName.slice(0, 2).toUpperCase()}
    </div>
  );
}
