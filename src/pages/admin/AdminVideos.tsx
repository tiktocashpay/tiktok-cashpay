import { useEffect, useState } from 'react';
import { Clapperboard, ExternalLink, Play, Search } from 'lucide-react';
import type { Ad, AdStatus, VideoCatalog } from '../../types';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import {
  adStatusLabel,
  adStatusTone,
  catalogProvider,
  filterStoreVideos,
  providerLabel,
  videoCatalogStats,
  type CatalogProvider,
} from '../../lib/videoCatalog';
import { Shell } from '../../components/Shell';
import { AdminSiteVideo } from '../../components/AdminSiteVideo';
import { VideoEmbed } from '../../components/VideoEmbed';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Select,
  Spinner,
  Stat,
  TextInput,
} from '../../components/ui';

type Tab = 'platform' | 'store';

const STATUS_OPTIONS: { value: AdStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Todos os estados' },
  { value: 'draft', label: 'Rascunho' },
  { value: 'submitted', label: 'Submetido' },
  { value: 'under_review', label: 'Em revisão' },
  { value: 'approved', label: 'Aprovado' },
  { value: 'active', label: 'Ativo' },
  { value: 'paused', label: 'Pausado' },
  { value: 'rejected', label: 'Rejeitado' },
  { value: 'archived', label: 'Arquivado' },
];

const PROVIDER_OPTIONS: { value: CatalogProvider | 'all'; label: string }[] = [
  { value: 'all', label: 'Todos os formatos' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'vimeo', label: 'Vimeo' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'file', label: 'Ficheiro direto' },
  { value: 'invalid', label: 'Link inválido' },
];

function tabClass(active: boolean) {
  return `inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
    active
      ? 'bg-navy-900 text-white shadow-sm'
      : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
  }`;
}

