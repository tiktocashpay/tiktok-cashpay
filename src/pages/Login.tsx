import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { isDemoMode } from '../lib/config';
import { useAuth } from '../lib/auth';
import { PublicLayout } from '../components/PublicLayout';
import { Alert, Button, Field, TextInput } from '../components/ui';

const DEMO_ACCOUNTS = [
  { email: 'admin@publyx.app', label: 'Administração' },
  { email: 'loja@publyx.app', label: 'Loja ativa — Ndala Media' },
  { email: 'kwanza@publyx.app', label: 'Segunda loja — Kwanza Ads' },
  { email: 'novo@publyx.app', label: 'Utilizador sem loja' },
];

export function Login() {
  const { signIn } = useAuth();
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
          <h1 className="text-3xl font-extrabold text-navy-900">Bem-vindo de volta.</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            Aceda à sua conta para acompanhar pedidos de loja, gerir anúncios, vendas e recebimentos.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-600">
            <li>• Acompanhe o estado da adesão da sua loja.</li>
            <li>• Submeta anúncios à revisão central.</li>
            <li>• Consulte métricas observáveis por anúncio.</li>
          </ul>
        </div>
        <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <h2 className="text-xl font-bold text-navy-900">Entrar</h2>
          <p className="mt-1 text-sm text-slate-600">Use o email e a palavra-passe da sua conta.</p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Email" htmlFor="email">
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
            <Field label="Palavra-passe" htmlFor="password">
              <TextInput
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </Field>
            <Button type="submit" className="w-full" loading={loading}>
              <LogIn className="h-4 w-4" /> Entrar
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-slate-600">
            Ainda não tem conta?{' '}
            <Link to="/registar" className="font-semibold text-navy-900 underline">
              Criar conta
            </Link>
          </p>
          {isDemoMode && (
            <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">Modo demonstração</p>
              <p className="mt-1">Palavra-passe para todas as contas: <code className="font-mono">publyx123</code></p>
              <div className="mt-2 grid gap-1">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    className="text-left hover:underline"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword('publyx123');
                    }}
                  >
                    {account.label} — {account.email}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
