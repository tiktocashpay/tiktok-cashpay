import { useEffect, useState } from 'react';
import { Check, Copy, Gift, Link2, Users } from 'lucide-react';
import type { AffiliateSummary } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { usePricing } from '../../lib/pricing';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Spinner } from '../../components/ui';

export function AffiliatePage() {
  const { push } = useToast();
  const { format: formatLocalPrice } = usePricing();
  const [summary, setSummary] = useState<AffiliateSummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .myAffiliate()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, []);

  async function copyInvite() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary.invite_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      push('Não foi possível copiar. Selecione o link manualmente.', 'error');
    }
  }

  if (summary === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Afiliados</h1>
          <p className="mt-1 text-sm text-slate-600">
            Convide novos utilizadores. Recebe {summary.commission_pct}% sobre pacotes de anúncios confirmados ({summary.store_commission_pct ?? 5}% se o afiliado tiver loja), até{' '}
            {summary.max_referrals} convidados.
          </p>
        </div>
        <Badge label={`${summary.referral_count}/${summary.max_referrals} convidados`} tone="info" />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate-500">
            <Users className="h-4 w-4" /> Convidados
          </p>
          <p className="mt-2 text-3xl font-extrabold text-navy-900">{summary.referral_count}</p>
          <p className="mt-1 text-xs text-slate-500">{summary.remaining} vagas restantes</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate-500">
            <Gift className="h-4 w-4" /> Comissões
          </p>
          <p className="mt-2 text-3xl font-extrabold text-navy-900">{formatLocalPrice(summary.commission_total_usd)}</p>
          <p className="mt-1 text-xs text-slate-500">{summary.commissions.length} comissão(ões) registada(s)</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate-500">
            <Link2 className="h-4 w-4" /> Código
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold tracking-wider text-navy-900">{summary.code}</p>
          <p className="mt-1 text-xs text-slate-500">Máximo de {summary.max_referrals} convidados por conta.</p>
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <p className="text-sm font-semibold text-navy-900">O seu link de convite</p>
        <p className="mt-1 text-xs text-slate-500">
          Partilhe este link. O código fica associado ao registo e as comissões são creditadas automaticamente.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1 rounded-lg border border-line bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">
            <span className="break-all">{summary.invite_url}</span>
          </div>
          <Button type="button" onClick={copyInvite}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
        </div>
      </Card>

      <Alert tone="info">
        <p className="font-semibold">Como funciona</p>
        <p className="mt-1">
          Cada conta pode convidar até {summary.max_referrals} utilizadores. A comissão é {summary.commission_pct}% ({summary.store_commission_pct ?? 5}% para lojas)
          sobre pacotes de anúncios confirmados e fica registada na sua carteira. O link não pode ser usado para criar
          contas duplicadas.
        </p>
      </Alert>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm font-semibold text-navy-900">Convidados</p>
          {summary.referrals.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="Ainda sem convidados" description="Partilhe o seu link para começar." />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {summary.referrals.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div>
                    <p className="font-semibold text-navy-900">{row.name}</p>
                    <p className="text-xs text-slate-500">{row.email}</p>
                  </div>
                  <div className="text-right">
                    <Badge label={row.status === 'active' ? 'Ativo' : 'Cancelado'} tone={row.status === 'active' ? 'success' : 'neutral'} />
                    <p className="mt-1 text-xs text-slate-500">{formatDate(row.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold text-navy-900">Comissões</p>
          {summary.commissions.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="Ainda sem comissões" description="As comissões aparecem aqui quando os convidados compram." />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {summary.commissions.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-slate-600">{formatDate(row.created_at)}</span>
                  <span className="font-semibold text-navy-900">{formatMoney(row.amount, row.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Shell>
  );
}
