import { useEffect, useState, type FormEvent } from 'react';
import { FileCheck2, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { LEGAL_VERSION } from '../../lib/config';
import type { KycStatus, KycStatusValue } from '../../types';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, PageHeader, Select, Spinner, TextInput } from '../../components/ui';

const STATUS_LABEL: Record<KycStatusValue, string> = {
  unverified: 'Não verificado',
  pending: 'Em análise',
  verified: 'Verificado',
  rejected: 'Rejeitado',
};

const STATUS_TONE: Record<KycStatusValue, 'neutral' | 'warning' | 'success' | 'danger'> = {
  unverified: 'neutral',
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
};

const DOCUMENTS = [
  { value: 'passport', label: 'Passaporte' },
  { value: 'national_id', label: 'Documento de identidade nacional' },
  { value: 'drivers_license', label: 'Carta de condução' },
  { value: 'residence_permit', label: 'Autorização de residência' },
] as const;

export function KycPage() {
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const [status, setStatus] = useState<KycStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [dob, setDob] = useState('');
  const [country, setCountry] = useState(user?.country ?? 'Reino Unido');
  const [docType, setDocType] = useState<(typeof DOCUMENTS)[number]['value']>('passport');
  const [docNumber, setDocNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [ageConfirmed, setAgeConfirmed] = useState(Boolean(user?.age_confirmed_at));
  const [termsAccepted, setTermsAccepted] = useState(Boolean(user?.terms_accepted_at));

  async function load() {
    setLoading(true);
    try {
      setStatus(await api.myKycStatus());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o KYC.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function acceptTerms(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.acceptLegalTerms(LEGAL_VERSION, ageConfirmed);
      await refresh();
      await load();
      push('Termos e idade confirmados.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registar o consentimento.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setError('Anexe uma fotografia ou PDF do documento.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('O documento não pode exceder 8 MB.');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      setError('Use PDF, JPG ou PNG.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const path = await api.uploadKycDocument(file);
      await api.submitKyc({
        full_name: fullName,
        date_of_birth: dob,
        country,
        document_type: docType,
        document_number: docNumber,
        document_path: path,
      });
      await load();
      push('Documentos enviados para revisão.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o KYC.');
    } finally {
      setBusy(false);
    }
  }

  const needsTerms = status && (!status.terms_accepted_at || !status.age_confirmed_at);
  const canSubmit = status?.can_submit ?? false;

  return (
    <Shell>
      <PageHeader
        eyebrow="Conta"
        title="Verificação de identidade"
        description="O KYC é obrigatório antes do primeiro levantamento. Os documentos ficam em armazenamento privado e são vistos apenas pela equipa financeira."
        actions={status && <Badge label={STATUS_LABEL[status.status]} tone={STATUS_TONE[status.status]} />}
      />

      {loading ? (
        <Spinner label="A carregar verificação…" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="space-y-5 p-5">
            {error && <Alert tone="danger">{error}</Alert>}
            {status?.status === 'verified' && (
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Identidade verificada</p>
                  <p className="mt-1 text-sm">
                    Já pode pedir levantamentos, sujeitos a saldo disponível e aos limites da plataforma.
                  </p>
                </div>
              </div>
            )}

            {status?.status === 'pending' && (
              <Alert tone="warning">
                Documentos recebidos. A equipa financeira revê manualmente o pedido. Não é necessário reenviar.
              </Alert>
            )}

            {status?.status === 'rejected' && (
              <Alert tone="danger">
                Pedido rejeitado{status.review_reason ? `: ${status.review_reason}` : '.'} Pode corrigir e reenviar.
              </Alert>
            )}

            {needsTerms && (
              <form className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4" onSubmit={acceptTerms}>
                <p className="text-sm font-semibold text-amber-900">Antes de enviar o KYC</p>
                <label className="flex items-start gap-2 text-xs text-amber-900">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} />
                  <span>Confirmo que tenho 18 anos ou mais.</span>
                </label>
                <label className="flex items-start gap-2 text-xs text-amber-900">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />
                  <span>Aceito os Termos e a Política de Privacidade, versão {LEGAL_VERSION}.</span>
                </label>
                <Button type="submit" size="sm" loading={busy} disabled={!ageConfirmed || !termsAccepted}>
                  Registar consentimento
                </Button>
              </form>
            )}

            {canSubmit && !needsTerms && (
              <form className="space-y-4" onSubmit={submit}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Nome completo (como no documento)" htmlFor="kyc-name">
                    <TextInput id="kyc-name" required minLength={3} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} />
                  </Field>
                  <Field label="Data de nascimento" htmlFor="kyc-dob">
                    <TextInput id="kyc-dob" type="date" required value={dob} onChange={(event) => setDob(event.target.value)} />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="País de residência" htmlFor="kyc-country">
                    <TextInput id="kyc-country" required minLength={2} maxLength={80} value={country} onChange={(event) => setCountry(event.target.value)} />
                  </Field>
                  <Field label="Tipo de documento" htmlFor="kyc-doc-type">
                    <Select id="kyc-doc-type" value={docType} onChange={(event) => setDocType(event.target.value as typeof docType)}>
                      {DOCUMENTS.map((doc) => (
                        <option key={doc.value} value={doc.value}>{doc.label}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Field label="Número do documento" htmlFor="kyc-doc-number">
                  <TextInput id="kyc-doc-number" required minLength={4} maxLength={40} value={docNumber} onChange={(event) => setDocNumber(event.target.value)} />
                </Field>
                <Field label="Documento (PDF, JPG ou PNG, até 8 MB)" htmlFor="kyc-file">
                  <input
                    id="kyc-file"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    required
                    className="block w-full rounded-xl border border-[#e4e4e7] bg-white px-3 py-2 text-sm"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  />
                </Field>
                <Button type="submit" className="w-full" loading={busy}>
                  <Upload className="h-4 w-4" /> Enviar para revisão
                </Button>
              </form>
            )}
          </Card>

          <Card className="space-y-4 p-5 text-sm text-[#52525b]">
            <div className="flex items-center gap-2 font-semibold text-[#08080c]">
              <FileCheck2 className="h-4 w-4 text-[#fe2c55]" /> O que precisa saber
            </div>
            <p>O documento tem de estar legível, dentro da validade e corresponder ao nome da conta.</p>
            <p>Não aceitamos capturas de ecrã, documentos cortados ou titulares diferentes.</p>
            <p>O KYC não é uma aprovação de crédito nem garante rendimentos. Serve para cumprir obrigações de identidade e antifraude.</p>
            <p>Se os dados estiverem errados, pode reenviar depois de uma rejeição. O histórico fica auditado.</p>
          </Card>
        </div>
      )}
    </Shell>
  );
}
