import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Check,
  Copy,
  ExternalLink,
  Eye,
  HelpCircle,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Music2,
  Pencil,
  Save,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActivityEvent,
  AffiliateSummary,
  DeclarationSeal,
  KycStatus,
  KycStatusValue,
  Store,
  UserWallet,
} from '../../types';
import { api } from '../../lib/api';
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, countryOption } from '../../lib/config';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { useI18n } from '../../lib/i18n';
import { useFormExamples } from '../../lib/formExamples';
import { ibanCountryCode, normalizeBankNumber, validateBankIdentifier } from '../../lib/iban';
import { bankErrorMessage } from '../../lib/formCopy';
import { countryName } from '../../lib/countries';
import { hasErrors, validateProfileInput, type FieldErrors } from '../../lib/validation';
import { formatDate, formatMoney, relativeTime, STORE_STATUS } from '../../lib/format';
import { Shell } from '../../components/Shell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PhoneInput,
  SectionTitle,
  Select,
  Skeleton,
  TextInput,
} from '../../components/ui';

const KYC_LABEL: Record<KycStatusValue, string> = {
  unverified: 'Não verificada',
  pending: 'Em análise',
  verified: 'Verificada',
  rejected: 'Rejeitada',
};

const KYC_TONE: Record<KycStatusValue, string> = {
  unverified: 'border-white/15 bg-white/10 text-white/80',
  pending: 'border-amber-300/30 bg-amber-300/10 text-amber-100',
  verified: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100',
  rejected: 'border-rose-300/30 bg-rose-300/10 text-rose-100',
};

const EVENT_LABEL: Record<ActivityEvent['event'], string> = {
  start: 'Início',
  complete: 'Concluído',
  abandon: 'Abandonado',
  complaint: 'Reclamação',
};

const EVENT_TONE: Record<ActivityEvent['event'], 'info' | 'success' | 'neutral' | 'warning'> = {
  start: 'info',
  complete: 'success',
  abandon: 'neutral',
  complaint: 'warning',
};

