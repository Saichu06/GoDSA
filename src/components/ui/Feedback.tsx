import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from './cn';

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'strong';

const BADGE_TONE: Record<Tone, string> = {
  neutral: 'border-line bg-surface-2 text-fg-muted',
  accent: 'border-accent-line bg-accent-soft text-accent-fg',
  success: 'border-success-line bg-success-soft text-success',
  warning: 'border-warning-line bg-warning-soft text-warning',
  danger: 'border-danger-line bg-danger-soft text-danger',
  strong: 'border-navy bg-navy text-fg-inverse',
};

const DOT_TONE: Record<Tone, string> = {
  neutral: 'bg-fg-subtle',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  strong: 'bg-fg',
};

export const Badge: React.FC<{
  tone?: Tone;
  dot?: boolean;
  mono?: boolean;
  className?: string;
  title?: string;
  children: React.ReactNode;
}> = ({ tone = 'neutral', dot = false, mono = false, className, title, children }) => (
  <span
    title={title}
    className={cn(
      'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 text-[11px] font-medium leading-none',
      mono && 'font-mono',
      BADGE_TONE[tone],
      className
    )}
  >
    {dot ? <span className={cn('h-1.5 w-1.5 rounded-full', DOT_TONE[tone])} aria-hidden="true" /> : null}
    {children}
  </span>
);

/** Minimal coloured dot + label, for low-noise categorical values. */
export const DotLabel: React.FC<{ tone: Tone; children: React.ReactNode; className?: string }> = ({
  tone,
  children,
  className,
}) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-fg-muted', className)}>
    <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_TONE[tone])} aria-hidden="true" />
    {children}
  </span>
);

export const Progress: React.FC<{
  value: number;
  max?: number;
  tone?: 'accent' | 'success' | 'warning' | 'danger' | 'neutral';
  size?: 'xs' | 'sm';
  className?: string;
  label?: string;
}> = ({ value, max = 100, tone = 'accent', size = 'xs', className, label }) => {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const fill: Record<string, string> = {
    accent: 'bg-accent',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    neutral: 'bg-fg-subtle',
  };
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('w-full overflow-hidden rounded-full bg-surface-3', size === 'xs' ? 'h-1' : 'h-1.5', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-300', fill[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
};

/** Inline progress used in tables: bar + right-aligned percentage. */
export const MeterCell: React.FC<{ percent: number; tone?: 'accent' | 'success' }> = ({ percent, tone = 'accent' }) => (
  <div className="flex items-center gap-2.5">
    <Progress value={percent} tone={tone} className="flex-1" />
    <span className="w-9 text-right font-mono text-xs text-fg-muted tnum">{percent}%</span>
  </div>
);

export const EmptyState: React.FC<{
  icon?: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}> = ({ icon: Icon, title, description, action, compact = false, className }) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center text-center',
      compact ? 'gap-1.5 px-4 py-6' : 'gap-2 px-6 py-12',
      className
    )}
  >
    {Icon ? (
      <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface-2">
        <Icon className="h-4 w-4 text-fg-subtle" aria-hidden="true" />
      </div>
    ) : null}
    <p className="text-[13px] font-medium text-fg">{title}</p>
    {description ? <p className="max-w-sm text-xs leading-relaxed text-fg-subtle">{description}</p> : null}
    {action ? <div className="mt-2">{action}</div> : null}
  </div>
);

type NoticeTone = 'info' | 'success' | 'warning' | 'danger';
const NOTICE: Record<NoticeTone, { cls: string; icon: LucideIcon }> = {
  info: { cls: 'border-accent-line bg-accent-soft text-accent-fg', icon: Info },
  success: { cls: 'border-success-line bg-success-soft text-success', icon: CheckCircle2 },
  warning: { cls: 'border-warning-line bg-warning-soft text-warning', icon: AlertTriangle },
  danger: { cls: 'border-danger-line bg-danger-soft text-danger', icon: XCircle },
};

export const Notice: React.FC<{
  tone?: NoticeTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}> = ({ tone = 'info', title, children, onDismiss, className }) => {
  const { cls, icon: Icon } = NOTICE[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-2.5 rounded-md border px-3 py-2.5 text-xs', cls, className)}>
      <Icon className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-fg-muted">{children}</div> : null}
      </div>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100">
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Toasts                                                                     */
/* -------------------------------------------------------------------------- */

interface ToastItem {
  id: number;
  tone: NoticeTone;
  title: string;
  description?: string;
}

interface ToastContextValue {
  toast: (t: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => undefined });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setItems((prev) => prev.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (t: Omit<ToastItem, 'id'>) => {
      const id = ++seq.current;
      setItems((prev) => [...prev.slice(-3), { ...t, id }]);
      window.setTimeout(() => dismiss(id), t.tone === 'danger' ? 6000 : 3800);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      >
        {items.map((t) => {
          const { icon: Icon } = NOTICE[t.tone];
          const iconColor: Record<NoticeTone, string> = {
            info: 'text-accent',
            success: 'text-success',
            warning: 'text-warning',
            danger: 'text-danger',
          };
          return (
            <div
              key={t.id}
              role="status"
              className="gd-toast-in pointer-events-auto flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-pop"
            >
              <Icon className={cn('mt-px h-4 w-4 shrink-0', iconColor[t.tone])} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-fg">{t.title}</p>
                {t.description ? <p className="mt-0.5 text-xs text-fg-muted">{t.description}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded p-0.5 text-fg-subtle hover:bg-hover hover:text-fg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
