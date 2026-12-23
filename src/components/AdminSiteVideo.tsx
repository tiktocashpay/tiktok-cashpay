import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { SiteVideo } from '../types';
import { api } from '../lib/api';
import { youtubeThumbnail } from '../lib/youtube';
import { normalizeVideoUrl, parseVideoUrl } from '../lib/validation';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, Field, Modal, Spinner, TextArea, TextInput } from './ui';

const EMPTY = {
  youtube_url: '',
  title: '',
  subtitle: '',
  sort_order: 1,
  is_active: true,
  autoplay: true,
};

export function AdminSiteVideo({ onChange }: { onChange?: () => void }) {
  const { push } = useToast();
  const [rows, setRows] = useState<SiteVideo[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [error, setError] = useState('');

  async function reload() {
    setRows(await api.adminSiteVideos());
  }

  useEffect(() => {
    reload().catch(() => setRows([]));
  }, []);

  function startCreate() {
    setEditingId(undefined);
    setForm({ ...EMPTY, sort_order: (rows?.length ?? 0) + 1 });
    setVideoFile(null);
    setError('');
    setOpen(true);
  }

  function startEdit(row: SiteVideo) {
    setEditingId(row.id);
    setForm({
      youtube_url: row.youtube_url,
      title: row.title,
      subtitle: row.subtitle,
      sort_order: row.sort_order,
      is_active: row.is_active,
      autoplay: row.autoplay,
    });
    setVideoFile(null);
    setError('');
    setOpen(true);
  }

  async function uploadVideo(fileToUpload: File) {
    setUploading(true);
    setError('');
    try {
      const url = await api.uploadSiteVideo(fileToUpload);
      if (!editingId) {
        await api.saveSiteVideo({
          youtube_url: url,
          title: form.title.trim() || fileToUpload.name.replace(/\.[^.]+$/, ''),
          subtitle: form.subtitle.trim(),
          sort_order: Number(form.sort_order) || 0,
          is_active: form.is_active,
          autoplay: form.autoplay,
        });
        push('Vídeo carregado e publicado na home.', 'success');
        setOpen(false);
        await reload();
        onChange?.();
        return;
      }
      setForm((value) => ({ ...value, youtube_url: url }));
      push('Vídeo carregado. Clique em Guardar para aplicar.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o vídeo.');
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const url = normalizeVideoUrl(form.youtube_url);
    if (!url) {
      setError('Indique um link YouTube, TikTok ou um ficheiro MP4/WebM/OGV válido.');
      return;
    }
    setSaving(true);
    try {
      await api.saveSiteVideo({
        id: editingId,
        youtube_url: url,
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        sort_order: Number(form.sort_order) || 0,
        is_active: form.is_active,
        autoplay: form.autoplay,
      });
      push(editingId ? 'Vídeo atualizado.' : 'Vídeo adicionado.', 'success');
      setOpen(false);
      await reload();
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: SiteVideo) {
    if (!window.confirm('Eliminar este vídeo?')) return;
    try {
      await api.deleteSiteVideo(row.id);
      push('Vídeo eliminado.', 'success');
      await reload();
      onChange?.();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível eliminar.', 'error');
    }
  }

  async function toggle(row: SiteVideo) {
    try {
      await api.saveSiteVideo({ ...row, is_active: !row.is_active });
      await reload();
      onChange?.();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível atualizar.', 'error');
    }
  }

  if (rows === null) return <Spinner />;

  const preview = youtubeThumbnail(form.youtube_url);
  const previewUrl = normalizeVideoUrl(form.youtube_url);
  const previewIsFile = parseVideoUrl(form.youtube_url)?.provider === 'file';

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Vídeos da home</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            O primeiro vídeo MP4 ativo aparece no telefone da home e abre a página de entrada ao clicar. O vídeo
            seguinte aparece no bloco final. Use MP4 para carregar mais depressa; o vídeo começa automaticamente sem som.
          </p>
        </div>
        <Button size="sm" onClick={startCreate}>
          <Plus className="h-4 w-4" /> Novo vídeo
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {rows.length === 0 ? (
          <div className="sm:col-span-2">
            <EmptyState
              title="Sem vídeo"
              description="Cole um link do YouTube ou TikTok, ou carregue um ficheiro MP4/WebM/OGV."
            />
          </div>
        ) : (
          rows.map((row) => {
            const thumb = youtubeThumbnail(row.youtube_url);
            const isFile = parseVideoUrl(row.youtube_url)?.provider === 'file';
            return (
              <Card key={row.id} className="overflow-hidden">
                <div className="flex gap-3 p-3">
                  {isFile ? (
                    <video src={row.youtube_url} muted preload="metadata" className="h-20 w-32 shrink-0 rounded-md bg-black object-cover" />
                  ) : thumb ? (
                    <img src={thumb} alt="" loading="lazy" decoding="async" className="h-20 w-32 shrink-0 rounded-md object-cover" />
                  ) : (
                    <div className="flex h-20 w-32 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs text-slate-500">
                      Sem pré-visualização
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold text-navy-900">{row.title || 'Vídeo do YouTube'}</p>
                      <Badge label={row.is_active ? 'Ativo' : 'Oculto'} tone={row.is_active ? 'success' : 'neutral'} />
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">{row.youtube_url}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      ordem {row.sort_order} · {row.autoplay ? 'autoplay' : 'manual'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Button size="sm" variant="secondary" onClick={() => startEdit(row)}>
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggle(row)}>
                        {row.is_active ? 'Ocultar' : 'Mostrar'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(row)}>
                        <Trash2 className="h-3.5 w-3.5" /> Eliminar
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? 'Editar vídeo' : 'Novo vídeo'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="site-video-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="site-video-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
          <Field label="URL do vídeo" htmlFor="video-url" hint="Aceita YouTube, TikTok, MP4, WebM ou OGV.">
            <TextInput
              id="video-url"
              value={form.youtube_url}
              onChange={(event) => setForm({ ...form, youtube_url: event.target.value })}
              placeholder="https://.../video.mp4"
            />
          </Field>
          <Field label="Carregar vídeo" htmlFor="video-file" hint="MP4, WebM ou OGV até 50 MB. Também pode colar um URL.">
            <div className="space-y-2">
              <input
                id="video-file"
                type="file"
                accept="video/mp4,video/webm,video/ogg"
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  setVideoFile(selected);
                  if (selected) void uploadVideo(selected);
                }}
              />
              {uploading && <p className="text-xs text-slate-500">A carregar vídeo…</p>}
              {videoFile && <p className="text-xs text-slate-500">{videoFile.name}</p>}
            </div>
          </Field>
          {previewIsFile ? (
            <video src={previewUrl ?? form.youtube_url} controls muted className="aspect-video w-full rounded-md bg-black object-cover" />
          ) : preview ? (
            <img src={preview} alt="" loading="lazy" decoding="async" className="aspect-video w-full rounded-md object-cover" />
          ) : null}
          <Field label="Título" htmlFor="video-title" hint="Opcional.">
            <TextInput
              id="video-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="TikTok CashPay em movimento"
            />
          </Field>
          <Field label="Texto de apoio" htmlFor="video-subtitle" hint="Opcional.">
            <TextArea
              id="video-subtitle"
              rows={3}
              value={form.subtitle}
              onChange={(event) => setForm({ ...form, subtitle: event.target.value })}
              placeholder="Uma frase curta sobre o vídeo."
            />
          </Field>
          <Field label="Ordem" htmlFor="video-order" hint="A ordem define qual vídeo aparece primeiro na home.">
            <TextInput
              id="video-order"
              type="number"
              value={form.sort_order}
              onChange={(event) => setForm({ ...form, sort_order: Number(event.target.value) })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.autoplay}
              onChange={(event) => setForm({ ...form, autoplay: event.target.checked })}
            />
            Começar automaticamente, sem som
          </label>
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
