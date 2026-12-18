import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Download, KeyRound, LockKeyhole, MonitorSmartphone, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { LEGAL_VERSION, MIN_PASSWORD_LENGTH } from '../../lib/config';
import { getViewerRef } from '../../lib/viewer';
import { MfaSettings } from '../../components/MfaSettings';
import { DeleteAccountDialog } from '../../components/DeleteAccountDialog';
import { Shell } from '../../components/Shell';
import { Alert, Button, Card, Field, PageHeader, TextInput } from '../../components/ui';

export function SecurityPage() {
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewerBusy, setViewerBusy] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(Boolean(user?.age_confirmed_at));
  const [termsAccepted, setTermsAccepted] = useState(Boolean(user?.terms_accepted_at));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (!currentPassword) {
      setError('Introduza a palavra-passe atual.');
      return;
    }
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
      await api.changePassword(currentPassword, password);
      setCurrentPassword('');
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

  async function exportData() {
    if (!user) return;
    setExporting(true);
    setError('');
    try {
      const [kyc, wallet, activity] = await Promise.all([
        api.myKycStatus().catch(() => null),
        api.myWallet().catch(() => null),
        api.myActivity(200).catch(() => []),
      ]);
      const payload = {
        exported_at: new Date().toISOString(),
        account: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          country: user.country,
          currency: user.currency,
          phone: user.phone,
          created_at: user.created_at,
          terms_accepted_at: user.terms_accepted_at,
          age_confirmed_at: user.age_confirmed_at,
          kyc_status: user.kyc_status,
        },
        kyc,
        wallet,
        activity,
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tiktok-cashpay-dados.json';
      link.click();
      URL.revokeObjectURL(url);
      push('Exportação preparada.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível exportar os dados.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Conta"
        title="Segurança e privacidade"
        description="Palavra-passe, autenticação multifator, consentimento legal, dados e dispositivo de audiência."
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
              <Field label="Palavra-passe atual" htmlFor="current-password">
                <TextInput id="current-password" type="password" required maxLength={72} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
              </Field>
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
            <p>O KYC é obrigatório para receber recompensas e para levantamentos. O estado atual é apresentado na página de verificação.</p>
            <Link to="/app/verificacao" className="font-semibold text-[#fe2c55] underline">
              Abrir verificação de identidade
            </Link>
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <ShieldAlert className="h-4 w-4 text-[#fe2c55]" /> Privacidade e dados
            </div>
            <p className="text-sm leading-6 text-[#52525b]">
              Consulte a política de privacidade, exporte os dados do perfil ou elimine a conta. A eliminação remove o
              acesso e o perfil associado.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" loading={exporting} onClick={() => void exportData()}>
                <Download className="h-4 w-4" /> Exportar dados
              </Button>
              <Link to="/privacidade">
                <Button type="button" variant="secondary" size="sm">Política de privacidade</Button>
              </Link>
              <Button type="button" variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-4 w-4" /> Eliminar conta
              </Button>
            </div>
          </Card>
        </div>
      </div>
      <DeleteAccountDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </Shell>
  );
}
