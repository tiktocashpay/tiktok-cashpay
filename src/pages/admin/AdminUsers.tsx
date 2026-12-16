import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, UserPlus, X } from 'lucide-react';
import type { Role, StaffMember } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { canManageUsers } from '../../lib/permissions';
import { useToast } from '../../lib/toast';
import { formatDate } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { PageHeader, Alert, Badge, Button, Card, Field, Modal, SectionTitle, Select, Spinner, TextInput } from '../../components/ui';

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administração',
  finance: 'Financeiro',
  moderator: 'Moderação',
  support: 'Suporte',
};

const ROLES: Role[] = ['admin', 'finance', 'moderator', 'support'];

export function AdminUsers() {
  const { user } = useAuth();
  const { push } = useToast();
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('moderator');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<{ member: StaffMember; role: Role } | null>(null);

  const canManage = canManageUsers(user?.roles ?? []);

  async function reload() {
    setStaff(await api.adminStaff());
  }

  useEffect(() => {
    reload().catch((err) => {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os acessos.');
      setStaff([]);
    });
  }, []);

  async function onGrant(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.grantStaffRole(email, role);
      push('Acesso concedido.', 'success');
      setEmail('');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível conceder o acesso.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setError('');
    setSaving(true);
    try {
      await api.revokeStaffRole(removing.member.id, removing.role);
      push('Acesso removido.', 'success');
      setRemoving(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover o acesso.');
    } finally {
      setSaving(false);
    }
  }

  if (staff === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Sistema"
        title="Utilizadores e segurança"
        description="Contas com acesso ao painel. Cada função vê apenas os módulos autorizados. As alterações ficam registadas na auditoria."
      />

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <SectionTitle title="Equipa com acesso" description="A conta tem de existir antes de receber um papel." />
          {staff.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma conta com acesso administrativo.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {staff.map((member) => (
                <li key={member.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-navy-900">
                      {member.full_name || member.email}
                      {member.id === user?.id && <span className="ml-2 text-xs font-normal text-slate-500">(você)</span>}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {member.email} · membro desde {formatDate(member.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {member.roles.map((item) => {
                      const locked = member.id === user?.id && item === 'admin';
                      return (
                        <span key={item} className="inline-flex items-center gap-1">
                          <Badge label={ROLE_LABEL[item]} tone={item === 'admin' ? 'info' : 'neutral'} />
                          {canManage && !locked && (
                            <button
                              type="button"
                              aria-label={`Remover ${ROLE_LABEL[item]}`}
                              onClick={() => setRemoving({ member, role: item })}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle title="Conceder acesso" description="Associe um papel a uma conta já registada." />
          {canManage ? (
            <form className="space-y-4" onSubmit={onGrant}>
              <Field label="Email da conta" htmlFor="staff-email" hint="O utilizador deve criar conta em /registar primeiro.">
                <TextInput
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nome@exemplo.com"
                  required
                />
              </Field>
              <Field label="Papel" htmlFor="staff-role">
                <Select id="staff-role" value={role} onChange={(event) => setRole(event.target.value as Role)}>
                  {ROLES.map((item) => (
                    <option key={item} value={item}>
                      {ROLE_LABEL[item]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button type="submit" loading={saving}>
                <UserPlus className="h-4 w-4" /> Conceder acesso
              </Button>
            </form>
          ) : (
            <Alert tone="warning">Só as contas com papel de administração podem alterar acessos.</Alert>
          )}
          <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> O histórico de acessos e decisões está em Auditoria.
          </p>
        </Card>
      </div>

      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remover acesso"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Cancelar
            </Button>
            <Button onClick={confirmRemove} loading={saving}>
              Remover acesso
            </Button>
          </>
        }
      >
        {removing && (
          <p className="text-sm text-slate-600">
            Remover o papel <span className="font-semibold text-navy-900">{ROLE_LABEL[removing.role]}</span> de{' '}
            <span className="font-semibold text-navy-900">{removing.member.email}</span>. A conta continua a existir,
            mas perde o acesso ao painel correspondente.
          </p>
        )}
      </Modal>
    </Shell>
  );
}
