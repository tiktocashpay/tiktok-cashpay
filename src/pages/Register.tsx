import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, UserPlus } from 'lucide-react';
import { COUNTRIES, currencyForCountry } from '../lib/config';
import { useAuth } from '../lib/auth';
import { PublicLayout } from '../components/PublicLayout';
import { Alert, Button, Field, Select, TextInput } from '../components/ui';

export function Register() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('Angola');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signUp(fullName, email, password, country);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a conta.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicLayout>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-2 lg:items-center">
        <div className="hidden lg:block">
          <h1 className="text-3xl font-extrabold text-navy-900">Crie a sua conta PUBLYX.</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            Depois de criar a conta pode solicitar a abertura de uma loja. A assinatura semestral custa 25 USD e só é
            ativada após confirmação do pagamento.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-600">
            {['Dados bancários apresentados por país e moeda.', 'Comprovativo enviado com referência e data.', 'Verificação pela equipa antes da ativação.'].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <h2 className="text-xl font-bold text-navy-900">Criar conta</h2>
          <p className="mt-1 text-sm text-slate-600">Leva menos de um minuto.</p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Nome completo" htmlFor="name">
              <TextInput
                id="name"
                required
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Nome e apelido"
              />
            </Field>
            <Field label="Email" htmlFor="email">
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
            <Field label="País" htmlFor="country">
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
            <Field label="Palavra-passe" htmlFor="password" hint="Mínimo de 8 caracteres.">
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
            <Button type="submit" className="w-full" loading={loading}>
              <UserPlus className="h-4 w-4" /> Criar conta
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-slate-600">
            Já tem conta?{' '}
            <Link to="/entrar" className="font-semibold text-navy-900 underline">
              Entrar
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
