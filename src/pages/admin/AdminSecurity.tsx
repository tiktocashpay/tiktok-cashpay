import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Landmark, LockKeyhole, ShieldCheck, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { formatMoney } from '../../lib/format';
import type { LaunchReadiness, ReserveOverviewRow, SecuritySettings } from '../../types';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, Spinner, TextInput } from '../../components/ui';

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#e4e4e7] p-3">
      {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />}
      <div>
        <p className="text-sm font-semibold text-[#08080c]">{label}</p>
        <p className="mt-0.5 text-xs text-[#71717a]">{detail}</p>
      </div>
    </div>
  );
}

export function AdminSecurity() {
  const { push } = useToast();
  const [settings, setSettings] = useState<SecuritySettings | null>(null);
  const [readiness, setReadiness] = useState<LaunchReadiness | null>(null);
  const [reserves, setReserves] = useState<ReserveOverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [minWatch, setMinWatch] = useState('5');
  const [maxHour, setMaxHour] = useState('10');
  const [maxDay, setMaxDay] = useState('30');
  const [reserveCurrency, setReserveCurrency] = useState<string | null>(null);
  const [reserveAmount, setReserveAmount] = useState('');
  const [reserveReason, setReserveReason] = useState('');
  const [reserveBusy, setReserveBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [nextSettings, nextReadiness, nextReserves] = await Promise.all([
        api.adminSecuritySettings(),
        api.platformLaunchReadiness(),
        api.adminReserveOverview(),
      ]);
      setSettings(nextSettings);
      setReadiness(nextReadiness);
      setReserves(nextReserves);
      setMinWatch(String(nextSettings.min_watch_seconds));
      setMaxHour(String(nextSettings.max_completes_per_user_hour));
      setMaxDay(String(nextSettings.max_completes_per_user_day));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a segurança.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openReserve(row: ReserveOverviewRow) {
    setReserveCurrency(row.currency);
    setReserveAmount(String(row.profit_balance));
    setReserveReason('');
    setError('');
  }

  async function transferReserve(event: FormEvent) {
    event.preventDefault();
    if (!reserveCurrency) return;
    const amount = Number(reserveAmount);
    const row = reserves.find((item) => item.currency === reserveCurrency);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Indique um valor positivo para transferir.');
      return;
    }
    if (row && amount > row.profit_balance) {
      setError('O valor não pode exceder o lucro disponível nesta moeda.');
      return;
    }
    if (reserveReason.trim().length < 3) {
      setError('Indique o motivo da transferência (mínimo 3 caracteres).');
      return;
    }
    setReserveBusy(true);
    setError('');
    try {
      await api.transferToReserve(amount, reserveReason.trim(), reserveCurrency);
      push('Lucro transferido para a reserva.', 'success');
      setReserveCurrency(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível transferir para a reserva.');
    } finally {
      setReserveBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.adminUpdateSecuritySettings(Number(minWatch), Number(maxHour), Number(maxDay));
      await load();
      push('Limites anti-fraude atualizados.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Sistema"
        title="Segurança e prontidão"
        description="Checklist de lançamento, reservas por moeda e limites anti-fraude de visualizações."
      />
      {error && <Alert tone="danger">{error}</Alert>}
      {loading ? (
        <Spinner label="A carregar segurança…" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-4 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <ShieldCheck className="h-4 w-4 text-[#fe2c55]" /> Checklist de lançamento
            </div>
            {readiness && (
              <div className="space-y-2">
                <Check ok={!readiness.email_confirmation_required} label="Confirmação de email" detail={readiness.email_confirmation_required ? 'Ativa. Nenhuma conta entra sem confirmar o email.' : 'Desativada por configuração; o registo cria a sessão imediatamente.'} />
                <Check ok={readiness.active_bank_accounts > 0} label="Conta bancária da plataforma" detail={`${readiness.active_bank_accounts} conta(s) ativa(s). Necessária para adesão de lojas.`} />
                <Check ok={readiness.reserve_funded_currencies > 0} label="Reserva de pagamento" detail={`${readiness.reserve_funded_currencies} moeda(s) com reserva > 0. Sem reserva não há levantamentos.`} />
                <Check ok={readiness.company_legal_complete} label="Dados legais da empresa" detail={readiness.company_legal_complete ? 'Nome legal, NIF, email, telefone e endereço preenchidos.' : 'Preencha em Empresa. Sem isto os termos não identificam o operador.'} />
                <Check ok={readiness.pending_kyc === 0} label="Fila KYC" detail={`${readiness.pending_kyc} pedido(s) pendente(s).`} />
                <Check ok={readiness.admins_without_mfa === 0} label="MFA da equipa" detail={readiness.admins_without_mfa === 0 ? 'Todos os administradores têm um autenticador verificado.' : `${readiness.admins_without_mfa} administrador(es) sem MFA. Configure em Segurança antes de abrir as áreas de equipa.`} />
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/admin/empresa"><Button type="button" variant="secondary" size="sm">Empresa</Button></Link>
              <Link to="/admin/bancos"><Button type="button" variant="secondary" size="sm"><Landmark className="h-4 w-4" /> Bancos</Button></Link>
              <Link to="/admin/carteira"><Button type="button" variant="secondary" size="sm"><Wallet className="h-4 w-4" /> Carteira/reserva</Button></Link>
              <Link to="/admin/kyc"><Button type="button" variant="secondary" size="sm">KYC</Button></Link>
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <Landmark className="h-4 w-4 text-[#fe2c55]" /> Reservas e lucro disponível
            </div>
            <p className="text-sm text-[#52525b]">
              Transfira lucro realizado para a reserva antes de aprovar levantamentos. A reserva é por moeda.
            </p>
            {reserves.length === 0 ? (
              <Alert tone="warning">Ainda não existem contas de reserva ativas.</Alert>
            ) : (
              <div className="space-y-2">
                {reserves.map((row) => (
                  <div key={row.currency} className="flex items-center justify-between rounded-xl border border-[#e4e4e7] px-3 py-2 text-sm">
                    <span className="font-semibold text-[#08080c]">{row.currency}</span>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <span className={row.reserve_balance > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                        Reserva {formatMoney(row.reserve_balance, row.currency)} · Lucro {formatMoney(row.profit_balance, row.currency)}
                      </span>
                      <Button type="button" variant="secondary" size="sm" disabled={row.profit_balance <= 0} onClick={() => openReserve(row)}>
                        Transferir lucro
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-4 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <LockKeyhole className="h-4 w-4 text-[#fe2c55]" /> Limites anti-fraude
            </div>
            <form className="space-y-3" onSubmit={save}>
              <Field label="Tempo mínimo de visualização (segundos)" htmlFor="min-watch">
                <TextInput id="min-watch" type="number" min={1} max={600} required value={minWatch} onChange={(event) => setMinWatch(event.target.value)} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Conclusões por hora" htmlFor="max-hour">
                  <TextInput id="max-hour" type="number" min={1} max={1000} required value={maxHour} onChange={(event) => setMaxHour(event.target.value)} />
                </Field>
                <Field label="Conclusões por dia" htmlFor="max-day">
                  <TextInput id="max-day" type="number" min={1} max={10000} required value={maxDay} onChange={(event) => setMaxDay(event.target.value)} />
                </Field>
              </div>
              <Button type="submit" loading={busy}>Guardar limites</Button>
            </form>
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <ShieldCheck className="h-4 w-4 text-[#fe2c55]" /> Estado de autenticação
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-[#52525b]">
              <Badge label={settings?.aal === 'aal2' ? 'MFA validado' : 'MFA pendente'} tone={settings?.aal === 'aal2' ? 'success' : 'warning'} />
              <span>{settings?.mfa_factors ?? 0} autenticador(es) verificado(s).</span>
            </div>
            <p className="text-sm text-[#52525b]">
              A confirmação de email está {settings?.email_confirmation_required ? 'ativa' : 'inativa'}. Versão legal publicada: {settings?.terms_version}.
            </p>
            <p className="text-sm text-[#52525b]">
              Recompensa automática: {settings?.auto_reward_enabled ? 'ativa' : 'desativada'}. Só utilizadores com KYC aprovado recebem
              recompensas.
            </p>
            <Link to="/app/seguranca" className="text-sm font-semibold text-[#fe2c55] underline">
              Gerir o meu MFA
            </Link>
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(reserveCurrency)}
        onClose={() => setReserveCurrency(null)}
        title={`Transferir lucro para a reserva (${reserveCurrency ?? ''})`}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setReserveCurrency(null)}>Cancelar</Button>
            <Button type="submit" form="reserve-transfer" loading={reserveBusy}>Transferir</Button>
          </>
        }
      >
        <form id="reserve-transfer" className="space-y-3" onSubmit={transferReserve}>
          {error && <Alert tone="danger">{error}</Alert>}
          <p className="text-sm text-[#52525b]">
            A transferência move lucro realizado para a reserva da moeda. Fica registada na auditoria e não apaga transações.
          </p>
          <Field label="Valor" htmlFor="reserve-amount">
            <TextInput id="reserve-amount" type="number" min="0.01" step="0.01" required value={reserveAmount} onChange={(event) => setReserveAmount(event.target.value)} />
          </Field>
          <Field label="Motivo / nota de auditoria" htmlFor="reserve-reason">
            <TextInput id="reserve-reason" required minLength={3} maxLength={160} value={reserveReason} onChange={(event) => setReserveReason(event.target.value)} placeholder="Ex.: reforço da reserva para levantamentos." />
          </Field>
        </form>
      </Modal>
    </Shell>
  );
}
