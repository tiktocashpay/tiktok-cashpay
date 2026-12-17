import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, LockKeyhole, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { LEGAL_VERSION, MIN_PASSWORD_LENGTH } from '../../lib/config';
import { getViewerRef } from '../../lib/viewer';
import { MfaSettings } from '../../components/MfaSettings';
import { Shell } from '../../components/Shell';
import { Alert, Button, Card, Field, PageHeader, TextInput } from '../../components/ui';

export function SecurityPage() {
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewerBusy, setViewerBusy] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(Boolean(user?.age_confirmed_at));
  const [termsAccepted, setTermsAccepted] = useState(Boolean(user?.terms_accepted_at));

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`A palavra-passe deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setError('As palavras-passe não coincidem.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.updatePassword(password);
      setPassword('');
      setConfirm('');
      push('Palavra-passe atualizada.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a palavra-passe.');
    } finally {
      setBusy(false);
    }
  }

  async function acceptTerms(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.acceptLegalTerms(LEGAL_VERSION, ageConfirmed);
      await refresh();
      push('Termos e idade confirmados.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar o consentimento.');
    } finally {
      setBusy(false);
    }
  }

  async function repairViewer() {
    setViewerBusy(true);
    setError('');
    try {
      const result = await api.repairViewerRef(getViewerRef());
      await refresh();
      push(result.changed ? 'Dispositivo associado à conta.' : 'Este dispositivo já estava associado.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível recuperar o dispositivo.');
    } finally {
      setViewerBusy(false);
    }
  }

  const legalMissing = !user?.terms_accepted_at || !user?.age_confirmed_at;

  return (
    <Shell>
      <PageHeader
        eyebrow="Conta"
        title="Segurança"
        description="Palavra-passe, autenticação multifator, consentimento legal e dispositivo de audiência."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-2 font-semibold text-[#08080c]">
            <ShieldCheck className="h-4 w-4 text-[#fe2c55]" /> Autenticação multifator
          </div>
          <MfaSettings />
        </Card>

        <div className="space-y-5">
          <Card className="space-y-4 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <LockKeyhole className="h-4 w-4 text-[#fe2c55]" /> Alterar palavra-passe
            </div>
            {error && <Alert tone="danger">{error}</Alert>}
            <form className="space-y-3" onSubmit={changePassword}>
              <Field label="Nova palavra-passe" htmlFor="new-password">
                <TextInput id="new-password" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={72} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </Field>
              <Field label="Confirmar" htmlFor="confirm-password">
                <TextInput id="confirm-password" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={72} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
              </Field>
              <Button type="submit" loading={busy}>
                <KeyRound className="h-4 w-4" /> Guardar
              </Button>
            </form>
          </Card>

          {legalMissing && (
            <Card className="space-y-3 p-5">
              <p className="font-semibold text-[#08080c]">Consentimento legal em falta</p>
              <p className="text-sm text-[#52525b]">
                Sem termos e confirmação de idade, o KYC e os levantamentos ficam bloqueados.
              </p>
              <form className="space-y-3" onSubmit={acceptTerms}>
                <label className="flex items-start gap-2 text-xs text-[#52525b]">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} />
                  <span>Confirmo que tenho 18 anos ou mais.</span>
                </label>
                <label className="flex items-start gap-2 text-xs text-[#52525b]">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />
                  <span>Aceito os Termos e a Privacidade, versão {LEGAL_VERSION}.</span>
                </label>
                <Button type="submit" size="sm" loading={busy} disabled={!ageConfirmed || !termsAccepted}>
                  Registar consentimento
                </Button>
              </form>
            </Card>
          )}

          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <MonitorSmartphone className="h-4 w-4 text-[#fe2c55]" /> Dispositivo de audiência
            </div>
            <p className="text-sm text-[#52525b]">
              Se mudou de telefone ou limpou os dados do navegador, associe este dispositivo à conta. A recuperação
              só pode ser feita uma vez a cada 30 dias e não apaga ganhos anteriores.
            </p>
            <Button type="button" variant="secondary" loading={viewerBusy} onClick={() => void repairViewer()}>
              Associar este dispositivo
            </Button>
          </Card>

          <Card className="space-y-2 p-5 text-sm text-[#52525b]">
            <p className="font-semibold text-[#08080c]">Verificação de identidade</p>
            <p>O KYC é obrigatório para levantamentos. O estado atual é apresentado na página de verificação.</p>
            <Link to="/app/verificacao" className="font-semibold text-[#fe2c55] underline">
              Abrir verificação de identidade
            </Link>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
