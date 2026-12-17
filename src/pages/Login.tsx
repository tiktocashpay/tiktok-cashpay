import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, LogIn } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useFormExamples } from '../lib/formExamples';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, TextInput } from '../components/ui';

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f]/.test(value)) {
    return '/app';
  }
  return value;
}

export function Login() {
  const { signIn, user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const examples = useFormExamples();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const next = safeNext(params.get('next'));
  const target = user?.isStaff && next === '/app' ? '/admin' : next;

  useEffect(() => {
    if (!authLoading && user) navigate(target, { replace: true });
  }, [authLoading, navigate, target, user]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await signIn(email, password);
      navigate(session.isStaff && next === '/app' ? '/admin' : next, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível entrar.';
      setUnconfirmed(/confirm/i.test(message));
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function resendConfirmation() {
    if (!email.trim()) return;
    setResending(true);
    try {
      await api.resendConfirmation(email);
      setError('Email de confirmação reenviado. Verifique a caixa de entrada.');
      setUnconfirmed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reenviar o email.');
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-2 lg:items-center">
        <div className="hidden lg:block">
          <h1 className="font-display text-4xl font-normal text-[#08080c]">{t('auth.login.title')}</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#52525b]">
            {t('auth.login.subtitle')}
          </p>
          <ul className="mt-8 space-y-3 text-sm text-[#52525b]">
            {['Acompanhe o estado da assinatura da sua loja.', 'Submeta anúncios à revisão central.', 'Consulte métricas observáveis por anúncio.'].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#fe2c55]" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <h2 className="font-display text-2xl font-normal text-[#08080c]">{t('auth.login.submit')}</h2>
          <p className="mt-1 text-sm text-[#52525b]">Use o email e a palavra-passe da sua conta.</p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            {unconfirmed && (
              <Button type="button" variant="secondary" className="w-full" loading={resending} onClick={() => void resendConfirmation()}>
                Reenviar email de confirmação
              </Button>
            )}
            <Field label={t('auth.login.email')} htmlFor="email">
              <TextInput
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={examples.email}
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
                placeholder={examples.password}
              />
            </Field>
            <Button type="submit" className="site-cta w-full text-white" loading={submitting}>
              <LogIn className="h-4 w-4" /> {t('auth.login.submit')}
            </Button>
            <p className="text-center text-sm">
              <Link to="/recuperar-password" className="font-semibold text-[#fe2c55] underline">
                Esqueci-me da palavra-passe
              </Link>
            </p>
          </form>
          <p className="mt-3 text-center text-xs text-[#71717a]">
            A sessão fica guardada neste dispositivo até terminar sessão.
          </p>
          <p className="mt-4 text-center text-sm text-[#52525b]">
            {t('auth.login.noAccount')}{' '}
            <Link to="/registar" className="font-semibold text-[#fe2c55] underline">
              {t('auth.login.create')}
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
