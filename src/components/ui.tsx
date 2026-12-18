import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactElement, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, MoreHorizontal, X, XCircle } from 'lucide-react';
import { toneClass } from '../lib/format';
import { formatAccountNumber, formatMoneyInput, formatPhone } from '../lib/masks';
import { useFocusTrap } from '../lib/useFocusTrap';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[#fe2c55] text-white shadow-sm hover:bg-[#ff3d63] active:bg-[#e11d48] disabled:bg-slate-200 disabled:text-slate-500',
  secondary:
    'border border-slate-300 bg-white text-navy-900 shadow-sm hover:border-slate-400 hover:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400',
  ghost: 'text-navy-800 hover:bg-slate-100 disabled:text-slate-400',
  danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-500 active:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-500',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  loading?: boolean;
}

export function Button({ variant = 'primary', size = 'md', loading, className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex touch-manipulation items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fe2c55] focus-visible:ring-offset-2 active:translate-y-px disabled:cursor-not-allowed ${
        size === 'sm' ? 'min-h-10 px-3 text-xs' : 'min-h-11 px-4 py-2.5 text-sm'
      } ${VARIANTS[variant]} ${className}`}
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  className = '',
}: {
  label: string;
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneClass(tone)} ${className}`}
    >
      {label}
    </span>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-navy-900">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">{eyebrow}</p>
        )}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.7rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} aria-hidden="true" />;
}

export function AdGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card overflow-hidden">
          <Skeleton className="aspect-video w-full rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <div className="flex items-center justify-between pt-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="card p-5" aria-hidden="true">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="mt-2 h-3 w-64" />
      <div className="mt-5 divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="h-5 w-20 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  const generatedId = useId();
  const childId = isValidElement(children) ? (children.props as { id?: string }).id : undefined;
  const controlId = htmlFor ?? childId ?? generatedId;
  const messageId = `${controlId}-message`;
  const describedBy = error || hint ? messageId : undefined;
  const isNativeControl =
    isValidElement(children) &&
    (typeof children.type !== 'string' || ['input', 'select', 'textarea'].includes(children.type));
  const control =
    isNativeControl && isValidElement(children)
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id: childId ?? controlId,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': describedBy,
        })
      : children;

  return (
    <div>
      <label className="label" htmlFor={controlId}>
        {label}
      </label>
      {control}
      {error ? (
        <p id={messageId} role="alert" className="mt-1 flex items-start gap-1 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`input ${props.className ?? ''}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`input min-h-[96px] ${props.className ?? ''}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`input ${props.className ?? ''}`} />;
}

export function PhoneInput({
  value,
  onValueChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <TextInput
      {...props}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={formatPhone(value)}
      onChange={(event) => onValueChange(formatPhone(event.target.value))}
    />
  );
}

export function AccountInput({
  value,
  onValueChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <TextInput
      {...props}
      inputMode="text"
      autoCapitalize="characters"
      value={formatAccountNumber(value)}
      onChange={(event) => onValueChange(formatAccountNumber(event.target.value))}
    />
  );
}

export function MoneyInput({
  value,
  onValueChange,
  currency,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onValueChange: (value: string) => void;
  currency?: string;
}) {
  return (
    <div className="relative">
      <TextInput
        {...props}
        type="text"
        inputMode="numeric"
        value={formatMoneyInput(value)}
        onChange={(event) => onValueChange(event.target.value.replace(/\D/g, '').slice(0, 12))}
        className={`pr-16 ${props.className ?? ''}`}
      />
      {currency && (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-slate-500">
          {currency}
        </span>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-card">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'A carregar…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-600" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-700 border-t-transparent" />
      {label}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function RowActions({ label = 'Ações', children }: { label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top?: number; bottom?: number; left: number }>({ left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 192;
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    const above = rect.bottom > window.innerHeight * 0.62;
    setPosition(
      above
        ? { bottom: window.innerHeight - rect.top + 6, left }
        : { top: rect.bottom + 6, left },
    );
    setOpen(true);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fe2c55]"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            style={position}
            className="fixed z-[60] max-h-72 w-48 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-pop"
          >
            <div onClick={() => setOpen(false)}>{children}</div>
          </div>,
          document.body,
        )}
    </>
  );
}

export function RowAction({
  children,
  onSelect,
  icon,
  tone = 'default',
}: {
  children: ReactNode;
  onSelect: () => void;
  icon?: ReactNode;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
        tone === 'danger' ? 'text-rose-700 hover:bg-rose-50' : 'text-navy-800 hover:bg-slate-50'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

export function TableSkeleton({ rows = 6, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <div className="card mt-4 overflow-hidden" aria-hidden="true">
      <div className="table-wrap">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr>
              {Array.from({ length: columns }).map((_, index) => (
                <th key={index} className="th">
                  <Skeleton className="h-3 w-20" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, row) => (
              <tr key={row}>
                {Array.from({ length: columns }).map((__, column) => (
                  <td key={column} className="td">
                    <Skeleton className={`h-4 ${column === 0 ? 'w-32' : 'w-20'}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const root = document.getElementById('root');
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      root?.removeAttribute('inert');
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-[#050507]/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-full max-w-lg animate-scale-in flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-base font-bold text-navy-900">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fe2c55]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex shrink-0 justify-end gap-2 border-t border-line bg-white/95 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

const NOTICE_TONES = {
  info: {
    shell: 'border-white/10 bg-[#101a1c] text-white',
    icon: 'bg-[#25f4ee]/15 text-[#25f4ee]',
    body: 'text-white/70',
  },
  warning: {
    shell: 'border-[#fe2c55]/25 bg-[#1b1115] text-white',
    icon: 'bg-[#fe2c55]/15 text-[#fe2c55]',
    body: 'text-white/75',
  },
  danger: {
    shell: 'border-[#fe2c55]/40 bg-[#2a0b12] text-white',
    icon: 'bg-[#fe2c55] text-white',
    body: 'text-white/80',
  },
  success: {
    shell: 'border-[#25f4ee]/25 bg-[#0b1a17] text-white',
    icon: 'bg-[#25f4ee]/15 text-[#25f4ee]',
    body: 'text-white/75',
  },
} as const;

const NOTICE_ICONS = {
  info: Info,
  warning: AlertTriangle,
  danger: XCircle,
  success: CheckCircle2,
} as const;

type NoticeTone = keyof typeof NOTICE_TONES;

export function Notice({
  tone = 'info',
  title,
  children,
  className = '',
  compact = false,
}: {
  tone?: NoticeTone;
  title?: string;
  children: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  const styles = NOTICE_TONES[tone];
  const Icon = NOTICE_ICONS[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-2xl border shadow-[0_10px_30px_-24px_rgba(0,0,0,0.8)] ${
        compact ? 'p-3' : 'p-4'
      } ${styles.shell} ${className}`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-full ${
          compact ? 'h-8 w-8' : 'h-9 w-9'
        } ${styles.icon}`}
        aria-hidden="true"
      >
        <Icon className={compact ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="text-[13px] font-semibold leading-5 tracking-[-0.01em] text-white">{title}</p>}
        <div className={`text-[13px] leading-6 ${title ? 'mt-0.5' : ''} ${styles.body}`}>{children}</div>
      </div>
    </div>
  );
}

export function Alert({
  tone = 'info',
  title,
  children,
  className,
  compact,
}: {
  tone?: NoticeTone;
  title?: string;
  children: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <Notice tone={tone} title={title} className={className} compact={compact}>
      {children}
    </Notice>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-navy-800" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}
