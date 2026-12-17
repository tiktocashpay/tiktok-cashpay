import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Pause, Pencil, Play, Plus, Send } from 'lucide-react';
import type { Ad } from '../../types';
import { api } from '../../lib/api';
import { CATEGORIES, CURRENCIES, DEFAULT_CURRENCY } from '../../lib/config';
import { isSubscriptionActive } from '../../lib/domain';
import { AD_STATUS, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { parseVideoUrl, validateAdInput, type FieldErrors } from '../../lib/validation';
import { useToast } from '../../lib/toast';
import { useFormExamples } from '../../lib/formExamples';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, MoneyInput, Progress, Select, Spinner, TextArea, TextInput } from '../../components/ui';
import { VideoEmbed } from '../../components/VideoEmbed';

const EMPTY_FORM = {
  title: '',
  description: '',
  video_url: '',
  category: CATEGORIES[0] as string,
  price: '',
  currency: DEFAULT_CURRENCY,
};

export function StoreAds() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const examples = useFormExamples(store?.country);
  const [ads, setAds] = useState<Ad[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Ad | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function reload() {
    if (!store) return;
    setAds(await api.listStoreAds(store.id));
  }

  useEffect(() => {
    if (!store) return;
    let active = true;
    api.listStoreAds(store.id).then((rows) => {
      if (active) setAds(rows);
    });
    return () => {
      active = false;
    };
  }, [store]);

  function startCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setErrors({});
    setError('');
    setOpen(true);
  }

  function startEdit(ad: Ad) {
    setEditing(ad);
    setForm({
      title: ad.title,
      description: ad.description,
      video_url: ad.video_url,
      category: ad.category,
      price: String(ad.price),
      currency: ad.currency,
    });
    setErrors({});
    setError('');
    setOpen(true);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const payload = {
      title: form.title,
      description: form.description,
      video_url: form.video_url,
      category: form.category,
      price: Number(form.price),
      currency: form.currency,
    };
    const found = validateAdInput(payload);
    setErrors(found);
    setError('');
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      if (editing) {
        await api.updateAd(editing.id, payload);
        push('Anúncio atualizado.', 'success');
      } else {
        await api.createAd(store.id, payload);
        push('Rascunho criado. Submeta à revisão quando estiver pronto.', 'success');
      }
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar o anúncio.');
    } finally {
      setSaving(false);
    }
  }

  async function action(fn: () => Promise<unknown>, message: string) {
    try {
      await fn();
      push(message, 'success');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Operação não concluída.', 'error');
    }
  }

  if (loading) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  if (!store) {
    return (
      <Shell>
        <EmptyState
          title="Sem loja"
          description="Precisa de uma loja ativa para gerir anúncios."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  const active = ads.filter((ad) => ad.status === 'active').length;
  const canCreate = store.status === 'active' && isSubscriptionActive(store);

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Anúncios</h1>
          <p className="mt-1 text-sm text-slate-600">Crie, submeta e controle os anúncios da loja.</p>
        </div>
        <Button onClick={startCreate} disabled={!canCreate}>
          <Plus className="h-4 w-4" /> Novo anúncio
        </Button>
      </div>

      <Card className="mt-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-navy-900">
            Capacidade: {active} de {store.ad_limit} anúncios ativos
          </span>
          <span className="text-xs text-slate-500">Limite aplicado no servidor</span>
        </div>
        <div className="mt-2">
          <Progress value={store.ad_limit ? (active / store.ad_limit) * 100 : 0} />
        </div>
      </Card>

      {!canCreate && (
        <div className="mt-4">
          <Alert tone="warning">
            {store.status !== 'active'
              ? 'A loja não está ativa. Só lojas ativas podem criar anúncios.'
              : 'A assinatura expirou. Renove para voltar a criar e ativar anúncios.'}
          </Alert>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {ads.length === 0 ? (
          <EmptyState
            title="Sem anúncios"
            description="Crie o primeiro anúncio com um link de vídeo. O ficheiro de vídeo não é necessário."
            action={canCreate ? <Button onClick={startCreate}>Criar anúncio</Button> : undefined}
          />
        ) : (
          ads.map((ad) => (
            <Card key={ad.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-navy-900">{ad.title}</p>
                    <Badge label={AD_STATUS[ad.status].label} tone={AD_STATUS[ad.status].tone} />
                  </div>
                  <p className="mt-1 line-clamp-2 max-w-2xl text-sm text-slate-600">{ad.description}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {ad.category} · {formatMoney(ad.price, ad.currency)} ·{' '}
                    {ad.metrics.impressions} inícios · {ad.metrics.completions} conclusões
                  </p>
                  {ad.rejection_reason && (
                    <p className="mt-2 flex items-start gap-1 text-xs font-medium text-rose-700">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5" /> {ad.rejection_reason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {['draft', 'rejected', 'paused', 'approved'].includes(ad.status) && (
                    <Button size="sm" variant="secondary" onClick={() => startEdit(ad)}>
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </Button>
                  )}
                  {['draft', 'rejected'].includes(ad.status) && (
                    <Button size="sm" onClick={() => action(() => api.submitAd(ad.id), 'Anúncio submetido à revisão.')}>
                      <Send className="h-3.5 w-3.5" /> Submeter
                    </Button>
                  )}
                  {ad.status === 'active' && (
                    <Button size="sm" variant="secondary" onClick={() => action(() => api.setAdStatus(ad.id, 'paused'), 'Anúncio pausado.')}>
                      <Pause className="h-3.5 w-3.5" /> Pausar
                    </Button>
                  )}
                  {['approved', 'paused'].includes(ad.status) && (
                    <Button size="sm" onClick={() => action(() => api.setAdStatus(ad.id, 'active'), 'Anúncio ativado.')}>
                      <Play className="h-3.5 w-3.5" /> Ativar
                    </Button>
                  )}
                  {ad.status === 'paused' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => action(() => api.setAdStatus(ad.id, 'archived'), 'Anúncio arquivado.')}
                    >
                      Arquivar
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar anúncio' : 'Novo anúncio'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="ad-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="ad-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Título" error={errors.title} htmlFor="ad-title">
            <TextInput
              id="ad-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder={examples.campaignTitle}
              maxLength={80}
            />
          </Field>
          <Field label="Descrição" error={errors.description} htmlFor="ad-description">
            <TextArea
              id="ad-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder={examples.campaignDescription}
            />
          </Field>
          <Field
            label="Link do vídeo"
            error={errors.video_url}
            htmlFor="ad-video"
            hint="YouTube, Vimeo, TikTok (link completo) ou ficheiro MP4/WebM. Outros links não são reproduzíveis."
          >
            <TextInput
              id="ad-video"
              value={form.video_url}
              onChange={(event) => setForm({ ...form, video_url: event.target.value })}
              placeholder={examples.videoUrl}
            />
          </Field>
          {parseVideoUrl(form.video_url) && (
            <div className="overflow-hidden rounded-xl border border-line bg-navy-950">
              <VideoEmbed url={form.video_url} title="Pré-visualização do anúncio" aspect="vertical" />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" error={errors.category} htmlFor="ad-category">
              <Select
                id="ad-category"
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Preço" error={errors.price} htmlFor="ad-price" hint="Use 0 para uma oferta gratuita.">
              <MoneyInput
                id="ad-price"
                value={form.price}
                onValueChange={(price) => setForm({ ...form, price })}
                currency={form.currency}
                placeholder={examples.amount}
              />
            </Field>
          </div>
          <Field label="Moeda" htmlFor="ad-currency">
            <Select
              id="ad-currency"
              value={form.currency}
              onChange={(event) => setForm({ ...form, currency: event.target.value })}
            >
              {CURRENCIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-xs text-slate-500">
            Ao guardar, o anúncio fica em rascunho. A distribuição só começa depois de submetido, aprovado e ativado.
          </p>
        </form>
      </Modal>
    </Shell>
  );
}
