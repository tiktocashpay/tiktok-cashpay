import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function QuickAction({ to, label, icon }: { to: string; label: string; icon: ReactNode }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 shadow-card transition hover:-translate-y-0.5 hover:border-navy-300 active:translate-y-0"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#050507] text-[#25f4ee]">
        {icon}
      </span>
      <span className="min-w-0 text-sm font-semibold text-navy-900">{label}</span>
      <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-navy-700" />
    </Link>
  );
}

export function Metric({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 text-slate-500">
        <p className="text-[11px] font-semibold uppercase tracking-wide">{label}</p>
        {icon}
      </div>
      <p className="mt-2 truncate text-xl font-extrabold text-navy-900">{value}</p>
      <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>
    </div>
  );
}
