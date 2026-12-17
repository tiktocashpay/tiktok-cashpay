import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { MfaEnrollment, MfaStatus } from '../types';
import { Alert, Button, Field, Spinner, TextInput } from './ui';

export function MfaSettings({ compact = false, onStatusChange }: { compact?: boolean; onStatusChange?: (status: MfaStatus) => void }) {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const next = await api.mfaStatus();
      setStatus(next);
      onStatusChange?.(next);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler o estado MFA.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const verified = status?.factors.filter((factor) => factor.status === 'verified') ?? [];

  async function startEnrollment() {
    setBusy(true);
    setError('');
    try {
      setEnrollment(await api.enrollMfa());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar o MFA.');
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent, factorId: string) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.verifyMfa(factorId, code);
      setNotice('Sessão verificada com MFA.');
      setEnrollment(null);
      setCode('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(factorId: string) {
    if (!window.confirm('Remover este autenticador? O acesso administrativo exige MFA.')) return;
    setBusy(true);
    try {
      await api.unenrollMfa(factorId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover o autenticador.');
    } finally {
      setBusy(false);
    }
  }

  async function copySecret() {
    if (!enrollment) return;
    await navigator.clipboard.writeText(enrollment.secret);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  if (loading) return <Spinner label="A ler autenticação multifator…" />;

  return (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      {status?.currentLevel === 'aal2' ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Sessão protegida com MFA</p>
            <p className="mt-1 text-emerald-700">
              {verified.length > 0
                ? `${verified.length} autenticador${verified.length === 1 ? '' : 'es'} verificado${verified.length === 1 ? '' : 's'}.`
                : 'Nenhum autenticador adicional registado nesta sessão.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Smartphone className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">MFA obrigatório para equipa administrativa</p>
            <p className="mt-1">Use uma aplicação TOTP (Google Authenticator, 1Password, Authy).</p>
          </div>
        </div>
      )}

      {status?.currentLevel !== 'aal2' && verified.length > 0 && (
        <form className="space-y-3" onSubmit={(event) => void verify(event, verified[0].id)}>
          <Field label="Código de 6 dígitos" htmlFor="mfa-code">
            <TextInput
              id="mfa-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              autoComplete="one-time-code"
              placeholder="000000"
            />
          </Field>
          <Button type="submit" className="w-full" loading={busy}>
            Validar sessão
          </Button>
        </form>
      )}

      {!enrollment && verified.length === 0 && status?.currentLevel !== 'aal2' && (
        <Button type="button" className="w-full" loading={busy} onClick={() => void startEnrollment()}>
          <Smartphone className="h-4 w-4" /> Configurar autenticador
        </Button>
      )}

      {enrollment && (
        <div className="space-y-4 rounded-2xl border border-[#e4e4e7] p-4">
          <p className="text-sm font-semibold text-[#08080c]">1. Leia o código QR</p>
          <img src={enrollment.qr_code} alt="Código QR para autenticador" className="mx-auto h-48 w-48" />
          <div className="rounded-xl bg-[#fafafa] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#71717a]">Ou introduza a chave</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all text-xs text-[#3f3f46]">{enrollment.secret}</code>
              <button type="button" className="text-[#52525b]" onClick={() => void copySecret()} aria-label="Copiar chave">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <form className="space-y-3" onSubmit={(event) => void verify(event, enrollment.id)}>
            <Field label="2. Introduza o código gerado" htmlFor="mfa-enroll-code">
              <TextInput
                id="mfa-enroll-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                autoComplete="one-time-code"
                placeholder="000000"
              />
            </Field>
            <Button type="submit" className="w-full" loading={busy}>
              Ativar MFA
            </Button>
          </form>
        </div>
      )}

      {verified.length > 0 && (
        <div className="space-y-2">
          {verified.map((factor) => (
            <div key={factor.id} className="flex items-center justify-between rounded-xl border border-[#e4e4e7] px-3 py-2 text-sm">
              <span className="text-[#3f3f46]">{factor.friendly_name || 'Autenticador TOTP'}</span>
              <button
                type="button"
                className="text-[#71717a] hover:text-rose-600"
                onClick={() => void remove(factor.id)}
                aria-label="Remover autenticador"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
