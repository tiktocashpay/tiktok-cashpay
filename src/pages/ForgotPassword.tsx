import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useFormExamples } from '../lib/formExamples';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, TextInput } from '../components/ui';

export function ForgotPassword() {
  const { t } = useI18n();
  const examples = useFormExamples();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.resetPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.forgot.error'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="w-full max-w-md">
        <div className="card p-5 sm:p-7">
          <h1 className="font-display text-2xl font-normal text-[#08080c]">{t('auth.forgot.title')}</h1>
          <p className="mt-1 text-sm text-[#52525b]">
            {t('auth.forgot.subtitle')}
          </p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {sent && <Alert tone="success">{t('auth.forgot.sent')}</Alert>}
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Email" htmlFor="email">
              <TextInput
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={examples.email}
              />
            </Field>
            <Button type="submit" className="site-cta w-full text-white" loading={submitting}>
              <KeyRound className="h-4 w-4" /> {t('auth.forgot.submit')}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-[#52525b]">
            <Link to="/entrar" className="font-semibold text-[#fe2c55] underline">
              {t('auth.forgot.back')}
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