export function AdminVideos() {
  const [catalog, setCatalog] = useState<VideoCatalog | null>(null);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<Tab>('platform');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<AdStatus | 'all'>('all');
  const [provider, setProvider] = useState<CatalogProvider | 'all'>('all');
  const [previewId, setPreviewId] = useState<string | null>(null);

  async function reload() {
    try {
      setCatalog(await api.adminVideoCatalog());
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar o catálogo.');
      setCatalog({ platform: [], store: [] });
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  if (catalog === null) {
    return (
      <Shell>
        <Spinner label="A carregar catálogo de vídeos…" />
      </Shell>
    );
  }

  const stats = videoCatalogStats(catalog.platform, catalog.store);
  const filtered = filterStoreVideos(catalog.store, { query, status, provider });
  const hasFilters = query.trim().length > 0 || status !== 'all' || provider !== 'all';

  function clearFilters() {
    setQuery('');
    setStatus('all');
    setProvider('all');
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Conteúdo"
        title="Catálogo de vídeos"
        description="Consulte os vídeos institucionais da plataforma e os links de vídeo dos anúncios das lojas. Cada origem mantém o seu próprio fluxo."
      />

      {loadError && (
        <div className="mt-4">
          <Alert tone="danger">{loadError}</Alert>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Plataforma"
          value={stats.platformTotal}
          hint={`${stats.platformActive} ${stats.platformActive === 1 ? 'ativo' : 'ativos'} no site`}
        />
        <Stat
          label="Vídeos das lojas"
          value={stats.storeTotal}
          hint={`${stats.storeActive} ${stats.storeActive === 1 ? 'ativo' : 'ativos'}`}
        />
        <Stat label="Em revisão" value={stats.storeReview} hint="submetidos ou em análise" />
        <Stat label="Links inválidos" value={stats.invalid} hint="formato não reconhecido" />
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Origem dos vídeos">
        <button
          type="button"
          id="video-tab-platform"
          role="tab"
          aria-selected={tab === 'platform'}
          aria-controls="video-panel-platform"
          className={tabClass(tab === 'platform')}
          onClick={() => setTab('platform')}
        >
          Plataforma <span className="text-xs opacity-70">{stats.platformTotal}</span>
        </button>
        <button
          type="button"
          id="video-tab-store"
          role="tab"
          aria-selected={tab === 'store'}
          aria-controls="video-panel-store"
          className={tabClass(tab === 'store')}
          onClick={() => setTab('store')}
        >
          Lojas <span className="text-xs opacity-70">{stats.storeTotal}</span>
        </button>
      </div>

      {tab === 'platform' ? (
        <div
          id="video-panel-platform"
          role="tabpanel"
          aria-labelledby="video-tab-platform"
          className="mt-4"
        >
          <Alert tone="info">
            O catálogo da plataforma alimenta a página inicial. Os vídeos das lojas ficam nos anúncios e não são
            copiados para aqui.
          </Alert>
          <AdminSiteVideo onChange={reload} />
        </div>
      ) : (
        <section
          id="video-panel-store"
          role="tabpanel"
          aria-labelledby="video-tab-store"
          className="mt-4"
          aria-label="Vídeos das lojas"
        >
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Pesquisar" htmlFor="video-query">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <TextInput
                    id="video-query"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Título, loja ou categoria"
                    className="pl-9"
                  />
                </div>
              </Field>
              <Field label="Estado do anúncio" htmlFor="video-status">
                <Select
                  id="video-status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as AdStatus | 'all')}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Formato do link" htmlFor="video-provider">
                <Select
                  id="video-provider"
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as CatalogProvider | 'all')}
                >
                  {PROVIDER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {hasFilters && (
                <div className="flex items-end">
                  <Button variant="secondary" className="w-full sm:w-auto" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                </div>
              )}
            </div>
          </Card>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              {filtered.length} de {catalog.store.length} vídeos de lojas
            </p>
            {stats.invalid > 0 && (
              <p className="text-xs font-medium text-amber-700">
                {stats.invalid === 1 ? '1 link não reconhecido' : `${stats.invalid} links não reconhecidos`}
              </p>
            )}
          </div>

          {catalog.store.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Clapperboard className="h-5 w-5" />}
                title="Sem vídeos de lojas"
                description="Quando uma loja criar um anúncio com link de vídeo, ele aparece aqui para consulta."
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="Nenhum vídeo encontrado"
                description="Ajuste a pesquisa ou limpe os filtros para ver todos os vídeos das lojas."
                action={
                  <Button variant="secondary" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {filtered.map((ad) => (
                <StoreVideoCard
                  key={ad.id}
                  ad={ad}
                  preview={previewId === ad.id}
                  onTogglePreview={() => setPreviewId(previewId === ad.id ? null : ad.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </Shell>
  );
}

function StoreVideoCard({
  ad,
  preview,
  onTogglePreview,
}: {
  ad: Ad;
  preview: boolean;
  onTogglePreview: () => void;
}) {
  const provider = catalogProvider(ad.video_url);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 break-words font-semibold text-navy-900">{ad.title}</p>
            <Badge label={adStatusLabel(ad.status)} tone={adStatusTone(ad.status)} />
            <Badge label={providerLabel(provider)} tone={provider === 'invalid' ? 'danger' : 'neutral'} />
          </div>
          <p className="mt-1 break-words text-xs text-slate-500">
            {ad.store_name} · {ad.category} · {formatMoney(ad.price, ad.currency)} · criado {formatDate(ad.created_at)}
          </p>
          <a
            href={ad.video_url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex max-w-full items-center gap-1 text-xs font-medium text-navy-800 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{ad.video_url}</span>
          </a>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={onTogglePreview}>
            <Play className="h-3.5 w-3.5" /> {preview ? 'Fechar' : 'Pré-visualizar'}
          </Button>
        </div>
      </div>
      {preview && (
        <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-black">
          <VideoEmbed url={ad.video_url} title={ad.title} />
        </div>
      )}
    </Card>
  );
}
