import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Alert, Button, Field, Modal, TextInput } from './ui';

export function DeleteAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (confirmation.trim().toUpperCase() !== 'ELIMINAR') {
      setError('Escreva ELIMINAR para confirmar.');
      return;
    }
    if (!password) {
      setError('Confirme a palavra-passe.');
      return;
    }
    setBusy(true);
    try {
      await deleteAccount(password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível eliminar a conta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Eliminar conta"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="delete-account-form" variant="danger" loading={busy}>
            <Trash2 className="h-4 w-4" /> Eliminar definitivamente
          </Button>
        </>
      }
    >
      <form id="delete-account-form" className="space-y-4" onSubmit={submit}>
        <Alert tone="danger">
          Esta ação é permanente. Perfil, dados de acesso e histórico associado são eliminados. Lojas ativas e
          levantamentos em processamento têm de ser resolvidos primeiro.
        </Alert>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Palavra-passe atual" htmlFor="delete-password">
          <TextInput
            id="delete-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label="Escreva ELIMINAR para confirmar" htmlFor="delete-confirmation">
          <TextInput
            id="delete-confirmation"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="ELIMINAR"
          />
        </Field>
      </form>
    </Modal>
  );
}
