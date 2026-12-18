import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useFormExamples } from '../lib/formExamples';
import { AuthLayout } from '../components/AuthLayout';
import { FacebookAuthButton } from '../components/FacebookAuthButton';
import { Alert, Button, Field, TextInput } from '../components/ui';

const DEFAULT_AUTHENTICATED_PATH = '/app/visao-geral';

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f]/.test(value)) {
    return DEFAULT_AUTHENTICATED_PATH;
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
  const target = user?.isStaff && (next === '/app' || next === DEFAULT_AUTHENTICATED_PATH) ? '/admin' : next;

  useEffect(() => {
    if (!authLoading && user) navigate(target, { replace: true });
  }, [authLoading, navigate, target, user]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await signIn(email, password);
      navigate(
        session.isStaff && (next === '/app' || next === DEFAULT_AUTHENTICATED_PATH) ? '/admin' : next,
        { replace: true },
      );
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
      <div className="w-full max-w-md">
        <div className="mb-5 text-center sm:text-left">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/45">TikTok CashPay</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {t('auth.login.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/60">{t('auth.login.subtitle')}</p>
        </div>

        <div className="card p-5 sm:p-7">
          <form className="space-y-4" onSubmit={onSubmit}>
            <FacebookAuthButton onError={setError} />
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
                inputMode="email"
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
          <p className="mt-4 text-center text-xs leading-relaxed text-[#71717a]">
            Sessão segura guardada neste dispositivo. Ao terminar sessão, os dados locais de acesso são removidos.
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
