import React, { useRef } from 'react';
import { cn } from './cn';

export interface SegmentOption<T extends string> {
  value: T;
  label: React.ReactNode;
  count?: number;
}

/**
 * Segmented control / tab switcher. Keyboard: Left/Right/Home/End move selection.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  ariaLabel,
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  ariaLabel: string;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % options.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + options.length) % options.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = options.length - 1;
    else return;
    e.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5', className)}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            className={cn(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] font-medium transition-colors duration-100',
              size === 'sm' ? 'h-6 px-2.5 text-xs' : 'h-7 px-3 text-[13px]',
              active
                ? 'bg-surface text-fg shadow-xs ring-1 ring-line dark:bg-surface-3 dark:ring-line-strong'
                : 'text-fg-muted hover:text-fg'
            )}
          >
            {opt.label}
            {typeof opt.count === 'number' ? (
              <span className={cn('font-mono text-[11px] tnum', active ? 'text-fg-muted' : 'text-fg-subtle')}>
                {opt.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Selectable chip used for multi-select tag pickers. */
export const Chip: React.FC<{
  selected?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
}> = ({ selected = false, onClick, children, className }) => {
  const interactive = Boolean(onClick);
  const cls = cn(
    'inline-flex h-6 items-center whitespace-nowrap rounded-sm border px-2 text-xs transition-colors duration-100',
    selected
      ? 'border-accent-line bg-accent-soft font-medium text-accent-fg'
      : 'border-line bg-surface text-fg-muted',
    interactive && !selected && 'hover:border-line-strong hover:text-fg',
    className
  );
  if (!interactive) return <span className={cls}>{children}</span>;
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cls}>
      {children}
    </button>
  );
};

export const Kbd: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <kbd
    className={cn(
      'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-line-strong bg-surface-2 px-1 font-mono text-[10px] text-fg-subtle',
      className
    )}
  >
    {children}
  </kbd>
);
