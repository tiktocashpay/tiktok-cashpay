import type { ReactNode } from 'react';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Fingerprint,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { formatDateTime, formatMoney } from '../lib/format';

export interface PaymentStep {
  key: string;
  label: string;
  description?: string;
}

export function PaymentFlowShell({
  eyebrow,
  title,
  description,
  steps,
  current,
  children,
  aside,
}: {
  eyebrow: string;
  title: string;
  description: string;
  steps: PaymentStep[];
  current: number;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#08080c] text-white shadow-[0_40px_100px_-50px_rgba(0,0,0,0.9)]">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#25f4ee]/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 top-10 h-80 w-80 rounded-full bg-[#fe2c55]/25 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.16] [background-image:linear-gradient(rgba(255,255,255,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:64px_64px]" />
      <div className="relative p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
              <LockKeyhole className="h-3 w-3 text-[#25f4ee]" /> {eyebrow}
            </p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-[1.9rem]">{title}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/60">{description}</p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#25f4ee]/15 text-[#25f4ee]">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Pagamento</p>
              <p className="text-xs font-semibold text-white">Protegido e auditado</p>
            </div>
          </div>
        </div>

        <PaymentSteps steps={steps} current={current} />

        <div className={`mt-6 grid gap-5 ${aside ? 'lg:grid-cols-[1.35fr_0.65fr]' : ''}`}>
          <div className="min-w-0">{children}</div>
          {aside && <div className="min-w-0">{aside}</div>}
        </div>
      </div>
    </section>
  );
}

export function PaymentSteps({ steps, current }: { steps: PaymentStep[]; current: number }) {
  return (
    <ol className="mt-6 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step.key} className="min-w-[135px] flex-1">
            <div
              className={`flex h-full items-start gap-2 rounded-2xl border px-3 py-2.5 ${
                active
                  ? 'border-[#25f4ee]/50 bg-[#25f4ee]/10'
                  : done
                    ? 'border-emerald-400/30 bg-emerald-400/10'
                    : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  done
                    ? 'bg-emerald-400 text-[#061014]'
                    : active
                      ? 'bg-[#25f4ee] text-[#061014]'
                      : 'bg-white/10 text-white/50'
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span className="min-w-0">
                <span className={`block text-xs font-semibold ${active || done ? 'text-white' : 'text-white/50'}`}>
                  {step.label}
                </span>
                {step.description && <span className="mt-0.5 block text-[10px] leading-4 text-white/40">{step.description}</span>}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function PaymentPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-white/10 bg-white/[0.045] p-4 sm:p-5 ${className}`}>{children}</div>;
}

export function PaymentAmount({
  label,
  amount,
  currency,
  hint,
}: {
  label: string;
  amount: number;
  currency: string;
  hint?: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{formatMoney(amount, currency)}</p>
      {hint && <p className="mt-1 text-xs text-white/45">{hint}</p>}
    </div>
  );
}

export function PaymentMethodCard({
  title,
  subtitle,
  meta,
  selected,
  disabled,
  onSelect,
}: {
  title: string;
  subtitle: string;
  meta?: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${
        selected
          ? 'border-[#25f4ee]/60 bg-[#25f4ee]/10 shadow-[0_0_0_1px_rgba(37,244,238,0.2)]'
          : 'border-white/10 bg-white/[0.03] hover:border-white/25'
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${selected ? 'bg-[#25f4ee] text-[#061014]' : 'bg-white/10 text-white/60'}`}>
        <Smartphone className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-white">{title}</span>
          {selected && <span className="rounded-full bg-[#25f4ee]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#25f4ee]">Selecionado</span>}
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-white/50">{subtitle}</span>
        {meta && <span className="mt-1 block text-[11px] font-medium text-white/70">{meta}</span>}
      </span>
      <span className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-[#25f4ee] bg-[#25f4ee] text-[#061014]' : 'border-white/25'}`}>
        {selected && <Check className="h-3 w-3" />}
      </span>
    </button>
  );
}

export function VerificationList({
  items,
}: {
  items: { label: string; detail?: string; status: 'done' | 'active' | 'pending' | 'warning' }[];
}) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => {
        const icon =
          item.status === 'done' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : item.status === 'active' ? (
            <Fingerprint className="h-4 w-4 text-[#25f4ee]" />
          ) : item.status === 'warning' ? (
            <Clock3 className="h-4 w-4 text-amber-300" />
          ) : (
            <span className="h-4 w-4 rounded-full border border-white/25" />
          );
        return (
          <li key={item.label} className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0">{icon}</span>
            <span className="min-w-0">
              <span className={`block text-xs font-semibold ${item.status === 'pending' ? 'text-white/45' : 'text-white/85'}`}>
                {item.label}
              </span>
              {item.detail && <span className="mt-0.5 block text-[11px] leading-4 text-white/40">{item.detail}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function PaymentReceipt({
  amount,
  currency,
  reference,
  paidAt,
  recipient,
  method,
  status = 'Concluído',
}: {
  amount: number;
  currency: string;
  reference: string;
  paidAt: string;
  recipient: string;
  method: string;
  status?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-4">
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/20 blur-2xl" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <BadgeCheck className="h-5 w-5" /> {status}
          </span>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
            Comprovativo
          </span>
        </div>
        <p className="mt-3 text-2xl font-extrabold text-white">{formatMoney(amount, currency)}</p>
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-white/40">Beneficiário</dt>
            <dd className="font-medium text-white/85">{recipient}</dd>
          </div>
          <div>
            <dt className="text-white/40">Método</dt>
            <dd className="font-medium text-white/85">{method}</dd>
          </div>
          <div>
            <dt className="text-white/40">Referência</dt>
            <dd className="font-mono font-medium text-white/85">{reference}</dd>
          </div>
          <div>
            <dt className="text-white/40">Data</dt>
            <dd className="font-medium text-white/85">{formatDateTime(paidAt)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function PaymentSecurityNote({ children }: { children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
      <p className="flex items-center gap-2 text-xs font-semibold text-white/80">
        <Sparkles className="h-3.5 w-3.5 text-[#fe2c55]" /> Verificação em etapas
      </p>
      <p className="mt-1.5 text-[11px] leading-5 text-white/45">
        {children ?? 'Confirme o destinatário, o valor e a referência antes de pagar. Os comprovativos são comprimidos, validados manualmente e eliminados após 3 dias; permanece o histórico. A TikTok CashPay não pede palavras-passe, PIN ou códigos de acesso.'}
      </p>
    </div>
  );
}

export function PaymentNextButton({
  children,
  onClick,
  disabled,
  loading,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#fe2c55] via-[#ff3d63] to-[#ff6b86] px-4 py-2.5 text-sm font-bold text-white shadow-[0_18px_36px_-20px_rgba(254,44,85,0.9)] transition hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children} <ChevronRight className="h-4 w-4" />
    </button>
  );
}
