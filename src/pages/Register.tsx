import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, UserPlus } from 'lucide-react';
import { COUNTRIES, currencyForCountry } from '../lib/config';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, Select, TextInput } from '../components/ui';

export function Register() {
  const { signUp, user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('Angola');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user) navigate(user.isStaff ? '/admin' : '/app', { replace: true });
  }, [authLoading, navigate, user]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signUp(fullName, email, password, country);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a conta.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-2 lg:items-center">
        <div className="hidden lg:block">
          <h1 className="text-3xl font-extrabold text-navy-900">{t('auth.register.title')}</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            {t('auth.register.subtitle')}
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-600">
            {['Dados bancários apresentados por país e moeda.', 'Comprovativo enviado com referência e data.', 'Verificação automática em 10 minutos. Sem aprovação manual.'].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <h2 className="text-xl font-bold text-navy-900">{t('auth.register.submit')}</h2>
          <p className="mt-1 text-sm text-slate-600">10 minutos de verificação interna. Sem autorização manual.</p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label={t('auth.register.name')} htmlFor="name">
              <TextInput
                id="name"
                required
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Nome e apelido"
              />
            </Field>
            <Field label={t('auth.register.email')} htmlFor="email">
              <TextInput
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@exemplo.com"
              />
            </Field>
            <Field label={t('auth.register.country')} htmlFor="country">
              <Select id="country" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-slate-500">
                Moeda da conta: <strong>{currencyForCountry(country)}</strong>. Definida pela localidade no registo.
              </p>
            </Field>
            <Field label={t('auth.register.password')} htmlFor="password" hint={t('auth.register.hint')}>
              <TextInput
                id="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="A sua palavra-passe"
              />
            </Field>
            <Button type="submit" className="w-full" loading={submitting}>
              <UserPlus className="h-4 w-4" /> {t('auth.register.submit')}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-slate-600">
            {t('auth.register.haveAccount')}{' '}
            <Link to="/entrar" className="font-semibold text-navy-900 underline">
              {t('auth.register.login')}
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
