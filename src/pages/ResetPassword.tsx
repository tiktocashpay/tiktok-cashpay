import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { MIN_PASSWORD_LENGTH } from '../lib/config';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field, TextInput } from '../components/ui';

export function ResetPassword() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!loading && !user) setError('Abra o link de recuperação recebido por email.');
  }, [loading, user]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`A palavra-passe deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setError('As palavras-passe não coincidem.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.updatePassword(password);
      setDone(true);
      window.setTimeout(() => navigate('/app', { replace: true }), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a palavra-passe.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
        <div className="card w-full max-w-md p-6 sm:p-8">
          <h1 className="font-display text-2xl font-normal text-[#08080c]">Definir nova palavra-passe</h1>
          <p className="mt-1 text-sm text-[#52525b]">
            Use pelo menos {MIN_PASSWORD_LENGTH} caracteres. Não reutilize palavras-passe de outros serviços.
          </p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {done && <Alert tone="success">Palavra-passe alterada. A entrar…</Alert>}
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Nova palavra-passe" htmlFor="password">
              <TextInput
                id="password"
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={72}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <Field label="Confirmar palavra-passe" htmlFor="confirm">
              <TextInput
                id="confirm"
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={72}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </Field>
            <Button type="submit" className="site-cta w-full text-white" loading={submitting} disabled={!user}>
              <LockKeyhole className="h-4 w-4" /> Guardar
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
