import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Bell, Clock3, HelpCircle, LayoutDashboard, LogOut, Save, ShieldCheck } from 'lucide-react';
import type { DeclarationSeal } from '../../types';
import { api } from '../../lib/api';
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, countryOption } from '../../lib/config';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { useI18n } from '../../lib/i18n';
import { useFormExamples } from '../../lib/formExamples';
import { validateBankIdentifier } from '../../lib/iban';
import { bankErrorMessage } from '../../lib/formCopy';
import { countryName } from '../../lib/countries';
import { formatRemaining, verificationState } from '../../lib/verification';
import { hasErrors, validateProfileInput, type FieldErrors } from '../../lib/validation';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, Field, PhoneInput, Select, TextInput } from '../../components/ui';

export function ProfilePage() {
  const { user, updateProfile, signOut } = useAuth();
  const { push } = useToast();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now());
  const [seal, setSeal] = useState<DeclarationSeal | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    api.myParticipationSummary()
      .then((summary) => {
        if (active) setSeal(summary.seals.find((row) => row.status === 'active') ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const verification = verificationState(user, now);
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [country, setCountry] = useState(user?.country ?? DEFAULT_COUNTRY);
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [iban, setIban] = useState(user?.iban ?? '');
  const [bankName, setBankName] = useState(user?.bank_name ?? '');
  const [ibanHolder, setIbanHolder] = useState(user?.iban_holder ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const selectedCountry = countryOption(country);
  const examples = useFormExamples(country);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateProfileInput({ full_name: fullName, phone: phone || null });
    setErrors(found);
    setError('');
    if (hasErrors(found)) return;
    const normalizedIban = iban.replace(/\s+/g, '').toUpperCase();
    const bank = validateBankIdentifier(normalizedIban, country);
    if (!bank.valid) {
      setError(bankErrorMessage(lang, bank.reason, country));
      return;
    }
    setLoading(true);
    try {
      await updateProfile({
        full_name: fullName,
        country,
        phone: phone || null,
        iban: normalizedIban,
        bank_name: bankName,
        iban_holder: ibanHolder,
      });
      push('Perfil atualizado.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Perfil</h1>
      <p className="mt-1 text-sm text-slate-600">Dados da conta e contacto.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <form className="space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Nome completo" error={errors.full_name} htmlFor="full-name">
              <TextInput id="full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
            </Field>
            <Field label="Email" htmlFor="profile-email" hint="O email de acesso não pode ser alterado aqui.">
              <TextInput id="profile-email" value={user?.email ?? ''} disabled />
            </Field>
            <Field
              label="País"
              htmlFor="profile-country"
              hint={`${selectedCountry ? `${selectedCountry.flag} ${selectedCountry.code} · ${examples.countryName} · ` : ''}Moeda da conta: ${user?.currency ?? 'definida no registo'}. A moeda não é alterada por aqui.`}
            >
              <Select id="profile-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRY_OPTIONS.map((item) => (
                  <option key={item.code} value={item.name}>
                    {item.flag} {countryName(item.code, lang)} ({item.code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={examples.bankNumberLabel} htmlFor="profile-iban" hint={examples.bankNumberHint}>
              <TextInput
                id="profile-iban"
                value={iban}
                maxLength={34}
                onChange={(event) => setIban(event.target.value.toUpperCase())}
                placeholder={examples.bankNumber}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Banco / operador" htmlFor="profile-bank">
                <TextInput
                  id="profile-bank"
                  value={bankName}
                  maxLength={60}
                  onChange={(event) => setBankName(event.target.value)}
                  placeholder={examples.bank}
                />
              </Field>
              <Field label="Titular" htmlFor="profile-iban-holder">
                <TextInput
                  id="profile-iban-holder"
                  value={ibanHolder}
                  maxLength={80}
                  onChange={(event) => setIbanHolder(event.target.value)}
                  placeholder={examples.holder}
                />
              </Field>
            </div>
            <Field label="Telefone" error={errors.phone} htmlFor="profile-phone" hint="Opcional. Usado apenas para contacto operacional.">
              <PhoneInput
                id="profile-phone"
                value={phone}
                onValueChange={setPhone}
                placeholder={examples.phone}
              />
            </Field>
            <Button type="submit" loading={loading} className="w-full sm:w-auto">
              <Save className="h-4 w-4" /> Guardar
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Clock3 className="h-4 w-4" /> {t('verification.profileTitle')}
            </p>
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-600">{t('verification.profileAccount')}</span>
                {verification.accountVerified ? (
                  <Badge label={t('verification.profileVerified')} tone="success" />
                ) : (
                  <span className="font-mono text-xs font-semibold text-amber-800">
                    {formatRemaining(verification.accountSeconds)}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-600">{t('verification.profileAdvertiser')}</span>
                {verification.advertiserVerified ? (
                  <Badge label={t('verification.profileVerified')} tone="success" />
                ) : (
                  <span className="font-mono text-xs font-semibold text-amber-800">
                    {formatRemaining(verification.advertiserSeconds)}
                  </span>
                )}
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              {verification.accountVerified ? t('verification.readyText') : t('verification.accountText')}
            </p>
          </Card>
          {seal && (
            <Card className="p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                <BadgeCheck className="h-4 w-4 text-emerald-600" /> Selo de declaração
              </p>
              <p className="mt-2 font-mono text-sm font-semibold text-emerald-700">{seal.code}</p>
              <p className="mt-1 text-xs text-slate-500">
                Emitido em {new Date(seal.issued_at).toLocaleDateString('pt-PT')} · válido até{' '}
                {seal.valid_until ? new Date(seal.valid_until).toLocaleDateString('pt-PT') : 'sem termo'}.
              </p>
              <Link to="/app/participacao" className="mt-3 inline-block text-xs font-semibold text-[#fe2c55] underline">
                Ver participação
              </Link>
            </Card>
          )}
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Sessão</p>
            <p className="mt-1 text-xs text-slate-500">{user?.email}</p>
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => {
                void signOut().then(() => navigate('/'));
              }}
            >
              <LogOut className="h-4 w-4" /> Terminar sessão
            </Button>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <LayoutDashboard className="h-4 w-4" /> Visão geral
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Consulte o resumo da conta, a assinatura e o acesso ao painel da loja.
            </p>
            <Link to="/app/visao-geral" className="mt-3 inline-block text-xs font-semibold text-navy-800 underline">
              Abrir visão geral
            </Link>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4" /> Segurança e privacidade
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Minimizamos dados pessoais e limitamos o acesso. Comprovativos ficam em armazenamento privado, acessível
              apenas a quem tem finalidade legítima. A palavra-passe é gerida pelo serviço de autenticação e não é
              apresentada nesta interface.
            </p>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Bell className="h-4 w-4" /> Notificações
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              O sino no cabeçalho mostra apenas situações reais da sua conta: assinatura em verificação, anúncios em
              revisão, conta de recepção por verificar e filas administrativas quando tem esse acesso.
            </p>
          </Card>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <HelpCircle className="h-4 w-4" /> Ajuda
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Consulte as regras de assinatura, publicação e distribuição antes de abrir um pedido de suporte.
            </p>
            <Link to="/como-funciona" className="mt-3 inline-block text-xs font-semibold text-navy-800 underline">
              Ver como funciona
            </Link>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
