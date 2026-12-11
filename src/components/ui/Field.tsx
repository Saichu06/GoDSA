import React from 'react';
import { cn } from './cn';

type FieldSize = 'sm' | 'md';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { fieldSize?: FieldSize }
>(({ fieldSize = 'md', className, ...rest }, ref) => (
  <input ref={ref} className={cn('gd-field', fieldSize === 'sm' && 'gd-field-sm', className)} {...rest} />
));
Input.displayName = 'Input';

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { fieldSize?: FieldSize }> = ({
  fieldSize = 'md',
  className,
  children,
  ...rest
}) => (
  <select className={cn('gd-field', fieldSize === 'sm' && 'gd-field-sm', className)} {...rest}>
    {children}
  </select>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className, ...rest }) => (
  <textarea className={cn('gd-field', className)} {...rest} />
);

export const Checkbox: React.FC<
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: React.ReactNode; hint?: React.ReactNode }
> = ({ label, hint, className, disabled, ...rest }) => (
  <label
    className={cn(
      'inline-flex select-none items-center gap-2 text-[13px] text-fg',
      disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
      className
    )}
  >
    <input type="checkbox" className="gd-check" disabled={disabled} {...rest} />
    <span>
      {label}
      {hint ? <span className="ml-1 text-fg-subtle">{hint}</span> : null}
    </span>
  </label>
);

/** Label + control + optional hint, with consistent vertical rhythm. */
export const Field: React.FC<{
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ label, htmlFor, hint, required, className, children }) => (
  <div className={cn('min-w-0', className)}>
    <label htmlFor={htmlFor} className="gd-label">
      {label}
      {required ? <span className="ml-0.5 text-danger">*</span> : null}
    </label>
    {children}
    {hint ? <p className="mt-1 text-[11px] text-fg-subtle">{hint}</p> : null}
  </div>
);
