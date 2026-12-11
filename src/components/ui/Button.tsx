import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost' | 'soft';
export type ButtonSize = 'xs' | 'sm' | 'md';

const BASE =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium select-none ' +
  'transition-[background-color,border-color,color,box-shadow] duration-100 ' +
  'disabled:pointer-events-none disabled:opacity-45';

const SIZES: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-[11px]',
  sm: 'h-7 px-2.5 text-xs',
  md: 'h-8 px-3 text-[13px]',
};

const ICON_ONLY: Record<ButtonSize, string> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
};

const ICON_SIZE: Record<ButtonSize, string> = {
  xs: 'h-3 w-3',
  sm: 'h-3.5 w-3.5',
  md: 'h-3.5 w-3.5',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white shadow-xs hover:bg-accent-hover',
  secondary: 'border border-line-strong bg-surface text-fg shadow-xs hover:bg-hover',
  ghost: 'text-fg-muted hover:bg-hover hover:text-fg',
  danger: 'bg-danger text-white shadow-xs hover:brightness-110',
  'danger-ghost': 'text-fg-subtle hover:bg-danger-soft hover:text-danger',
  soft: 'border border-accent-line bg-accent-soft text-accent-fg hover:border-accent',
};

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  /** Render as a square icon-only button. Requires an accessible label. */
  iconOnly?: boolean;
  className?: string;
  children?: React.ReactNode;
}

type ButtonAsButton = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { href?: undefined };

type ButtonAsLink = CommonProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> & { href: string };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

/**
 * Single button primitive for the whole app. Passing `href` renders an
 * external link (new tab, noopener) with identical styling.
 */
export const Button: React.FC<ButtonProps> = (props) => {
  const {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    iconRight: IconRight,
    iconOnly = false,
    className,
    children,
    ...rest
  } = props;

  const classes = cn(BASE, iconOnly ? ICON_ONLY[size] : SIZES[size], VARIANTS[variant], className);
  const content = (
    <>
      {Icon ? <Icon className={cn(ICON_SIZE[size], 'shrink-0')} aria-hidden="true" /> : null}
      {children}
      {IconRight ? <IconRight className={cn(ICON_SIZE[size], 'shrink-0 opacity-70')} aria-hidden="true" /> : null}
    </>
  );

  if ('href' in rest && rest.href) {
    const { href, ...anchorRest } = rest as ButtonAsLink;
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes} {...anchorRest}>
        {content}
      </a>
    );
  }

  const { type = 'button', ...buttonRest } = rest as ButtonAsButton;
  return (
    <button type={type} className={classes} {...buttonRest}>
      {content}
    </button>
  );
};
