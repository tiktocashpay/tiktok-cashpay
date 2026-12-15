import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Save } from 'lucide-react';
import { COUNTRIES } from '../../lib/config';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Button, Card, Field, Select, TextInput } from '../../components/ui';

export function ProfilePage() {
  const { user, updateProfile, signOut } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [country, setCountry] = useState(user?.country ?? 'Angola');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await updateProfile({ full_name: fullName, country, phone: phone || null });
      push('Perfil atualizado.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-navy-900">Perfil</h1>
      <p className="mt-1 text-sm text-slate-600">Dados da conta e contacto.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <form className="space-y-4" onSubmit={onSubmit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Nome completo" htmlFor="full-name">
              <TextInput id="full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
            </Field>
            <Field label="Email" htmlFor="profile-email" hint="O email de acesso não pode ser alterado aqui.">
              <TextInput id="profile-email" value={user?.email ?? ''} disabled />
            </Field>
            <Field label="País" htmlFor="profile-country">
              <Select id="profile-country" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Telefone" htmlFor="profile-phone" hint="Opcional. Usado apenas para contacto operacional.">
              <TextInput
                id="profile-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+244 9xx xxx xxx"
              />
            </Field>
            <Button type="submit" loading={loading}>
              <Save className="h-4 w-4" /> Guardar
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Sessão</p>
            <p className="mt-1 text-xs text-slate-500">{user?.email}</p>
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => {
                void signOut().then(() => navigate('/'));
              }}
            >
              <LogOut className="h-4 w-4" /> Terminar sessão
            </Button>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Privacidade</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Minimizamos dados pessoais e limitamos o acesso. Comprovativos ficam em armazenamento privado, acessível
              apenas a quem tem finalidade legítima.
            </p>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
