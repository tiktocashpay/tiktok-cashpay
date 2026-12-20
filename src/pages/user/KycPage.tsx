import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FileCheck2, ImagePlus, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import { publicAsset } from '../../lib/assets';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { LEGAL_VERSION } from '../../lib/config';
import { compressImageFile, compressProfilePhoto, MAX_KYC_FILE_BYTES } from '../../lib/imageCompression';
import type { CompanyPartner, KycStatus, KycStatusValue } from '../../types';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, Notice, PageHeader, Select, Spinner, TextInput } from '../../components/ui';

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

function normalizeTikTok(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? `https://www.tiktok.com/${trimmed}` : trimmed;
}

function validTikTok(value: string): boolean {
  return /^https:\/\/(www\.)?tiktok\.com\/@[A-Za-z0-9._-]+\/?$/.test(normalizeTikTok(value));
}

export function KycPage() {
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const [status, setStatus] = useState<KycStatus | null>(null);
  const [partners, setPartners] = useState<CompanyPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [dob, setDob] = useState('');
  const [country, setCountry] = useState(user?.country ?? 'Reino Unido');
  const [docType, setDocType] = useState<(typeof DOCUMENTS)[number]['value']>('passport');
  const [docNumber, setDocNumber] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [ageConfirmed, setAgeConfirmed] = useState(Boolean(user?.age_confirmed_at));
  const [termsAccepted, setTermsAccepted] = useState(Boolean(user?.terms_accepted_at));

  const airtm = useMemo(
    () => partners.find((partner) => /airtm/i.test(`${partner.name} ${partner.partnership_type}`)),
    [partners],
  );
  const otherPartners = useMemo(
    () => partners.filter((partner) => partner.id !== airtm?.id && partner.is_active).slice(0, 6),
    [airtm?.id, partners],
  );

  async function load() {
    setLoading(true);
    try {
      const [nextStatus, nextPartners] = await Promise.all([
        api.myKycStatus(),
        api.companyPartners().catch(() => []),
      ]);
      setStatus(nextStatus);
      setPartners(nextPartners);
      setTiktok(nextStatus.tiktok_url ?? '');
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
    if (!profilePhoto) {
      setError('Anexe uma fotografia de perfil.');
      return;
    }
    if (!validTikTok(tiktok)) {
      setError('Indique um link válido do TikTok, por exemplo https://www.tiktok.com/@o_seu_perfil.');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Use PDF, JPG, PNG ou WebP.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(profilePhoto.type)) {
      setError('A fotografia de perfil tem de ser JPG, PNG ou WebP.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const documentFile = file.type.startsWith('image/')
        ? await compressImageFile(file, { maxBytes: MAX_KYC_FILE_BYTES })
        : file;
      if (documentFile.size > MAX_KYC_FILE_BYTES) {
        throw new Error('O documento não pode exceder 5 MB.');
      }
      const photoFile = await compressProfilePhoto(profilePhoto);
      const [path, photoPath] = await Promise.all([
        api.uploadKycDocument(documentFile),
        api.uploadKycProfilePhoto(photoFile),
      ]);
      await api.submitKyc({
        full_name: fullName,
        date_of_birth: dob,
        country,
        document_type: docType,
        document_number: docNumber,
        document_path: path,
        tiktok_url: normalizeTikTok(tiktok),
        profile_photo_path: photoPath,
      });
      await refresh();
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
        description="O KYC é gratuito e obrigatório para receber recompensas e antes do primeiro levantamento. Os documentos ficam em armazenamento privado e são vistos apenas pela equipa financeira."
        actions={status && <Badge label={STATUS_LABEL[status.status]} tone={STATUS_TONE[status.status]} />}
      />

      {loading ? (
        <Spinner label="A carregar verificação…" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="space-y-5 p-5">
            {error && <Alert tone="danger">{error}</Alert>}
            {status?.status === 'verified' && (
              <Alert tone="success" title="Identidade verificada">
                <p>
                  Já pode receber recompensas e pedir levantamentos, sujeitos a saldo disponível e aos limites da
                  plataforma.
                </p>
              </Alert>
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
              <Notice tone="warning" title="Antes de enviar o KYC">
                <form className="space-y-3" onSubmit={acceptTerms}>
                  <label className="flex items-start gap-2 text-xs text-white/80">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#fe2c55]" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} />
                    <span>Confirmo que tenho 18 anos ou mais.</span>
                  </label>
                  <label className="flex items-start gap-2 text-xs text-white/80">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#fe2c55]" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />
                    <span>Aceito os Termos e a Política de Privacidade, versão {LEGAL_VERSION}.</span>
                  </label>
                  <Button type="submit" size="sm" loading={busy} disabled={!ageConfirmed || !termsAccepted}>
                    Registar consentimento
                  </Button>
                </form>
              </Notice>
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
                <Field
                  label="Link da conta TikTok"
                  htmlFor="kyc-tiktok"
                  hint="Use o link público do perfil, por exemplo https://www.tiktok.com/@o_seu_perfil."
                >
                  <TextInput
                    id="kyc-tiktok"
                    required
                    value={tiktok}
                    onChange={(event) => setTiktok(event.target.value)}
                    placeholder="https://www.tiktok.com/@o_seu_perfil"
                  />
                </Field>
                <Field label="Fotografia de perfil (JPG, PNG ou WebP)" htmlFor="kyc-photo">
                  <input
                    id="kyc-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    className="block w-full rounded-xl border border-[#e4e4e7] bg-white px-3 py-2 text-sm"
                    onChange={(event) => setProfilePhoto(event.target.files?.[0] ?? null)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">A imagem é comprimida antes do envio para reduzir armazenamento e exposição. Limite máximo: 5 MB.</p>
                </Field>
                <Field label="Documento (PDF, JPG, PNG ou WebP, até 5 MB)" htmlFor="kyc-file">
                  <input
                    id="kyc-file"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    required
                    className="block w-full rounded-xl border border-[#e4e4e7] bg-white px-3 py-2 text-sm"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">As imagens são comprimidas antes do envio.</p>
                </Field>
                <Button type="submit" className="w-full" loading={busy}>
                  <Upload className="h-4 w-4" /> Enviar para revisão
                </Button>
              </form>
            )}
          </Card>

          <div className="space-y-4">
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold text-[#08080c]">
                  <ShieldCheck className="h-4 w-4 text-[#fe2c55]" /> Verificação gratuita
                </div>
                <span className="rounded-full bg-[#25f4ee]/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#0f766e]">
                  Sem custo
                </span>
              </div>
              <p className="text-sm leading-6 text-[#52525b]">
                Não existe taxa de verificação. O KYC é obrigatório para receber recompensas e antes do primeiro
                levantamento.
              </p>
              <p className="text-[11px] leading-5 text-[#71717a]">
                A equipa financeira revê os documentos sem qualquer cobrança.
              </p>
            </Card>

            <Card className="space-y-4 p-5 text-sm text-[#52525b]">
              <div className="flex items-center gap-2 font-semibold text-[#08080c]">
                <FileCheck2 className="h-4 w-4 text-[#fe2c55]" /> O que precisa saber
              </div>
              <p>O documento tem de estar legível, dentro da validade e corresponder ao nome da conta.</p>
              <p>O perfil TikTok tem de ser público e corresponder ao participante verificado.</p>
              <p>Não aceitamos capturas de ecrã, documentos cortados ou titulares diferentes.</p>
              <p>O KYC não é uma aprovação de crédito nem garante rendimentos.</p>
            </Card>

            <Card className="space-y-3 p-5">
              <div className="flex items-center gap-2 font-semibold text-[#08080c]">
                <ImagePlus className="h-4 w-4 text-[#fe2c55]" /> Pagamentos e AIRTM
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-[#25f4ee]/30 bg-[#25f4ee]/10 p-3">
                {airtm?.logo_url ? (
                  <span className="flex h-11 w-20 items-center justify-center rounded-lg bg-white p-1.5">
                    <img src={publicAsset(airtm.logo_url)} alt={airtm.name} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                  </span>
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#25f4ee] font-display text-sm font-bold text-[#08080c]">A</span>
                )}
                <div>
                  <p className="text-sm font-semibold text-[#08080c]">{airtm?.name ?? 'AIRTM'}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-[#52525b]">
                    {airtm?.partnership_type ?? 'Pagamentos internacionais'}
                  </p>
                </div>
              </div>
              <p>
                Aceitamos pagamentos e transações através da AIRTM e de instituições parceiras. A conta de recebimento
                é confirmada antes do primeiro pagamento.
              </p>
              {otherPartners.length > 0 && (
                <p className="text-[11px] leading-5 text-[#71717a]">
                  Instituições parceiras: {otherPartners.map((partner) => partner.name).join(' · ')}.
                </p>
              )}
            </Card>
          </div>
        </div>
      )}
    </Shell>
  );
}
