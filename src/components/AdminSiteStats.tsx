import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { SiteStat } from '../types';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, Field, Modal, Spinner, TextInput } from './ui';

const EMPTY = {
  label_pt: '',
  label_en: '',
  label_fr: '',
  value: '',
  suffix: '',
  sort_order: 1,
  is_active: true,
};

export function AdminSiteStats() {
  const { push } = useToast();
  const [rows, setRows] = useState<SiteStat[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function reload() {
    setRows(await api.adminSiteStats());
  }

  useEffect(() => {
    reload().catch(() => setRows([]));
  }, []);

  function startCreate() {
    setEditingId(undefined);
    setForm({ ...EMPTY, sort_order: (rows?.length ?? 0) + 1 });
    setError('');
    setOpen(true);
  }

  function startEdit(row: SiteStat) {
    setEditingId(row.id);
    setForm({
      label_pt: row.label_pt,
      label_en: row.label_en,
      label_fr: row.label_fr,
      value: row.value,
      suffix: row.suffix,
      sort_order: row.sort_order,
      is_active: row.is_active,
    });
    setError('');
    setOpen(true);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (form.label_pt.trim().length < 2) {
      setError('Indique a etiqueta em português.');
      return;
    }
    if (!form.value.trim()) {
      setError('Indique o valor a apresentar.');
      return;
    }
    setSaving(true);
    try {
      await api.saveSiteStat({
        id: editingId,
        label_pt: form.label_pt.trim(),
        label_en: form.label_en.trim(),
        label_fr: form.label_fr.trim(),
        value: form.value.trim(),
        suffix: form.suffix.trim(),
        sort_order: Number(form.sort_order) || 0,
        is_active: form.is_active,
      });
      push(editingId ? 'Número atualizado.' : 'Número criado.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: SiteStat) {
    if (!window.confirm(`Eliminar “${row.label_pt}”?`)) return;
    try {
      await api.deleteSiteStat(row.id);
      push('Número eliminado.', 'success');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível eliminar.', 'error');
    }
  }

  async function toggle(row: SiteStat) {
    try {
      await api.saveSiteStat({
        id: row.id,
        label_pt: row.label_pt,
        label_en: row.label_en,
        label_fr: row.label_fr,
        value: row.value,
        suffix: row.suffix,
        sort_order: row.sort_order,
        is_active: !row.is_active,
      });
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível atualizar.', 'error');
    }
  }

  if (rows === null) return <Spinner />;

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Números do site</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Estatísticas apresentadas na página inicial. Os valores são manuais; atualize-os quando os dados mudarem.
          </p>
        </div>
        <Button size="sm" onClick={startCreate}>
          <Plus className="h-4 w-4" /> Novo número
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {rows.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-4">
            <EmptyState title="Sem números" description="Adicione lojas, downloads ou qualquer indicador público." />
          </div>
        ) : (
          rows.map((row) => (
            <Card key={row.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    {row.label_pt}
                  </p>
                  <p className="mt-1 break-words text-2xl font-semibold text-navy-900">
                    {row.value}
                    {row.suffix ? <span className="ml-1 text-xs font-normal text-slate-500">{row.suffix}</span> : null}
                  </p>
                  {(row.label_en || row.label_fr) && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                      EN: {row.label_en || '—'} · FR: {row.label_fr || '—'}
                    </p>
                  )}
                  <p className="mt-1 font-mono text-[11px] text-slate-500">ordem {row.sort_order}</p>
                </div>
                <Badge label={row.is_active ? 'Ativo' : 'Oculto'} tone={row.is_active ? 'success' : 'neutral'} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                <Button size="sm" variant="secondary" className="px-1.5" onClick={() => startEdit(row)}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
                <Button size="sm" variant="ghost" className="px-1.5" onClick={() => toggle(row)}>
                  {row.is_active ? 'Ocultar' : 'Mostrar'}
                </Button>
                <Button size="sm" variant="ghost" className="px-1.5" onClick={() => remove(row)}>
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? 'Editar número' : 'Novo número'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="site-stat-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="site-stat-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Etiqueta (PT)" htmlFor="stat-label-pt">
              <TextInput
                id="stat-label-pt"
                value={form.label_pt}
                onChange={(event) => setForm({ ...form, label_pt: event.target.value })}
                placeholder="Lojas ativas"
              />
            </Field>
            <Field label="Ordem" htmlFor="stat-order">
              <TextInput
                id="stat-order"
                type="number"
                value={form.sort_order}
                onChange={(event) => setForm({ ...form, sort_order: Number(event.target.value) })}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Etiqueta (EN)" htmlFor="stat-label-en" hint="Opcional; usa PT se ficar vazio.">
              <TextInput
                id="stat-label-en"
                value={form.label_en}
                onChange={(event) => setForm({ ...form, label_en: event.target.value })}
                placeholder="Active stores"
              />
            </Field>
            <Field label="Etiqueta (FR)" htmlFor="stat-label-fr" hint="Opcional; usa PT se ficar vazio.">
              <TextInput
                id="stat-label-fr"
                value={form.label_fr}
                onChange={(event) => setForm({ ...form, label_fr: event.target.value })}
                placeholder="Boutiques actives"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor" htmlFor="stat-value" hint="Ex.: 12, 1.200+, Planos na moeda local.">
              <TextInput
                id="stat-value"
                value={form.value}
                onChange={(event) => setForm({ ...form, value: event.target.value })}
                placeholder="12"
              />
            </Field>
            <Field label="Sufixo" htmlFor="stat-suffix" hint="Opcional. Ex.: por semestre.">
              <TextInput
                id="stat-suffix"
                value={form.suffix}
                onChange={(event) => setForm({ ...form, suffix: event.target.value })}
                placeholder="por semestre"
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
            />
            Visível no site
          </label>
        </form>
      </Modal>
    </section>
  );
}