function tiktokHandle(url: string) {
  const match = url.match(/tiktok\.com\/@([^/?#]+)/i);
  return match ? `@${match[1]}` : url.replace(/^https?:\/\//, '');
}

function maskBank(value: string | null | undefined) {
  if (!value) return 'Não indicado';
  if (value.length <= 8) return value;
  return `${value.slice(0, 4)} •••• ${value.slice(-4)}`;
}

function Stat({
  label,
  value,
  hint,
  icon,
  to,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="rounded-2xl border border-line bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-navy-300"
    >
      <div className="flex items-center justify-between gap-2 text-slate-500">
        <p className="text-[11px] font-semibold uppercase tracking-wide">{label}</p>
        {icon}
      </div>
      <p className="mt-2 truncate text-xl font-extrabold text-navy-900">{value}</p>
      <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>
    </Link>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 truncate text-sm font-medium text-navy-900">{value}</dd>
    </div>
  );
}

export function ProfilePage() {
  const { user, updateProfile, signOut } = useAuth();
  const { push } = useToast();
  const { lang } = useI18n();
  const navigate = useNavigate();

  const [kyc, setKyc] = useState<KycStatus | null>(null);
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [affiliate, setAffiliate] = useState<AffiliateSummary | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [seal, setSeal] = useState<DeclarationSeal | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [country, setCountry] = useState(user?.country ?? DEFAULT_COUNTRY);
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [iban, setIban] = useState(user?.iban ?? '');
  const [bankName, setBankName] = useState(user?.bank_name ?? '');
  const [ibanHolder, setIbanHolder] = useState(user?.iban_holder ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedCountry = countryOption(country);
  const examples = useFormExamples(country);

  useEffect(() => {
    let active = true;
    async function load() {
      const [nextKyc, nextWallet, nextEvents, nextAffiliate, nextStores, participation] = await Promise.all([
        api.myKycStatus().catch(() => null),
        api.myWallet().catch(() => null),
        api.myActivity(100).catch(() => []),
        api.myAffiliate().catch(() => null),
        api.myStores().catch(() => []),
        api.myParticipationSummary().catch(() => null),
      ]);
      if (!active) return;
      setKyc(nextKyc);
      setWallet(nextWallet);
      setEvents(nextEvents);
      setAffiliate(nextAffiliate);
      setStores(nextStores);
      setSeal(participation?.seals.find((row) => row.status === 'active') ?? null);
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const path = kyc?.profile_photo_path;
    if (!path) {
      setPhotoUrl(null);
      return () => {
        active = false;
      };
    }
    api
      .kycProfilePhotoUrl(path)
      .then((url) => {
        if (active) setPhotoUrl(url);
      })
      .catch(() => {
        if (active) setPhotoUrl(null);
      });
    return () => {
      active = false;
    };
  }, [kyc?.profile_photo_path]);

  function startEditing() {
    setFullName(user?.full_name ?? '');
    setCountry(user?.country ?? DEFAULT_COUNTRY);
    setPhone(user?.phone ?? '');
    setIban(user?.iban ?? '');
    setBankName(user?.bank_name ?? '');
    setIbanHolder(user?.iban_holder ?? '');
    setErrors({});
    setError('');
    setEditing(true);
  }

  function cancelEditing() {
    setErrors({});
    setError('');
    setEditing(false);
  }

  function onIbanChange(value: string) {
    const next = value.toUpperCase();
    setIban(next);
    const code = ibanCountryCode(next);
    const detected = code ? countryOption(code) : undefined;
    if (detected && detected.code !== selectedCountry?.code) setCountry(detected.name);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateProfileInput({ full_name: fullName, phone: phone || null });
    setErrors(found);
    setError('');
    if (hasErrors(found)) return;
    const normalizedIban = normalizeBankNumber(iban);
    if (normalizedIban) {
      const bank = validateBankIdentifier(normalizedIban, country);
      if (!bank.valid) {
        setErrors((current) => ({ ...current, iban: bankErrorMessage(lang, bank.reason, country) }));
        return;
      }
    }
    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName,
        country,
        phone: phone || null,
        iban: normalizedIban || null,
        bank_name: bankName.trim() || null,
        iban_holder: ibanHolder.trim() || null,
      });
      push('Perfil atualizado.', 'success');
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function copyInvite() {
    if (!affiliate?.invite_url) return;
    try {
      await navigator.clipboard.writeText(affiliate.invite_url);
      push('Link de convite copiado.', 'success');
    } catch {
      push('Não foi possível copiar. Selecione o link manualmente.', 'error');
    }
  }

  if (!user) return null;

  const displayName = user.full_name.trim() || user.email.split('@')[0] || 'Participante';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  const accountCountry = countryOption(user.country);
  const kycStatus: KycStatusValue = kyc?.status ?? user.kyc_status ?? 'unverified';
  const store = stores[0] ?? null;
  const recentEvents = events.slice(0, 5);
  const recentEarnings = wallet?.earnings.slice(0, 4) ?? [];
  const completed = events.filter((event) => event.event === 'complete').length;
  const referrals = affiliate?.referral_count ?? 0;
  const walletCurrency = wallet?.currency ?? user.currency ?? 'USD';
  const available = wallet ? formatMoney(wallet.balance.available, wallet.currency) : '—';
  const totalEarned = wallet ? formatMoney(wallet.balance.approved, wallet.currency) : '—';
  const commission = affiliate ? formatMoney(affiliate.commission_total, walletCurrency) : '—';
  const achievements = [
    { label: 'Identidade verificada', done: kycStatus === 'verified' },
    { label: 'Primeiro ganho', done: (wallet?.earnings.length ?? 0) > 0 },
    { label: 'Selo de declaração', done: Boolean(seal) },
    { label: 'Loja ativa', done: store?.status === 'active' },
    { label: 'Primeiro convite', done: referrals > 0 },
  ];

  return (
    <Shell>
      <Card className="overflow-hidden border-0 bg-[#050507] text-white">
        <div className="relative h-28 bg-gradient-to-r from-[#fe2c55]/35 via-[#25f4ee]/15 to-transparent">
          <div className="site-grid absolute inset-0 opacity-40" />
        </div>
        <div className="relative px-5 pb-5 sm:px-6">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#050507] bg-[#fe2c55] text-xl font-extrabold text-white shadow-lg">
                {photoUrl ? <img src={photoUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : initials}
              </div>
              <div className="min-w-0 pb-1">
                <h1 className="truncate text-2xl font-bold text-white">{displayName}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  {kyc?.tiktok_url ? (
                    <a
                      href={kyc.tiktok_url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#25f4ee] hover:underline"
                    >
                      <Music2 className="h-3.5 w-3.5" /> {tiktokHandle(kyc.tiktok_url)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="truncate">{user.email}</span>
                  )}
                  {accountCountry && (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <MapPin className="h-3.5 w-3.5" /> {accountCountry.flag} {accountCountry.name}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={startEditing}
              className="border-white/15 bg-white/10 text-white hover:bg-white/15"
            >
              <Pencil className="h-4 w-4" /> Editar dados
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${KYC_TONE[kycStatus]}`}>
              <ShieldCheck className="h-3.5 w-3.5" /> KYC {KYC_LABEL[kycStatus]}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80">
              <Users className="h-3.5 w-3.5" /> {referrals} convite{referrals === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80">
              <Wallet className="h-3.5 w-3.5" /> {user.currency}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80">
              Membro desde {formatDate(user.created_at)}
            </span>
          </div>
        </div>
      </Card>

      <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Saldo disponível"
          value={available}
          hint="Pode levantar agora"
          icon={<Wallet className="h-4 w-4" />}
          to="/app/carteira"
        />
        <Stat
          label="Total ganho"
          value={totalEarned}
          hint="Creditado na carteira"
          icon={<BadgeCheck className="h-4 w-4" />}
          to="/app/carteira"
        />
        <Stat
          label="Anúncios concluídos"
          value={String(completed)}
          hint="Últimos 100 eventos"
          icon={<Eye className="h-4 w-4" />}
          to="/app/atividade"
        />
        <Stat
          label="Convites"
          value={`${referrals}${affiliate ? ` / ${affiliate.max_referrals}` : ''}`}
          hint={commission === '—' ? 'Programa de afiliados' : `${commission} em comissões`}
          icon={<Users className="h-4 w-4" />}
          to="/app/afiliados"
        />
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[5fr_3fr]">
        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle
              title="Atividade recente"
              description="O que já viste e concluíste na plataforma."
              action={
                <Link to="/app/atividade" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
                  Ver tudo <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 rounded-xl" />
                ))}
              </div>
            ) : recentEvents.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-6 w-6" />}
                title="Ainda sem atividade"
                description="Assiste a um anúncio aprovado para começares o teu histórico."
                action={
                  <Link to="/ver">
                    <Button size="sm" variant="secondary">
                      Ver anúncios
                    </Button>
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentEvents.map((event) => (
                  <li key={event.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link to={`/anuncio/${event.ad_id}`} className="truncate text-sm font-semibold text-navy-900 hover:underline">
                        {event.ad_title}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {event.store_name} · {relativeTime(event.created_at)}
                      </p>
                    </div>
                    <Badge label={EVENT_LABEL[event.event]} tone={EVENT_TONE[event.event]} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle
              title="Ganhos recentes"
              description="Entradas aprovadas na tua carteira."
              action={
                <Link to="/app/carteira" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
                  Abrir carteira <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 2 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 rounded-xl" />
                ))}
              </div>
            ) : recentEarnings.length === 0 ? (
              <EmptyState
                icon={<Wallet className="h-6 w-6" />}
                title="Sem ganhos registados"
                description="Quando receberes uma comissão ou recompensa, ela aparece aqui."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentEarnings.map((earning) => (
                  <li key={earning.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">{earning.description}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{formatDate(earning.created_at)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-700">{formatMoney(earning.amount, earning.currency)}</p>
                      <Badge
                        label={earning.status === 'approved' ? 'Aprovado' : earning.status === 'pending' ? 'Pendente' : 'Cancelado'}
                        tone={earning.status === 'approved' ? 'success' : earning.status === 'pending' ? 'warning' : 'danger'}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {editing ? (
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-navy-900">Editar dados</h2>
                  <p className="mt-1 text-sm text-slate-600">Atualiza o contacto e a conta de recebimento.</p>
                </div>
                <button
                  type="button"
                  onClick={cancelEditing}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-navy-900"
                  aria-label="Cancelar edição"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form className="space-y-4" onSubmit={onSubmit}>
                {error && <Alert tone="danger">{error}</Alert>}
                <Field label="Nome completo" error={errors.full_name} htmlFor="full-name">
                  <TextInput id="full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
                </Field>
                <Field label="Email" htmlFor="profile-email" hint="O email de acesso não pode ser alterado aqui.">
                  <TextInput id="profile-email" value={user.email} disabled />
                </Field>
                <Field
                  label="País"
                  htmlFor="profile-country"
                  hint={`${selectedCountry ? `${selectedCountry.flag} ${selectedCountry.code} · ${examples.countryName} · ` : ''}Moeda da conta: ${user.currency}. A moeda não é alterada por aqui.`}
                >
                  <Select id="profile-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                    {COUNTRY_OPTIONS.map((item) => (
                      <option key={item.code} value={item.name}>
                        {item.flag} {countryName(item.code, lang)} ({item.code})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label={examples.bankNumberLabel}
                  htmlFor="profile-iban"
                  hint={`${examples.bankNumberHint} Opcional: pode guardar o perfil agora e preencher mais tarde.`}
                  error={errors.iban}
                >
                  <TextInput
                    id="profile-iban"
                    value={iban}
                    maxLength={34}
                    onChange={(event) => onIbanChange(event.target.value)}
                    placeholder={examples.bankNumber}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Banco / operador (opcional)" htmlFor="profile-bank">
                    <TextInput
                      id="profile-bank"
                      value={bankName}
                      maxLength={60}
                      onChange={(event) => setBankName(event.target.value)}
                      placeholder={examples.bank}
                    />
                  </Field>
                  <Field label="Titular (opcional)" htmlFor="profile-iban-holder">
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
                  <PhoneInput id="profile-phone" value={phone} onValueChange={setPhone} placeholder={examples.phone} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" loading={saving}>
                    <Save className="h-4 w-4" /> Guardar
                  </Button>
                  <Button type="button" variant="secondary" onClick={cancelEditing}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </Card>
          ) : (
            <Card className="p-5">
              <SectionTitle
                title="Dados da conta"
                description="Contacto e conta usada nos recebimentos."
                action={
                  <Button size="sm" variant="secondary" onClick={startEditing}>
                    <Pencil className="h-4 w-4" /> Editar
                  </Button>
                }
              />
              <dl className="grid gap-4 sm:grid-cols-2">
                <SummaryRow label="Nome" value={user.full_name || '—'} />
                <SummaryRow label="Email" value={user.email} />
                <SummaryRow label="País" value={accountCountry ? `${accountCountry.flag} ${countryName(accountCountry.code, lang)}` : user.country} />
                <SummaryRow label="Telefone" value={user.phone || 'Não indicado'} />
                <SummaryRow label="Banco / operador" value={user.bank_name || 'Não indicado'} />
                <SummaryRow label="Titular" value={user.iban_holder || 'Não indicado'} />
                <SummaryRow label="Conta" value={maskBank(user.iban)} />
                <SummaryRow label="Membro desde" value={formatDate(user.created_at)} />
              </dl>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                <StoreIcon className="h-4 w-4" /> A minha loja
              </h2>
              {store && <Badge label={STORE_STATUS[store.status].label} tone={STORE_STATUS[store.status].tone} />}
            </div>
            {store ? (
              <>
                <p className="mt-3 truncate text-base font-bold text-navy-900">{store.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {store.active_ads}/{store.ad_limit} anúncios ativos · {store.country}
                </p>
                <Link to="/app/loja" className="mt-4 block">
                  <Button size="sm" className="w-full">
                    Abrir painel <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Ainda não tens loja. Cria uma para adicionar anúncios de empresas e receber vendas.
                </p>
                <Link to="/app/criar-loja" className="mt-4 block">
                  <Button size="sm" className="w-full">
                    Criar loja <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4" /> Verificação
            </h2>
            <p className="mt-3 text-sm font-semibold text-navy-900">KYC {KYC_LABEL[kycStatus]}</p>
            {kyc?.tiktok_url ? (
              <a
                href={kyc.tiktok_url}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#fe2c55] hover:underline"
              >
                <Music2 className="h-3.5 w-3.5" /> {tiktokHandle(kyc.tiktok_url)}
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Adiciona o teu TikTok para completar o perfil de participante.
              </p>
            )}
            {seal && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <BadgeCheck className="h-3.5 w-3.5" /> Selo {seal.code}
              </p>
            )}
            <Link to="/app/verificacao" className="mt-4 block">
              <Button size="sm" variant="secondary" className="w-full">
                {kycStatus === 'verified' ? 'Ver estado' : 'Continuar verificação'}
              </Button>
            </Link>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Users className="h-4 w-4" /> Convite
            </h2>
            {affiliate ? (
              <>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {referrals} de {affiliate.max_referrals} convites usados · {commission} em comissões.
                </p>
                <div className="mt-3 flex gap-2">
                  <TextInput readOnly value={affiliate.invite_url} aria-label="Link de convite" />
                  <Button type="button" variant="secondary" onClick={() => void copyInvite()} aria-label="Copiar link de convite">
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <Link to="/app/afiliados" className="mt-3 inline-block text-xs font-semibold text-navy-800 underline">
                  Gerir afiliados
                </Link>
              </>
            ) : (
              <>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Ativa o programa de afiliados para convidares pessoas e acompanhares as comissões.
                </p>
                <Link to="/app/afiliados" className="mt-3 inline-block text-xs font-semibold text-[#fe2c55] underline">
                  Abrir afiliados
                </Link>
              </>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Sparkles className="h-4 w-4" /> Conquistas
            </h2>
            <ul className="mt-3 space-y-2">
              {achievements.map((achievement) => (
                <li key={achievement.label} className="flex items-center gap-2 text-xs">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      achievement.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {achievement.done ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  </span>
                  <span className={achievement.done ? 'font-medium text-navy-900' : 'text-slate-500'}>{achievement.label}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <LayoutDashboard className="h-4 w-4" /> Mais
            </h2>
            <div className="mt-3 space-y-2">
              <Link to="/app/seguranca" className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-navy-300">
                <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Segurança</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link to="/como-funciona" className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-navy-300">
                <span className="flex items-center gap-2"><HelpCircle className="h-4 w-4" /> Como funciona</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            </div>
            <Button variant="secondary" className="mt-4 w-full" onClick={() => void signOut().then(() => navigate('/'))}>
              <LogOut className="h-4 w-4" /> Terminar sessão
            </Button>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
