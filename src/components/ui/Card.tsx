import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement> & { as?: 'div' | 'section' }> = ({
  as = 'section',
  className,
  children,
  ...rest
}) => {
  const Comp = as;
  return (
    <Comp className={cn('rounded-lg border border-line bg-surface shadow-card', className)} {...rest}>
      {children}
    </Comp>
  );
};

interface CardHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}

export const CardHeader: React.FC<CardHeaderProps> = ({ title, description, icon: Icon, actions, className }) => (
  <header
    className={cn(
      'flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-2.5',
      className
    )}
  >
    <div className="flex min-w-0 items-center gap-2">
      {Icon ? <Icon className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" /> : null}
      <div className="min-w-0">
        <h2 className="truncate text-[13px] font-semibold tracking-[-0.005em] text-fg">{title}</h2>
        {description ? <p className="truncate text-xs text-fg-subtle">{description}</p> : null}
      </div>
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
  </header>
);

export const CardBody: React.FC<React.HTMLAttributes<HTMLDivElement> & { flush?: boolean }> = ({
  flush = false,
  className,
  children,
  ...rest
}) => (
  <div className={cn(flush ? '' : 'p-4', className)} {...rest}>
    {children}
  </div>
);

/** Page-level toolbar: concise description on the left, actions on the right. */
export const PageHeader: React.FC<{
  description?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ description, meta, actions, className }) => (
  <div className={cn('mb-5 flex flex-wrap items-end justify-between gap-3', className)}>
    <div className="min-w-0 space-y-1">
      {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
      {description ? <p className="max-w-2xl text-[13px] text-fg-muted">{description}</p> : null}
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
  </div>
);

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: React.ReactNode;
  icon?: LucideIcon;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Fixed-rhythm metric card: label row, value, optional visual, footer pinned to bottom. */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  icon: Icon,
  footer,
  children,
  action,
  className,
}) => (
  <Card as="div" className={cn('flex min-h-[132px] flex-col p-4', className)}>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-fg-muted">{label}</span>
      {action ?? (Icon ? <Icon className="h-3.5 w-3.5 text-fg-subtle" aria-hidden="true" /> : null)}
    </div>
    <div className="mt-2.5 flex items-baseline gap-1.5">
      <span className="font-mono text-[26px] font-semibold leading-none tracking-[-0.03em] text-fg tnum">{value}</span>
      {unit ? <span className="font-mono text-[13px] text-fg-subtle tnum">{unit}</span> : null}
    </div>
    {children ? <div className="mt-3">{children}</div> : null}
    {footer ? <div className="mt-auto pt-3 text-xs text-fg-subtle">{footer}</div> : null}
  </Card>
);
