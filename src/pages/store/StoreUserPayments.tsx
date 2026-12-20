import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, BadgeCheck, Copy, Search, Smartphone, Users } from 'lucide-react';
import type { StorePayoutBeneficiary } from '../../types';
import { api } from '../../lib/api';
import { DEFAULT_CURRENCY } from '../../lib/config';
import { formatDate, formatMoney } from '../../lib/format';
import { formatPhone } from '../../lib/masks';
import { PROOF_ACCEPT, validateProofFile } from '../../lib/validation';
import { useMyStore } from '../../lib/useMyStore';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { AppOnlyGate } from '../../components/AppOnlyGate';
import { isAppRuntime } from '../../lib/runtime';
import { EmptyState, Spinner } from '../../components/ui';
import { PaymentFlowShell, PaymentMethodCard, PaymentNextButton, PaymentPanel, PaymentReceipt, PaymentSecurityNote, VerificationList } from '../../components/PaymentFlow';

const STEPS = [
  { key: 'select', label: 'Selecionar', description: 'Quem recebe' },
  { key: 'confirm', label: 'Confirmar', description: 'Dados e país' },
  { key: 'pay', label: 'Pagar', description: 'Mobile + referência' },
  { key: 'receipt', label: 'Recibo', description: 'Comprovativo' },
];
const STATUS_LABEL: Record<StorePayoutBeneficiary['status'], string> = { pending: 'Pendente', approved: 'Aprovado', paid: 'Pago', cancelled: 'Cancelado' };

