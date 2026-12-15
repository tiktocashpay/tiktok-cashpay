import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, LogIn } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { PublicLayout } from '../components/PublicLayout';
import { Alert, Button, Field, TextInput } from '../components/ui';

export function Login() {
  const { signIn } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const next = params.get('next') ?? '/app';

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await signIn(email, password);
      navigate(session.isAdmin && next === '/app' ? '/admin' : next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicLayout>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-2 lg:items-center">
        <div className="hidden lg:block">
          <h1 className="text-3xl font-extrabold text-navy-900">{t('auth.login.title')}</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            {t('auth.login.subtitle')}
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-600">
            {['Acompanhe o estado da assinatura da sua loja.', 'Submeta anúncios à revisão central.', 'Consulte métricas observáveis por anúncio.'].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <h2 className="text-xl font-bold text-navy-900">{t('auth.login.submit')}</h2>
          <p className="mt-1 text-sm text-slate-600">Use o email e a palavra-passe da sua conta.</p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label={t('auth.login.email')} htmlFor="email">
              <TextInput
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@exemplo.com"
              />
            </Field>
            <Field label={t('auth.login.password')} htmlFor="password">
              <TextInput
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="A sua palavra-passe"
              />
            </Field>
            <Button type="submit" className="w-full" loading={loading}>
              <LogIn className="h-4 w-4" /> {t('auth.login.submit')}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-slate-600">
            {t('auth.login.noAccount')}{' '}
            <Link to="/registar" className="font-semibold text-navy-900 underline">
              {t('auth.login.create')}
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
