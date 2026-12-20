import { useEffect, useState, type FormEvent } from 'react';
import { ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import type { SiteMedia, SiteMediaSlot } from '../../types';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { AdminSiteStats } from '../../components/AdminSiteStats';
import { AdminSiteVideo } from '../../components/AdminSiteVideo';
import { AdminOfficialApp } from '../../components/AdminOfficialApp';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Select, Spinner, TextArea, TextInput } from '../../components/ui';

const EMPTY = {
  slot: 'carousel' as SiteMediaSlot,
  title: '',
  subtitle: '',
  image_url: '',
  link_url: '',
  sort_order: 1,
  is_active: true,
};

export function AdminSiteContent() {
  const { push } = useToast();
  const [rows, setRows] = useState<SiteMedia[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState({ ...EMPTY });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function reload() {
    setRows(await api.adminSiteMedia());
  }

  useEffect(() => {
    reload().catch(() => setRows([]));
  }, []);

  function startCreate(slot: SiteMediaSlot) {
    setEditingId(undefined);
    setForm({ ...EMPTY, slot, sort_order: slot === 'hero' ? 0 : 1 });
    setFile(null);
    setError('');
    setOpen(true);
  }

  function startEdit(row: SiteMedia) {
    setEditingId(row.id);
    setForm({
      slot: row.slot,
      title: row.title,
      subtitle: row.subtitle,
      image_url: row.image_url,
      link_url: row.link_url ?? '',
      sort_order: row.sort_order,
      is_active: row.is_active,
    });
    setFile(null);
    setError('');
    setOpen(true);
  }

  async function upload(fileToUpload: File) {
    setUploading(true);
    setError('');
    try {
      const url = await api.uploadSiteImage(fileToUpload);
      setForm((value) => ({ ...value, image_url: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a imagem.');
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (form.title.trim().length < 2) {
      setError('Indique um título.');
      return;
    }
    if (!form.image_url.trim()) {
      setError('Carregue uma imagem ou indique um URL.');
      return;
    }
    setSaving(true);
    try {
      await api.saveSiteMedia({
        id: editingId,
        slot: form.slot,
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        image_url: form.image_url.trim(),
        link_url: form.link_url.trim() || null,
        sort_order: Number(form.sort_order) || 0,
        is_active: form.is_active,
      });
      push(editingId ? 'Conteúdo atualizado.' : 'Conteúdo criado.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: SiteMedia) {
    if (!window.confirm(`Eliminar “${row.title}”?`)) return;
    try {
      await api.deleteSiteMedia(row.id);
      push('Conteúdo eliminado.', 'success');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível eliminar.', 'error');
    }
  }

  async function toggle(row: SiteMedia) {
    try {
      await api.saveSiteMedia({
        id: row.id,
        slot: row.slot,
        title: row.title,
        subtitle: row.subtitle,
        image_url: row.image_url,
        link_url: row.link_url,
        sort_order: row.sort_order,
        is_active: !row.is_active,
      });
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível atualizar.', 'error');
    }
  }

  if (rows === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  const hero = rows.filter((row) => row.slot === 'hero');
  const carousel = rows.filter((row) => row.slot === 'carousel');

  return (
    <Shell>
      <PageHeader
        eyebrow="Conteúdo"
        title="Conteúdo do site"
        description="Imagem principal, carrossel, números e vídeos da página pública. O upload é feito aqui; os ficheiros ficam no armazenamento público da plataforma."
        actions={
          <Button onClick={() => startCreate('carousel')}>
            <Plus className="h-4 w-4" /> Novo slide
          </Button>
        }
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-navy-900">Imagem principal</h2>
              <p className="text-xs text-slate-500">Uma imagem ativa. A primeira é usada no hero.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => startCreate('hero')}>
              <ImagePlus className="h-4 w-4" /> Adicionar
            </Button>
          </div>
          <div className="mt-3 space-y-3">
            {hero.length === 0 ? (
              <EmptyState title="Sem imagem principal" description="Carregue uma imagem para o topo do site." />
            ) : (
              hero.map((row) => (
                <MediaCard key={row.id} row={row} onEdit={startEdit} onDelete={remove} onToggle={toggle} />
              ))
            )}
          </div>
        </section>

        <section className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-navy-900">Carrossel</h2>
              <p className="text-xs text-slate-500">Slides ordenados da página pública.</p>
            </div>
          </div>
          <div className="mt-3 space-y-3">
            {carousel.length === 0 ? (
              <EmptyState title="Sem slides" description="Adicione imagens para o carrossel da página inicial." />
            ) : (
              carousel.map((row) => (
                <MediaCard key={row.id} row={row} onEdit={startEdit} onDelete={remove} onToggle={toggle} />
              ))
            )}
          </div>
        </section>
      </div>

      <AdminSiteStats />
      <AdminSiteVideo />
      <AdminOfficialApp />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? 'Editar conteúdo' : 'Novo conteúdo'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="site-media-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="site-media-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Onde aparece" htmlFor="site-slot">
              <Select
                id="site-slot"
                value={form.slot}
                onChange={(event) => setForm({ ...form, slot: event.target.value as SiteMediaSlot })}
              >
                <option value="hero">Imagem principal</option>
                <option value="carousel">Carrossel</option>
              </Select>
            </Field>
            <Field label="Ordem" htmlFor="site-order">
              <TextInput
                id="site-order"
                type="number"
                value={form.sort_order}
                onChange={(event) => setForm({ ...form, sort_order: Number(event.target.value) })}
              />
            </Field>
          </div>
          <Field label="Título" htmlFor="site-title">
            <TextInput
              id="site-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Uma montra, muitas histórias."
            />
          </Field>
          <Field label="Texto de apoio" htmlFor="site-subtitle">
            <TextArea
              id="site-subtitle"
              rows={3}
              value={form.subtitle}
              onChange={(event) => setForm({ ...form, subtitle: event.target.value })}
              placeholder="Frase curta que acompanha a imagem."
            />
          </Field>
          <Field label="Ligação" htmlFor="site-link" hint="Opcional. Ex.: /mercado ou /lojas.">
            <TextInput
              id="site-link"
              value={form.link_url}
              onChange={(event) => setForm({ ...form, link_url: event.target.value })}
              placeholder="/mercado"
            />
          </Field>
          <Field label="Imagem" htmlFor="site-file" hint="JPEG, PNG ou WebP até 5 MB.">
            <div className="space-y-2">
              <input
                id="site-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  setFile(selected);
                  if (selected) void upload(selected);
                }}
              />
              {uploading && <p className="text-xs text-slate-500">A carregar imagem…</p>}
              <TextInput
                value={form.image_url}
                onChange={(event) => setForm({ ...form, image_url: event.target.value })}
                placeholder="URL da imagem ou /media/..."
              />
              {form.image_url && (
                <img src={form.image_url} alt="" loading="lazy" decoding="async" className="h-32 w-full rounded-md object-cover" />
              )}
              {file && <p className="text-xs text-slate-500">{file.name}</p>}
            </div>
          </Field>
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
    </Shell>
  );
}

function MediaCard({
  row,
  onEdit,
  onDelete,
  onToggle,
}: {
  row: SiteMedia;
  onEdit(row: SiteMedia): void;
  onDelete(row: SiteMedia): void;
  onToggle(row: SiteMedia): void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="p-3">
        <div className="flex gap-3">
          <img src={row.image_url} alt="" loading="lazy" decoding="async" className="h-16 w-20 shrink-0 rounded-md object-cover sm:h-20 sm:w-28" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="line-clamp-2 min-w-0 text-sm font-semibold text-navy-900">{row.title || 'Sem título'}</p>
              <Badge label={row.is_active ? 'Ativo' : 'Oculto'} tone={row.is_active ? 'success' : 'neutral'} className="shrink-0" />
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">{row.subtitle}</p>
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              {row.slot} · ordem {row.sort_order}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => onEdit(row)}>
            <Pencil className="h-3.5 w-3.5" /> Editar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onToggle(row)}>
            {row.is_active ? 'Ocultar' : 'Mostrar'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDelete(row)}>
            <Trash2 className="h-3.5 w-3.5" /> Eliminar
          </Button>
        </div>
      </div>
    </Card>
  );
}
