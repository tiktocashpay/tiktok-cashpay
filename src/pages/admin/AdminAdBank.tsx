import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Clapperboard, ExternalLink, Pause, Play, Plus, Search, Send } from 'lucide-react';
import type { Ad, Store } from '../../types';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { CATEGORIES, CURRENCIES, DEFAULT_CURRENCY, currencyForCountry } from '../../lib/config';
import { AD_STATUS, formatDate, formatMoney } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { resolveVideoUrl, validateAdInput, type FieldErrors } from '../../lib/validation';
import { Shell } from '../../components/Shell';
import { VideoEmbed } from '../../components/VideoEmbed';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Stat,
  TextArea,
  TextInput,
} from '../../components/ui';

type Source = 'platform' | 'external' | 'store';
type SourceFilter = Source | 'all';

const SOURCE_LABEL: Record<Source, string> = {
  platform: 'Plataforma',
  external: 'Empresa',
  store: 'Loja',
};

const SOURCE_TONE: Record<Source, 'success' | 'info' | 'neutral'> = {
  platform: 'success',
  external: 'info',
  store: 'neutral',
};

const EMPTY_FORM = {
  store_id: '',
  title: '',
  description: '',
  video_url: '',
  category: CATEGORIES[0] as string,
  price: '0',
  currency: DEFAULT_CURRENCY,
};

