import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import {
  COUNTRY_OPTIONS,
  CURRENCIES,
  DEFAULT_COUNTRY,
  DEFAULT_CURRENCY,
  LEGAL_VERSION,
  MIN_PASSWORD_LENGTH,
  countryOption,
  currencyForCountry,
} from '../lib/config';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useFormExamples } from '../lib/formExamples';
import { countryName } from '../lib/countries';
import { ibanCountryCode, normalizeBankNumber, validateBankIdentifier } from '../lib/iban';
import { bankErrorMessage } from '../lib/formCopy';
import { AuthLayout } from '../components/AuthLayout';
import { FacebookAuthButton } from '../components/FacebookAuthButton';
import { Alert, Button, Field, Select, TextInput } from '../components/ui';

export function Register() {
  const { signUp, user, loading: authLoading } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [bankName, setBankName] = useState('');
  const [iban, setIban] = useState('');
  const [ibanHolder, setIbanHolder] = useState('');
  const [referralCode, setReferralCode] = useState(searchParams.get('ref')?.trim().toUpperCase() ?? '');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const selectedCountry = countryOption(country);
  const examples = useFormExamples(country);

  function onIbanChange(value: string) {
    const next = value.toUpperCase();
    setIban(next);
    const code = ibanCountryCode(next);
    const detected = code ? countryOption(code) : undefined;
    if (detected && detected.code !== selectedCountry?.code) {
      setCountry(detected.name);
      setCurrency(detected.currency);
    }
  }

  useEffect(() => {
    if (!authLoading && user) navigate(user.isStaff ? '/admin' : '/app/visao-geral', { replace: true });
  }, [authLoading, navigate, user]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const normalizedIban = normalizeBankNumber(iban);
    const bank = validateBankIdentifier(normalizedIban, country);
    if (!bank.valid) {
      setError(bankErrorMessage(lang, bank.reason, country));
      return;
    }
    if (bankName.trim().length < 2 || ibanHolder.trim().length < 3) {
      setError(t('auth.register.bankMissing'));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`${t('auth.register.passwordMin')} ${MIN_PASSWORD_LENGTH} ${t('auth.register.characters')}`);
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.register.passwordMismatch'));
      return;
    }
    if (!ageConfirmed || !termsAccepted) {
      setError(t('auth.register.termsRequired'));
      return;
    }
    setSubmitting(true);
    try {
      await signUp(fullName, email, password, country, {
        iban: normalizedIban,
        bank_name: bankName.trim(),
        iban_holder: ibanHolder.trim(),
        currency,
        referral_code: referralCode.trim().toUpperCase(),
        terms_accepted: termsAccepted,
        age_confirmed: ageConfirmed,
        terms_version: LEGAL_VERSION,
      });
      navigate('/app/visao-geral', { replace: true });
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
      if (code === 'confirm_email') {
        setPendingEmail(email.trim());
        setError('');
      } else {
        setError(err instanceof Error ? err.message : t('auth.register.createError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function resendConfirmation() {
    if (!pendingEmail) return;
    setResending(true);
    try {
      await api.resendConfirmation(pendingEmail);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.register.resendError'));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout>
      <div className="w-full max-w-md">
        <div className="mb-5 text-center sm:text-left">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/45">TikTok CashPay</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {t('auth.register.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/60">{t('auth.register.subtitle')}</p>
        </div>
        <div className="card p-5 sm:p-7">
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            <FacebookAuthButton onError={setError} disabled={!ageConfirmed || !termsAccepted} />
            {pendingEmail && (
              <Alert tone="success">
                {t('auth.register.pendingPrefix')} <strong>{pendingEmail}</strong>. {t('auth.register.pendingSuffix')}
                <button
                  type="button"
                  className="ml-2 font-semibold underline"
                  onClick={() => void resendConfirmation()}
                  disabled={resending}
                >
                  {resending ? t('auth.register.resending') : t('auth.register.resend')}
                </button>
              </Alert>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label={t('auth.register.name')} htmlFor="name">
              <TextInput
                id="name"
                required
                maxLength={80}
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder={examples.name}
              />
            </Field>
            <Field label={t('auth.register.email')} htmlFor="email">
              <TextInput
                id="email"
                type="email"
                required
                maxLength={160}
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={examples.email}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t('auth.register.country')}
                htmlFor="country"
                hint={selectedCountry ? `${selectedCountry.flag} ${selectedCountry.code} · ${examples.countryName} · ${t('auth.register.currencyWord')} ${currency}` : undefined}
              >
                <Select
                  id="country"
                  value={country}
                  onChange={(event) => {
                    setCountry(event.target.value);
                    setCurrency(currencyForCountry(event.target.value));
                  }}
                >
                  {COUNTRY_OPTIONS.map((item) => (
                    <option key={item.code} value={item.name}>
                      {item.flag} {countryName(item.code, lang)} ({item.code})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label={t('auth.register.currency')}
                htmlFor="currency"
                hint={t('auth.register.currencyHint')}
              >
                <Select id="currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field
              label={examples.bankNumberLabel}
              htmlFor="iban"
              hint={examples.bankNumberHint}
            >
              <TextInput
                id="iban"
                required
                maxLength={34}
                autoComplete="off"
                value={iban}
                onChange={(event) => onIbanChange(event.target.value)}
                placeholder={examples.bankNumber}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('auth.register.bank')} htmlFor="bank-name">
                <TextInput
                  id="bank-name"
                  required
                  maxLength={60}
                  value={bankName}
                  onChange={(event) => setBankName(event.target.value)}
                  placeholder={examples.bank}
                />
              </Field>
              <Field label={t('auth.register.holder')} htmlFor="iban-holder">
                <TextInput
                  id="iban-holder"
                  required
                  maxLength={80}
                  value={ibanHolder}
                  onChange={(event) => setIbanHolder(event.target.value)}
                  placeholder={examples.holder}
                />
              </Field>
            </div>
            <Field label={t('auth.register.password')} htmlFor="password" hint={t('auth.register.hint')}>
              <TextInput
                id="password"
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={72}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={examples.password}
              />
            </Field>
            <Field label={t('auth.register.confirmPassword')} htmlFor="confirm-password">
              <TextInput
                id="confirm-password"
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={72}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder={t('auth.register.confirmPassword')}
              />
            </Field>
            <Field label={t('auth.register.referral')} htmlFor="referral-code">
              <TextInput
                id="referral-code"
                maxLength={12}
                value={referralCode}
                onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
                placeholder={examples.referral}
              />
            </Field>
            <label className="flex items-start gap-2 text-xs leading-relaxed text-[#52525b]">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={ageConfirmed}
                onChange={(event) => setAgeConfirmed(event.target.checked)}
                required
              />
              <span>{t('auth.register.ageConfirm')}</span>
            </label>
            <label className="flex items-start gap-2 text-xs leading-relaxed text-[#52525b]">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={termsAccepted}
                onChange={(event) => setTermsAccepted(event.target.checked)}
                required
              />
              <span>
                {t('auth.register.termsPrefix')}{' '}
                <Link to="/termos" target="_blank" className="font-semibold text-[#fe2c55] underline">
                  {t('auth.register.termsLink')}
                </Link>{' '}
                {t('auth.register.privacyPrefix')}{' '}
                <Link to="/privacidade" target="_blank" className="font-semibold text-[#fe2c55] underline">
                  {t('auth.register.privacyLink')}
                </Link>
                {t('auth.register.termsVersion')} {LEGAL_VERSION}.
              </span>
            </label>
            <Button type="submit" className="site-cta w-full text-white" loading={submitting}>
              <UserPlus className="h-4 w-4" /> {t('auth.register.submit')}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-[#52525b]">
            {t('auth.register.haveAccount')}{' '}
            <Link to="/entrar" className="font-semibold text-[#fe2c55] underline">
              {t('auth.register.login')}
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
