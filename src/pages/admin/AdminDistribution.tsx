import { useEffect, useState, type FormEvent } from 'react';
import type { AdTaskSubmission, CompanyModelSettings, CompanyVaultBalance, DistributionEventRow, DistributionRules, RewardSettings } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime, formatMoney } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { PageHeader, Badge, Button, Card, Field, SectionTitle, Select, Spinner, Stat, TextInput } from '../../components/ui';

const EVENT_LABEL: Record<string, { label: string; tone: 'info' | 'success' | 'warning' | 'danger' }> = {
  start: { label: 'Início', tone: 'info' },
  complete: { label: 'Conclusão', tone: 'success' },
  abandon: { label: 'Abandono', tone: 'warning' },
  complaint: { label: 'Reclamação', tone: 'danger' },
};

export function AdminDistribution() {
  const { push } = useToast();
  const [rules, setRules] = useState<DistributionRules | null>(null);
  const [reward, setReward] = useState<RewardSettings | null>(null);
  const [company, setCompany] = useState<CompanyModelSettings | null>(null);
  const [vaults, setVaults] = useState<CompanyVaultBalance[]>([]);
  const [submissions, setSubmissions] = useState<AdTaskSubmission[]>([]);
  const [events, setEvents] = useState<DistributionEventRow[]>([]);
  const [frequency, setFrequency] = useState('3');
  const [quality, setQuality] = useState('0.35');
  const [share, setShare] = useState('45');
  const [houseShare, setHouseShare] = useState('55');
  const [autoReward, setAutoReward] = useState(true);
  const [rewardUsd, setRewardUsd] = useState('0.095');
  const [storeChargeUsd, setStoreChargeUsd] = useState('0.02');
  const [dueDays, setDueDays] = useState('7');
  const [companyEnabled, setCompanyEnabled] = useState(true);
  const [taxPct, setTaxPct] = useState('20');
  const [participantsPct, setParticipantsPct] = useState('60');
  const [profitPct, setProfitPct] = useState('20');
  const [partnerPct, setPartnerPct] = useState('10');
  const [shareReward, setShareReward] = useState('0.12');
  const [publishReward, setPublishReward] = useState('0.15');
  const [freeEntry, setFreeEntry] = useState(true);
  const [weeklyDays, setWeeklyDays] = useState('7');
  const [monthlyDays, setMonthlyDays] = useState('30');
  const [feeStages, setFeeStages] = useState('15,10,5');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function reload() {
    const [ruleRow, eventRows, rewardRow, companyRow, vaultRows, taskRows] = await Promise.all([
      api.getDistributionRules(),
      api.adminDistributions(60),
      api.rewardSettings(),
      api.companyModelSettings(),
      api.companyVaultSummary(),
      api.adminTaskSubmissions(),
    ]);
    setRules(ruleRow);
    setReward(rewardRow);
    setCompany(companyRow);
    setVaults(vaultRows);
    setSubmissions(taskRows);
    setEvents(eventRows);
    setFrequency(String(ruleRow.frequency_cap_per_hour));
    setQuality(String(ruleRow.min_quality_score));
    setShare(String(ruleRow.max_share_per_store_pct));
    setHouseShare(String(ruleRow.house_share_pct));
    setAutoReward(rewardRow.auto_reward_enabled);
    setRewardUsd(String(rewardRow.reward_per_complete_usd));
    setStoreChargeUsd(String(rewardRow.store_charge_per_complete_usd));
    setDueDays(String(rewardRow.store_obligation_due_days));
    setCompanyEnabled(companyRow.company_model_enabled);
    setTaxPct(String(companyRow.company_vault_tax_pct));
    setParticipantsPct(String(companyRow.company_vault_participants_pct));
    setProfitPct(String(companyRow.company_vault_profit_pct));
    setPartnerPct(String(companyRow.store_partner_commission_pct));
    setShareReward(String(companyRow.task_share_reward_usd));
    setPublishReward(String(companyRow.task_publish_reward_usd));
    setFreeEntry(companyRow.free_entry_enabled);
    setWeeklyDays(String(companyRow.weekly_cycle_days));
    setMonthlyDays(String(companyRow.monthly_cycle_days));
    setFeeStages(companyRow.declaration_fee_stages.join(','));
  }

  useEffect(() => {
    reload().catch(() => undefined);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const saved = await api.saveDistributionRules({
        frequency_cap_per_hour: Number(frequency),
        min_quality_score: Number(quality),
        max_share_per_store_pct: Number(share),
        house_share_pct: Number(houseShare),
      });
      setRules(saved);
      await api.updateRewardSettings({
        auto_reward_enabled: autoReward,
        reward_per_complete_usd: Number(rewardUsd),
        store_charge_per_complete_usd: Number(storeChargeUsd),
        store_obligation_due_days: Number(dueDays),
      });
      setReward({
        auto_reward_enabled: autoReward,
        reward_per_complete_usd: Number(rewardUsd),
        store_charge_per_complete_usd: Number(storeChargeUsd),
        store_obligation_due_days: Number(dueDays),
      });
      const companyPayload: CompanyModelSettings = {
        company_model_enabled: companyEnabled,
        company_vault_tax_pct: Number(taxPct),
        company_vault_participants_pct: Number(participantsPct),
        company_vault_profit_pct: Number(profitPct),
        store_partner_commission_pct: Number(partnerPct),
        task_share_reward_usd: Number(shareReward),
        task_publish_reward_usd: Number(publishReward),
        free_entry_enabled: freeEntry,
        weekly_cycle_days: Number(weeklyDays),
        monthly_cycle_days: Number(monthlyDays),
        declaration_fee_stages: feeStages
          .split(',')
          .map((value) => Number(value.trim()))
          .filter((value) => Number.isFinite(value)),
      };
      await api.updateCompanyModelSettings(companyPayload);
      setCompany(companyPayload);
      setVaults(await api.companyVaultSummary());
      push('Regras de distribuição, cofres e parceiros guardadas.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function reviewTask(id: string, decision: 'approved' | 'rejected') {
    const reason = decision === 'rejected' ? window.prompt('Motivo da rejeição') ?? '' : '';
    try {
      await api.reviewAdTaskSubmission(id, decision, reason);
      setSubmissions(await api.adminTaskSubmissions());
      push(decision === 'approved' ? 'Tarefa aprovada e paga.' : 'Tarefa rejeitada.', 'success');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível decidir.', 'error');
    }
  }

  if (!rules || !reward) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const counts = events.reduce(
    (acc, event) => {
      acc[event.event] = (acc[event.event] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <Shell>
      <PageHeader
        eyebrow="Operação"
        title="Distribuição"
        description="Regras aplicadas pelo motor: frequência, qualidade mínima, equilíbrio entre lojas e quota de inventário próprio."
      />

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Eventos recentes" value={events.length} hint="Últimos registos" />
        <Stat label="Inícios" value={counts.start ?? 0} />
        <Stat label="Conclusões" value={counts.complete ?? 0} />
        <Stat label="Reclamações" value={counts.complaint ?? 0} />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {vaults.map((vault) => (
          <Card key={`${vault.kind}-${vault.currency}`} className="p-4">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {vault.kind === 'tax' ? 'Imposto' : vault.kind === 'participants' ? 'Participantes' : 'Lucro'}
            </p>
            <p className="mt-2 text-2xl font-bold text-navy-900">
              {vault.balance.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {vault.currency}
            </p>
            <p className="mt-1 text-xs text-slate-500">Cofre da empresa</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <Card className="h-fit p-5">
          <SectionTitle title="Regras" description={`${company?.company_model_enabled ? 'Modelo da empresa ativo' : 'Modelo antigo'} · atualizado em ${formatDateTime(rules.updated_at)}`} />
          <form className="space-y-4" onSubmit={onSubmit}>
            {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
            <Field label="Frequência máxima por hora" htmlFor="frequency" hint="Por utilizador e por anúncio (1–20).">
              <TextInput
                id="frequency"
                type="number"
                min={1}
                max={20}
                value={frequency}
                onChange={(event) => setFrequency(event.target.value)}
              />
            </Field>
            <Field label="Qualidade mínima" htmlFor="quality" hint="0 a 1. Abaixo do valor, o anúncio perde prioridade.">
              <TextInput
                id="quality"
                type="number"
                min={0}
                max={1}
                step="0.05"
                value={quality}
                onChange={(event) => setQuality(event.target.value)}
              />
            </Field>
            <Field label="Quota máxima por loja (%)" htmlFor="share" hint="Evita concentração excessiva numa loja.">
              <TextInput
                id="share"
                type="number"
                min={10}
                max={100}
                value={share}
                onChange={(event) => setShare(event.target.value)}
              />
            </Field>
            <Field
              label="Quota de inventário próprio (%)"
              htmlFor="house-share"
              hint="Percentagem diária reservada ao inventário da plataforma."
            >
              <TextInput
                id="house-share"
                type="number"
                min={50}
                max={95}
                value={houseShare}
                onChange={(event) => setHouseShare(event.target.value)}
              />
            </Field>
            <div className="border-t border-slate-100 pt-4">
              <p className="text-sm font-semibold text-navy-900">Remuneração automática</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Cada conclusão gera uma recompensa para o utilizador e uma obrigação para a loja. O token da
                sessão impede eventos sem origem.
              </p>
              <div className="mt-3 space-y-3">
                <Field label="Estado" htmlFor="auto-reward">
                  <Select
                    id="auto-reward"
                    value={autoReward ? 'on' : 'off'}
                    onChange={(event) => setAutoReward(event.target.value === 'on')}
                  >
                    <option value="on">Ativa</option>
                    <option value="off">Desativada</option>
                  </Select>
                </Field>
                <Field label="Recompensa por conclusão (USD)" htmlFor="reward-usd" hint="Convertida para a moeda do utilizador.">
                  <TextInput
                    id="reward-usd"
                    type="number"
                    min={0}
                    step="0.001"
                    value={rewardUsd}
                    onChange={(event) => setRewardUsd(event.target.value)}
                  />
                </Field>
                <Field label="Cobrança à loja (USD)" htmlFor="store-charge-usd" hint="Convertida para a moeda da conta da loja.">
                  <TextInput
                    id="store-charge-usd"
                    type="number"
                    min={0}
                    step="0.001"
                    value={storeChargeUsd}
                    onChange={(event) => setStoreChargeUsd(event.target.value)}
                  />
                </Field>
                <Field label="Prazo da obrigação (dias)" htmlFor="due-days" hint="1 a 90 dias.">
                  <TextInput
                    id="due-days"
                    type="number"
                    min={1}
                    max={90}
                    value={dueDays}
                    onChange={(event) => setDueDays(event.target.value)}
                  />
                </Field>
              </div>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <p className="text-sm font-semibold text-navy-900">Modelo da empresa</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                O anunciante paga à empresa. A receita é dividida em imposto, participantes e lucro. A comissão
                da loja parceira sai do lucro. Participantes só recebem se o cofre de participantes tiver saldo.
              </p>
              <div className="mt-3 space-y-3">
                <Field label="Modelo ativo" htmlFor="company-enabled">
                  <Select
                    id="company-enabled"
                    value={companyEnabled ? 'on' : 'off'}
                    onChange={(event) => setCompanyEnabled(event.target.value === 'on')}
                  >
                    <option value="on">Ativo</option>
                    <option value="off">Desativado</option>
                  </Select>
                </Field>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Imposto %" htmlFor="tax-pct">
                    <TextInput id="tax-pct" type="number" min={0} max={100} step="0.1" value={taxPct} onChange={(event) => setTaxPct(event.target.value)} />
                  </Field>
                  <Field label="Participantes %" htmlFor="participants-pct">
                    <TextInput id="participants-pct" type="number" min={0} max={100} step="0.1" value={participantsPct} onChange={(event) => setParticipantsPct(event.target.value)} />
                  </Field>
                  <Field label="Lucro %" htmlFor="profit-pct">
                    <TextInput id="profit-pct" type="number" min={0} max={100} step="0.1" value={profitPct} onChange={(event) => setProfitPct(event.target.value)} />
                  </Field>
                </div>
                <Field label="Comissão da loja parceira (%)" htmlFor="partner-pct" hint="Sai do lucro da empresa e entra no cofre de lucro da loja.">
                  <TextInput id="partner-pct" type="number" min={0} max={100} step="0.1" value={partnerPct} onChange={(event) => setPartnerPct(event.target.value)} />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Partilha (USD)" htmlFor="share-reward">
                    <TextInput id="share-reward" type="number" min={0} step="0.001" value={shareReward} onChange={(event) => setShareReward(event.target.value)} />
                  </Field>
                  <Field label="Publicação (USD)" htmlFor="publish-reward">
                    <TextInput id="publish-reward" type="number" min={0} step="0.001" value={publishReward} onChange={(event) => setPublishReward(event.target.value)} />
                  </Field>
                </div>
                <Field label="Entrada gratuita" htmlFor="free-entry">
                  <Select id="free-entry" value={freeEntry ? 'on' : 'off'} onChange={(event) => setFreeEntry(event.target.value === 'on')}>
                    <option value="on">Sim</option>
                    <option value="off">Não</option>
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Ciclo semanal (dias)" htmlFor="weekly-days">
                    <TextInput id="weekly-days" type="number" min={1} max={90} value={weeklyDays} onChange={(event) => setWeeklyDays(event.target.value)} />
                  </Field>
                  <Field label="Ciclo mensal (dias)" htmlFor="monthly-days">
                    <TextInput id="monthly-days" type="number" min={1} max={365} value={monthlyDays} onChange={(event) => setMonthlyDays(event.target.value)} />
                  </Field>
                </div>
                <Field label="Taxa de declaração por etapas (%)" htmlFor="fee-stages" hint="Separadas por vírgulas. Descem ao longo dos ciclos.">
                  <TextInput id="fee-stages" value={feeStages} onChange={(event) => setFeeStages(event.target.value)} />
                </Field>
              </div>
            </div>
            <Button type="submit" loading={saving}>
              Guardar regras
            </Button>
          </form>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-5 pt-5">
            <SectionTitle title="Eventos recentes" description="Cada distribuição gera um evento rastreável." />
          </div>
          <div className="hidden md:block table-wrap">
            <table className="w-full min-w-[700px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Anúncio</th>
                  <th className="th">Loja</th>
                  <th className="th">Evento</th>
                  <th className="th">Tempo</th>
                  <th className="th">Quando</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="td max-w-[220px] truncate">{event.ad_title}</td>
                    <td className="td">{event.store_name}</td>
                    <td className="td">
                      <Badge label={EVENT_LABEL[event.event]?.label ?? event.event} tone={EVENT_LABEL[event.event]?.tone ?? 'neutral'} />
                    </td>
                    <td className="td">{event.watched_seconds}s</td>
                    <td className="td whitespace-nowrap text-slate-500">{formatDateTime(event.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {events.map((event) => (
              <div key={event.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy-900">{event.ad_title}</p>
                    <p className="truncate text-xs text-slate-500">{event.store_name}</p>
                  </div>
                  <Badge
                    label={EVENT_LABEL[event.event]?.label ?? event.event}
                    tone={EVENT_LABEL[event.event]?.tone ?? 'neutral'}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span>{event.watched_seconds}s assistidos</span>
                  <span>{formatDateTime(event.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
          {events.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Sem eventos registados.</p>}
        </Card>
      </div>

      <Card className="mt-4 overflow-hidden">
        <div className="px-5 pt-5">
          <SectionTitle title="Provas de tarefas" description="Partilhas e publicações só são pagas depois de aprovadas." />
        </div>
        <div className="table-wrap mt-3">
          <table className="w-full min-w-[760px]">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Tarefa</th>
                <th className="th">Participante</th>
                <th className="th">Anúncio</th>
                <th className="th">Valor</th>
                <th className="th">Estado</th>
                <th className="th">Ações</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((row) => (
                <tr key={row.id}>
                  <td className="td capitalize">{row.task_type}</td>
                  <td className="td">{row.user_name}</td>
                  <td className="td max-w-[220px] truncate">{row.ad_title}</td>
                  <td className="td">{formatMoney(row.reward_usd, 'USD')}</td>
                  <td className="td">
                    <Badge
                      label={row.status === 'approved' ? 'Aprovada' : row.status === 'rejected' ? 'Rejeitada' : 'Pendente'}
                      tone={row.status === 'approved' ? 'success' : row.status === 'rejected' ? 'danger' : 'warning'}
                    />
                  </td>
                  <td className="td">
                    {row.status === 'submitted' ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => void reviewTask(row.id, 'approved')}>Aprovar</Button>
                        <Button size="sm" variant="secondary" onClick={() => void reviewTask(row.id, 'rejected')}>Rejeitar</Button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">{row.review_reason || '—'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {submissions.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Sem provas submetidas.</p>}
        </div>
      </Card>
    </Shell>
  );
}