export function AdminAdBank() {
  const { user } = useAuth();
  const { push } = useToast();
  const [ads, setAds] = useState<Ad[] | null>(null);
  const [stores, setStores] = useState<Store[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<SourceFilter>('all');
  const [status, setStatus] = useState('all');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  async function reload() {
    const [catalog, storeRows] = await Promise.all([api.adminVideoCatalog(), api.adminStores()]);
    setAds(catalog.store);
    setStores(storeRows);
  }

  useEffect(() => {
    reload().catch((err) => {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o banco de anúncios.');
      setAds([]);
      setStores([]);
    });
  }, []);

  const storeById = useMemo(
    () => new Map((stores ?? []).map((store) => [store.id, store])),
    [stores],
  );

  function sourceOf(ad: Ad): Source {
    if (ad.is_external) return 'external';
    return storeById.get(ad.store_id)?.is_house ? 'platform' : 'store';
  }

  const houseStores = useMemo(
    () => (stores ?? []).filter((store) => store.is_house && store.owner_id === user?.id),
    [stores, user?.id],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (ads ?? []).filter((ad) => {
      if (source !== 'all' && sourceOf(ad) !== source) return false;
      if (status !== 'all' && ad.status !== status) return false;
      if (!term) return true;
      return (
        ad.title.toLowerCase().includes(term) ||
        ad.store_name.toLowerCase().includes(term) ||
        (ad.external_company_name ?? '').toLowerCase().includes(term)
      );
    });
  }, [ads, query, source, status, storeById]);

  const stats = useMemo(() => {
    const rows = ads ?? [];
    return {
      total: rows.length,
      active: rows.filter((ad) => ad.status === 'active').length,
      review: rows.filter((ad) => ad.status === 'submitted' || ad.status === 'under_review').length,
      platform: rows.filter((ad) => sourceOf(ad) === 'platform').length,
      external: rows.filter((ad) => sourceOf(ad) === 'external').length,
    };
  }, [ads, storeById]);

  function startCreate() {
    const store = houseStores[0];
    if (!store) {
      setError('Crie primeiro uma loja da plataforma em Lojas.');
      return;
    }
    setForm({
      ...EMPTY_FORM,
      store_id: store.id,
      currency: currencyForCountry(store.country),
    });
    setErrors({});
    setError('');
    setOpen(true);
  }

  async function publish(ad: Ad) {
    setBusyId(ad.id);
    setError('');
    try {
      if (ad.status === 'draft' || ad.status === 'rejected') {
        await api.submitAd(ad.id);
        await api.reviewAd(ad.id, 'approved', 'Publicação no banco de anúncios da plataforma.');
      }
      await api.setAdStatus(ad.id, 'active');
      push('Anúncio publicado no banco.', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível publicar o anúncio.');
    } finally {
      setBusyId(null);
    }
  }

  async function changeStatus(ad: Ad, next: 'paused' | 'active' | 'archived') {
    setBusyId(ad.id);
    setError('');
    try {
      await api.setAdStatus(ad.id, next);
      push(
        next === 'paused' ? 'Anúncio pausado.' : next === 'archived' ? 'Anúncio arquivado.' : 'Anúncio reativado.',
        'success',
      );
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o anúncio.');
    } finally {
      setBusyId(null);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const videoUrl = await resolveVideoUrl(form.video_url);
    const payload = {
      title: form.title,
      description: form.description,
      video_url: videoUrl ?? form.video_url,
      category: form.category,
      price: Number(form.price.replace(',', '.')) || 0,
      currency: form.currency,
    };
    const found = validateAdInput(payload);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setForm((current) => ({ ...current, video_url: payload.video_url }));

    setSaving(true);
    try {
      const created = await api.createAd(form.store_id, payload);
      await api.submitAd(created.id);
      await api.reviewAd(created.id, 'approved', 'Conteúdo inicial da plataforma.');
      await api.setAdStatus(created.id, 'active');
      push('Anúncio da plataforma criado e publicado.', 'success');
      setOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o anúncio.');
      await reload().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  }

  if (ads === null || stores === null) {
    return (
      <Shell>
        <Spinner label="A carregar banco de anúncios…" />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Conteúdo"
        title="Banco de anúncios"
        description="Os anúncios da plataforma, das lojas e das empresas num único inventário. O admin cria os primeiros anúncios na loja da plataforma; as lojas trazem anúncios de empresas."
        actions={
          <Button onClick={startCreate} disabled={houseStores.length === 0}>
            <Plus className="h-4 w-4" /> Novo anúncio da plataforma
          </Button>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {houseStores.length === 0 && (
        <Alert tone="warning">
          Ainda não existe uma loja da plataforma criada por este admin. Crie-a em{' '}
          <Link to="/admin/lojas" className="font-semibold underline">
            Lojas → Nova loja da plataforma
          </Link>{' '}
          para poder publicar os primeiros anúncios.
        </Alert>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total" value={stats.total} />
        <Stat label="Ativos" value={stats.active} />
        <Stat label="Em revisão" value={stats.review} />
        <Stat label="Plataforma" value={stats.platform} />
        <Stat label="Empresas" value={stats.external} />
      </div>

      <Card className="mt-5 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Pesquisar" htmlFor="bank-query">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <TextInput
                id="bank-query"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Título, loja ou empresa"
                className="pl-9"
              />
            </div>
          </Field>
          <Field label="Origem" htmlFor="bank-source">
            <Select id="bank-source" value={source} onChange={(event) => setSource(event.target.value as SourceFilter)}>
              <option value="all">Todas as origens</option>
              <option value="platform">Plataforma</option>
              <option value="external">Empresas</option>
              <option value="store">Lojas</option>
            </Select>
          </Field>
          <Field label="Estado" htmlFor="bank-status">
            <Select id="bank-status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">Todos os estados</option>
              {Object.entries(AD_STATUS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {filtered.length} de {ads.length} anúncios no banco
        </p>
        {(query || source !== 'all' || status !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSource('all');
              setStatus('all');
            }}
            className="text-sm font-medium text-navy-800 hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {ads.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Clapperboard className="h-5 w-5" />}
            title="Banco vazio"
            description="Crie o primeiro anúncio da plataforma para começar a distribuição."
            action={<Button onClick={startCreate} disabled={houseStores.length === 0}>Criar anúncio</Button>}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Nenhum anúncio encontrado" description="Ajuste a pesquisa ou os filtros." />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {filtered.map((ad) => {
            const origin = sourceOf(ad);
            const store = storeById.get(ad.store_id);
            const canManage = origin === 'platform' && store?.owner_id === user?.id;
            const preview = previewId === ad.id;
            return (
              <Card key={ad.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 break-words font-semibold text-navy-900">{ad.title}</p>
                      <Badge label={SOURCE_LABEL[origin]} tone={SOURCE_TONE[origin]} />
                      <Badge label={AD_STATUS[ad.status].label} tone={AD_STATUS[ad.status].tone} />
                      {ad.is_external && ad.external_company_name && (
                        <span className="text-xs font-medium text-slate-500">{ad.external_company_name}</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {ad.store_name} · {ad.category} ·{' '}
                      {ad.price > 0 ? formatMoney(ad.price, ad.currency) : 'Sem preço'} · criado {formatDate(ad.created_at)}
                    </p>
                    <p className="mt-2 line-clamp-2 max-w-3xl text-sm leading-6 text-slate-600">{ad.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>{ad.metrics.starts} inícios</span>
                      <span>{ad.metrics.completions} conclusões</span>
                      <a href={ad.video_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-navy-800 hover:underline">
                        <ExternalLink className="h-3.5 w-3.5" /> Abrir vídeo
                      </a>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setPreviewId(preview ? null : ad.id)}>
                      <Play className="h-3.5 w-3.5" /> {preview ? 'Fechar' : 'Pré-visualizar'}
                    </Button>
                    {canManage && ad.status === 'active' && (
                      <Button size="sm" variant="secondary" loading={busyId === ad.id} onClick={() => void changeStatus(ad, 'paused')}>
                        <Pause className="h-3.5 w-3.5" /> Pausar
                      </Button>
                    )}
                    {canManage && ad.status === 'paused' && (
                      <Button size="sm" loading={busyId === ad.id} onClick={() => void changeStatus(ad, 'active')}>
                        <Play className="h-3.5 w-3.5" /> Reativar
                      </Button>
                    )}
                    {canManage && ['draft', 'rejected', 'approved'].includes(ad.status) && (
                      <Button size="sm" loading={busyId === ad.id} onClick={() => void publish(ad)}>
                        <Send className="h-3.5 w-3.5" /> Publicar
                      </Button>
                    )}
                    {canManage && ['submitted', 'under_review'].includes(ad.status) && (
                      <Link to="/admin/moderacao">
                        <Button size="sm">Moderar</Button>
                      </Link>
                    )}
                    {canManage && ['paused', 'approved', 'rejected'].includes(ad.status) && (
                      <Button size="sm" variant="ghost" loading={busyId === ad.id} onClick={() => void changeStatus(ad, 'archived')}>
                        <Archive className="h-3.5 w-3.5" /> Arquivar
                      </Button>
                    )}
                    {!canManage && origin === 'external' && (
                      <Link to="/admin/publicidade-externa">
                        <Button size="sm" variant="secondary">Ver pedido externo</Button>
                      </Link>
                    )}
                    {!canManage && origin === 'store' && (
                      <Link to="/admin/lojas">
                        <Button size="sm" variant="secondary">Ver loja</Button>
                      </Link>
                    )}
                  </div>
                </div>
                {preview && (
                  <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-black">
                    <VideoEmbed url={ad.video_url} title={ad.title} />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Novo anúncio da plataforma"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" form="bank-ad-form" loading={saving}>Criar e publicar</Button>
          </>
        }
      >
        <form id="bank-ad-form" className="space-y-4" onSubmit={onSubmit}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Loja da plataforma" htmlFor="bank-store">
            <Select
              id="bank-store"
              value={form.store_id}
              onChange={(event) => {
                const selected = houseStores.find((store) => store.id === event.target.value);
                setForm({
                  ...form,
                  store_id: event.target.value,
                  currency: selected ? currencyForCountry(selected.country) : form.currency,
                });
              }}
            >
              {houseStores.map((store) => (
                <option key={store.id} value={store.id}>{store.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Título" error={errors.title} htmlFor="bank-title">
            <TextInput id="bank-title" value={form.title} maxLength={80} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </Field>
          <Field label="Descrição" error={errors.description} htmlFor="bank-description">
            <TextArea id="bank-description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field label="Link do vídeo" error={errors.video_url} htmlFor="bank-video" hint="Aceita TikTok (link completo ou curto) e YouTube. O link curto do TikTok é convertido automaticamente.">
            <TextInput id="bank-video" value={form.video_url} onChange={(event) => setForm({ ...form, video_url: event.target.value })} placeholder="https://www.tiktok.com/@conta/video/..." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" error={errors.category} htmlFor="bank-category">
              <Select id="bank-category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </Select>
            </Field>
            <Field label="Preço" error={errors.price} htmlFor="bank-price" hint="Use 0 para conteúdo da plataforma.">
              <TextInput id="bank-price" inputMode="decimal" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </Field>
          </div>
          <Field label="Moeda" htmlFor="bank-currency">
            <Select id="bank-currency" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>{currency}</option>
              ))}
            </Select>
          </Field>
          <p className="text-xs leading-5 text-slate-500">
            O anúncio é criado na loja da plataforma, submetido, aprovado e ativado. Fica registado na auditoria.
          </p>
        </form>
      </Modal>
    </Shell>
  );
}
