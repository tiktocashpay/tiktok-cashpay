import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { useFormExamples } from '../lib/formExamples';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, TextInput } from '../components/ui';

export function ForgotPassword() {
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
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o email.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
        <div className="card w-full max-w-md p-6 sm:p-8">
          <h1 className="font-display text-2xl font-normal text-[#08080c]">Recuperar palavra-passe</h1>
          <p className="mt-1 text-sm text-[#52525b]">
            Enviamos um link seguro para o email da conta. O link expira em 60 minutos.
          </p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {sent && <Alert tone="success">Se o email existir, receberá um link de recuperação.</Alert>}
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
              <KeyRound className="h-4 w-4" /> Enviar link
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-[#52525b]">
            <Link to="/entrar" className="font-semibold text-[#fe2c55] underline">
              Voltar ao login
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
