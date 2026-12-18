import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Landmark, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import type { LaunchReadiness } from '../types';
import { api } from '../lib/api';
import { Alert, Badge, Button, Card, Spinner } from './ui';

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#e4e4e7] p-3">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
      ) : (
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#fe2c55]" />
      )}
      <div>
        <p className="text-sm font-semibold text-[#08080c]">{label}</p>
        <p className="mt-0.5 text-xs text-[#71717a]">{detail}</p>
      </div>
    </div>
  );
}

export function LaunchChecklist({ className = '' }: { className?: string }) {
  const [readiness, setReadiness] = useState<LaunchReadiness | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await api.platformLaunchReadiness();
      setReadiness(next);
      setUpdatedAt(new Date());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar o checklist.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('focus', refreshWhenVisible);
    return () => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('focus', refreshWhenVisible);
    };
  }, [load]);

  const checks = readiness
    ? [
        {
          ok: !readiness.email_confirmation_required,
          label: 'Confirmação de email',
          detail: readiness.email_confirmation_required
            ? 'Ativa. Nenhuma conta entra sem confirmar o email.'
            : 'Desativada por configuração; o registo cria a sessão imediatamente.',
        },
        {
          ok: readiness.active_bank_accounts > 0,
          label: 'Conta bancária da plataforma',
          detail: `${readiness.active_bank_accounts} conta(s) ativa(s). Necessária para adesão de lojas.`,
        },
        {
          ok: readiness.reserve_funded_currencies > 0,
          label: 'Reserva de pagamento',
          detail: `${readiness.reserve_funded_currencies} moeda(s) com reserva > 0. Sem reserva não há levantamentos.`,
        },
        {
          ok: readiness.company_legal_complete,
          label: 'Dados legais da empresa',
          detail: readiness.company_legal_complete
            ? 'Nome legal, NIF, email, telefone e endereço preenchidos.'
            : 'Preencha em Empresa. Sem isto os termos não identificam o operador.',
        },
        {
          ok: readiness.pending_kyc === 0,
          label: 'Fila KYC',
          detail: `${readiness.pending_kyc} pedido(s) pendente(s).`,
        },
        {
          ok: readiness.admins_without_mfa === 0,
          label: 'MFA da equipa',
          detail:
            readiness.admins_without_mfa === 0
              ? 'Todos os administradores têm um autenticador verificado.'
              : `${readiness.admins_without_mfa} administrador(es) sem MFA. Configure em Segurança antes de abrir as áreas de equipa.`,
        },
      ]
    : [];

  const ready = checks.length > 0 && checks.every((check) => check.ok);

  return (
    <Card className={`space-y-4 p-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2 font-semibold text-[#08080c]">
          <ShieldCheck className="h-4 w-4 text-[#fe2c55]" /> Checklist de lançamento
        </div>
        <div className="flex items-center gap-2">
          {readiness && <Badge label={ready ? 'Pronto' : 'Pendências'} tone={ready ? 'success' : 'warning'} />}
          <Button type="button" size="sm" variant="secondary" loading={loading} onClick={() => void load()}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Atualizar
          </Button>
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && !readiness ? (
        <Spinner label="A atualizar checklist…" />
      ) : (
        <div className="space-y-2">
          {checks.map((check) => (
            <Check key={check.label} {...check} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-[#e4e4e7] pt-3">
        <Link to="/admin/empresa"><Button type="button" variant="secondary" size="sm">Empresa</Button></Link>
        <Link to="/admin/bancos"><Button type="button" variant="secondary" size="sm"><Landmark className="h-4 w-4" /> Bancos</Button></Link>
        <Link to="/admin/carteira"><Button type="button" variant="secondary" size="sm"><Wallet className="h-4 w-4" /> Carteira/reserva</Button></Link>
        <Link to="/admin/kyc"><Button type="button" variant="secondary" size="sm">KYC</Button></Link>
        {updatedAt && (
          <span className="ml-auto text-xs text-[#71717a]">
            Atualizado às {updatedAt.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>
    </Card>
  );
}