export function StoreUserPayments() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const [rows, setRows] = useState<StorePayoutBeneficiary[] | null>(null);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<StorePayoutBeneficiary | null>(null);
  const [query, setQuery] = useState('');
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<{ row: StorePayoutBeneficiary; reference: string; paidAt: string } | null>(null);

  async function reload() { if (store) setRows(await api.storePayoutBeneficiaries(store.id)); }
  useEffect(() => {
    if (!store) return;
    let active = true;
    api.storePayoutBeneficiaries(store.id).then((data) => active && setRows(data)).catch(() => active && setRows([]));
    return () => { active = false; };
  }, [store]);

  const pending = useMemo(() => (rows ?? []).filter((row) => row.status === 'pending' || row.status === 'approved'), [rows]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return pending;
    return pending.filter((row) => [row.name, row.email, row.phone, row.description].filter(Boolean).some((value) => String(value).toLowerCase().includes(term)));
  }, [pending, query]);
  const totalCurrency = pending[0]?.currency ?? DEFAULT_CURRENCY;
  const total = pending.filter((row) => row.currency === totalCurrency).reduce((sum, row) => sum + row.amount, 0);

  function begin(row: StorePayoutBeneficiary) { setSelected(row); setStep(1); setReference(''); setProof(null); setConfirmed(false); }
  function reset() { setSelected(null); setStep(0); setReference(''); setProof(null); setConfirmed(false); setReceipt(null); }

  async function markPaid() {
    if (!store || !selected) return;
    if (reference.trim().length < 3) return push('Indique o ID/referência da transação mobile.', 'error');
    if (!proof) return push('Anexe o comprovativo do pagamento.', 'error');
    const proofError = validateProofFile(proof);
    if (proofError) return push(proofError, 'error');
    if (!confirmed) return push('Confirme que o pagamento foi feito no telemóvel.', 'error');
    setSaving(true);
    try {
      const paidAt = new Date().toISOString();
      await api.storeMarkUserPaymentPaid(store.id, selected.obligation_id, reference.trim(), proof);
      setReceipt({ row: selected, reference: reference.trim(), paidAt });
      setStep(3);
      await reload();
      push('Pagamento registado no histórico.', 'success');
    } catch (err) { push(err instanceof Error ? err.message : 'Não foi possível registar o pagamento.', 'error');
    } finally { setSaving(false); }
  }

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); push('Copiado.', 'success'); }
    catch { push('Não foi possível copiar. Selecione o texto.', 'error'); }
  }

  if (loading || rows === null) return <Shell><Spinner /></Shell>;
  if (!store) return <Shell><EmptyState title="Sem loja ativa" description="Precisa de uma loja ativa para pagar utilizadores." /></Shell>;
  if (!isAppRuntime) {
    return (
      <Shell>
        <AppOnlyGate
          title="Pagamentos apenas na app"
          text="Pode consultar a lista no site. Para pagar utilizadores e anexar o comprovativo, use a app TikTok CashPay instalada."
        />
      </Shell>
    );
  }
  if (pending.length === 0 && !receipt) return (<Shell><PaymentFlowShell eyebrow="Pagamento da loja" title="Pagar utilizadores" description="Pagamentos por mobile, apenas a utilizadores do mesmo país da loja." steps={STEPS} current={0}><EmptyState title="Nada a pagar" description="Quando os seus anúncios gerarem visualizações pagas, os utilizadores aparecem aqui com o contacto mobile e o valor." /></PaymentFlowShell></Shell>);

  const selectedCountry = selected?.country ?? null;
  const sameCountry = !selectedCountry || selectedCountry === store.country;
  const kycOk = !selected?.kyc_status || selected.kyc_status === 'verified';
  const mobile = selected?.phone ?? '';
  const canConfirm = Boolean(selected) && sameCountry && kycOk;

  return (
    <Shell>
      <PaymentFlowShell eyebrow="Pagamento da loja" title="Pagar utilizadores" description="Fluxo em etapas: escolha o utilizador, confirme o país, pague por mobile e guarde o comprovativo." steps={STEPS} current={step} aside={
        <div className="space-y-3">
          <PaymentPanel><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Total pendente</p><p className="mt-1 text-3xl font-extrabold tracking-tight text-white">{formatMoney(total, totalCurrency)}</p><p className="mt-1 text-xs text-white/45">{pending.length} utilizador(es) · {store.country}</p></PaymentPanel>
          <PaymentPanel><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Regra desta fase</p><p className="mt-1.5 text-xs leading-5 text-white/60">O lojista paga diretamente, por mobile, a utilizadores do <strong className="text-white">mesmo país</strong>. A TikTok CashPay registra o histórico e o admin valida o relatório.</p></PaymentPanel>
          <PaymentPanel><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Privacidade e retenção</p><p className="mt-1.5 text-xs leading-5 text-white/60">Os comprovativos circulam exclusivamente dentro da plataforma. Por prevenção de fraude, são comprimidos antes do carregamento, validados manualmente pelo lojista e eliminados após <strong className="text-white">3 dias</strong>; permanece apenas o histórico da operação.</p></PaymentPanel>
          <PaymentSecurityNote />
        </div>
      }>
        {step === 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3"><Search className="h-4 w-4 text-white/35" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar utilizador, email ou número" className="min-h-11 w-full bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none" /></div>
            {filtered.length === 0 ? <PaymentPanel><p className="text-sm text-white/60">Nenhum utilizador encontrado com esse filtro.</p></PaymentPanel> : (
              <div className="space-y-2.5">{filtered.map((row) => (
                <PaymentPanel key={row.obligation_id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{row.name ?? row.email ?? 'Utilizador'}</p><p className="mt-0.5 text-[11px] text-white/45">{row.description}</p><div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-white/55"><span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5"><Smartphone className="h-3 w-3 text-[#25f4ee]" />{row.phone ? formatPhone(row.phone) : 'Contacto no perfil'}</span><span className="rounded-full bg-white/10 px-2 py-0.5">{row.country ?? store.country}</span>{row.due_date && <span className="rounded-full bg-white/10 px-2 py-0.5">Prazo {formatDate(row.due_date)}</span>}</div></div>
                    <div className="text-right"><p className="text-lg font-extrabold text-white">{formatMoney(row.amount, row.currency)}</p><p className="text-[10px] uppercase tracking-wide text-white/35">{STATUS_LABEL[row.status]}</p></div>
                  </div>
                  <div className="mt-3 flex justify-end"><PaymentNextButton onClick={() => begin(row)}>Escolher</PaymentNextButton></div>
                </PaymentPanel>
              ))}</div>
            )}
          </div>
        )}
        {step === 1 && selected && (
          <div className="space-y-4">
            <PaymentPanel><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Vai pagar a</p><p className="mt-1 text-lg font-bold text-white">{selected.name ?? selected.email ?? 'Utilizador'}</p><p className="mt-0.5 text-xs text-white/45">{selected.description}</p></div><div className="text-right"><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Valor</p><p className="mt-1 text-3xl font-extrabold text-white">{formatMoney(selected.amount, selected.currency)}</p></div></div></PaymentPanel>
            <PaymentPanel><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Verificações antes de pagar</p><div className="mt-3"><VerificationList items={[
              { label: 'País do utilizador', detail: `${selectedCountry ?? store.country} · loja em ${store.country}`, status: sameCountry ? 'done' : 'warning' },
              { label: 'KYC do utilizador', detail: kycOk ? 'Identidade verificada ou sem bloqueio.' : 'KYC pendente. Confirme com o utilizador antes de pagar.', status: kycOk ? 'done' : 'warning' },
              { label: 'Contacto mobile', detail: mobile ? formatPhone(mobile) : 'Número não disponível no perfil; confirme antes de enviar.', status: mobile ? 'done' : 'warning' },
              { label: 'Valor e moeda', detail: `${formatMoney(selected.amount, selected.currency)} · sem conversão nesta fase`, status: 'done' },
            ]} /></div></PaymentPanel>
            {!canConfirm && <div className="rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3.5 text-xs leading-5 text-amber-100"><p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> Pagamento bloqueado</p><p className="mt-1 text-amber-100/70">Só é possível pagar a utilizadores do mesmo país e com KYC válido. Corrija os dados no perfil ou contacte o suporte.</p></div>}
            <div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={() => setStep(0)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white/70 hover:bg-white/5"><ArrowLeft className="h-4 w-4" /> Voltar</button><PaymentNextButton onClick={() => setStep(2)} disabled={!canConfirm}>Continuar para pagamento</PaymentNextButton></div>
          </div>
        )}
        {step === 2 && selected && (
          <div className="space-y-4">
            <PaymentPanel><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Passo 2 de 3</p><p className="mt-1 text-lg font-bold text-white">Pague pelo telemóvel</p><p className="mt-1 max-w-md text-xs leading-5 text-white/50">Abra a aplicação do operador mobile, envie o valor para o número abaixo e copie o ID da transação.</p></div><div className="text-right"><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Enviar</p><p className="mt-1 text-3xl font-extrabold text-white">{formatMoney(selected.amount, selected.currency)}</p></div></div></PaymentPanel>
            <PaymentMethodCard title="Mobile money" subtitle={selected.name ?? selected.email ?? 'Utilizador'} meta={mobile ? formatPhone(mobile) : 'Número no perfil do utilizador'} selected onSelect={() => undefined} />
            <div className="grid gap-2 sm:grid-cols-2"><button type="button" onClick={() => void copy(String(selected.amount))} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-left text-xs font-semibold text-white/75 hover:bg-white/5">Copiar valor <Copy className="h-4 w-4 text-white/35" /></button><button type="button" onClick={() => void copy(mobile)} disabled={!mobile} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-left text-xs font-semibold text-white/75 hover:bg-white/5 disabled:opacity-40">Copiar número <Copy className="h-4 w-4 text-white/35" /></button></div>
            <PaymentPanel><label className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45" htmlFor="mobile-reference">ID/referência da transação mobile</label><input id="mobile-reference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Ex.: MP-2026-001234" className="mt-1.5 min-h-11 w-full rounded-xl border border-white/15 bg-black/20 px-3 text-sm text-white placeholder:text-white/25 focus:border-[#25f4ee]/60 focus:outline-none" /><label className="mt-3 flex items-start gap-2 text-xs leading-5 text-white/60"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#25f4ee]" />Confirmo que enviei {formatMoney(selected.amount, selected.currency)} para {selected.name ?? 'este utilizador'} e que o ID acima é o da transação.</label></PaymentPanel>
            <PaymentPanel><label className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45" htmlFor="mobile-proof">Comprovativo do pagamento</label><input id="mobile-proof" type="file" accept={PROOF_ACCEPT} onChange={(event) => setProof(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full text-xs text-white/60 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" /><p className="mt-1.5 text-[11px] leading-5 text-white/40">PDF, JPG ou PNG até 5 MB. O ficheiro fica privado e é eliminado após 3 dias.</p></PaymentPanel>
            <div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={() => setStep(1)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white/70 hover:bg-white/5"><ArrowLeft className="h-4 w-4" /> Voltar</button><PaymentNextButton onClick={() => void markPaid()} disabled={!reference.trim() || !proof || !confirmed} loading={saving}>Registar pagamento</PaymentNextButton></div>
          </div>
        )}
        {step === 3 && receipt && (
          <div className="space-y-4">
            <PaymentReceipt amount={receipt.row.amount} currency={receipt.row.currency} reference={receipt.reference} paidAt={receipt.paidAt} recipient={receipt.row.name ?? receipt.row.email ?? 'Utilizador'} method="Mobile money" status="Pagamento registado" />
            <PaymentPanel><p className="flex items-center gap-2 text-sm font-semibold text-white/85"><BadgeCheck className="h-4 w-4 text-emerald-400" /> O que acontece agora</p><p className="mt-1.5 text-xs leading-5 text-white/50">O pagamento entra no histórico da loja e a validação é manual. O comprovativo é comprimido, fica disponível por 3 dias para verificação e é depois eliminado; o registo histórico mantém-se. O admin valida o relatório de 5 dias.</p></PaymentPanel>
            <div className="flex flex-wrap gap-2"><PaymentNextButton onClick={reset}>Pagar outro utilizador</PaymentNextButton><button type="button" onClick={() => setStep(0)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white/70 hover:bg-white/5"><Users className="h-4 w-4" /> Ver lista</button></div>
          </div>
        )}
      </PaymentFlowShell>
    </Shell>
  );
}
