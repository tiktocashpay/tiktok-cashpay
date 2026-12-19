import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Archive, ExternalLink, Pause, Play, Plus } from 'lucide-react';
import type { Ad } from '../../types';
import { api } from '../../lib/api';
import { isSubscriptionActive } from '../../lib/domain';
import { AD_STATUS, formatMoney } from '../../lib/format';
import { useMyStore } from '../../lib/useMyStore';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../../components/ui';

export function StoreAds() {
  const { store, loading } = useMyStore();
  const { push } = useToast();
  const [ads, setAds] = useState<Ad[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function reload(storeId: string) {
    setAds(await api.listStoreAds(storeId));
  }

  useEffect(() => {
    if (!store) return;
    let active = true;
    api
      .listStoreAds(store.id)
      .then((rows) => {
        if (active) setAds(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Não foi possível carregar os anúncios.');
      });
    return () => {
      active = false;
    };
  }, [store?.id]);

  async function changeStatus(ad: Ad, status: 'paused' | 'active' | 'archived') {
    setBusyId(ad.id);
    setError('');
    try {
      await api.setAdStatus(ad.id, status);
      push(
        status === 'paused' ? 'Anúncio pausado.' : status === 'archived' ? 'Anúncio arquivado.' : 'Anúncio reativado.',
        'success',
      );
      await reload(ad.store_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o anúncio.');
    } finally {
      setBusyId(null);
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
          description="Crie a sua loja para gerir anúncios de empresas."
          action={
            <Link to="/app/criar-loja">
              <Button>Criar loja</Button>
            </Link>
          }
        />
      </Shell>
    );
  }

  const isHouse = Boolean(store.is_house);
  const canCreate = store.status === 'active' && isSubscriptionActive(store);
  const portalLink = `/app/publicidade-externa?store=${store.id}`;

  return (
    <Shell>
      <PageHeader
        eyebrow="Loja"
        title={isHouse ? 'Anúncios da plataforma' : 'Anúncios de empresas'}
        description={
          isHouse
            ? 'A loja da plataforma concentra os anúncios próprios. Crie e publique no Banco de anúncios.'
            : 'A loja adiciona anúncios de empresas através do portal de publicidade externa. O catálogo de pacotes é criado pelo admin.'
        }
        actions={
          isHouse ? (
            <Link to="/admin/banco-anuncios">
              <Button>
                <Plus className="h-4 w-4" /> Novo anúncio da plataforma
              </Button>
            </Link>
          ) : canCreate ? (
            <Link to={portalLink}>
              <Button>
                <Plus className="h-4 w-4" /> Adicionar anúncio de empresa
              </Button>
            </Link>
          ) : (
            <Button disabled>
              <Plus className="h-4 w-4" /> Adicionar anúncio de empresa
            </Button>
          )
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {!canCreate && (
        <Alert tone="warning">
          {store.status !== 'active'
            ? 'A loja não está ativa. Só lojas ativas podem adicionar anúncios de empresas.'
            : 'A assinatura expirou. Renove para voltar a adicionar anúncios de empresas.'}
        </Alert>
      )}

      {isHouse ? (
        <Alert tone="info">
          Esta é a loja da plataforma. Crie e publique anúncios próprios no{' '}
          <Link to="/admin/banco-anuncios" className="font-semibold underline">
            Banco de anúncios
          </Link>
          .
        </Alert>
      ) : (
        <Alert tone="info">
          A loja não cria pacotes nem anúncios próprios. Pode vender ofertas de revenda em{' '}
          <Link to={`/app/loja/pacotes?store=${store.id}`} className="font-semibold underline">
            Pacotes
          </Link>{' '}
          e trazer anúncios de empresas pelo portal externo.
        </Alert>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {ads.length} anúncio(s) associado(s) a esta loja.
        </p>
        {isHouse ? (
          <Link to="/admin/banco-anuncios" className="text-sm font-semibold text-navy-800 hover:underline">
            Gerir banco de anúncios
          </Link>
        ) : canCreate ? (
          <Link to={portalLink} className="text-sm font-semibold text-navy-800 hover:underline">
            Abrir portal de publicidade externa
          </Link>
        ) : (
          <span className="text-sm text-slate-500">Renove a assinatura para abrir o portal.</span>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {ads.length === 0 ? (
          <EmptyState
            title={isHouse ? 'Sem anúncios da plataforma' : 'Sem anúncios de empresas'}
            description={
              isHouse
                ? 'Crie o primeiro anúncio no Banco de anúncios.'
                : 'Partilhe o link do portal com uma empresa para receber o primeiro anúncio.'
            }
            action={
              isHouse ? (
                <Link to="/admin/banco-anuncios">
                  <Button>Abrir banco</Button>
                </Link>
              ) : canCreate ? (
                <Link to={portalLink}>
                  <Button>Abrir portal</Button>
                </Link>
              ) : (
                <Button disabled>Abrir portal</Button>
              )
            }
          />
        ) : (
          ads.map((ad) => (
            <Card key={ad.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 break-words font-semibold text-navy-900">{ad.title}</p>
                    <Badge label={AD_STATUS[ad.status].label} tone={AD_STATUS[ad.status].tone} />
                    <Badge label={ad.is_external ? 'Empresa' : 'Loja'} tone={ad.is_external ? 'info' : 'neutral'} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {ad.is_external ? ad.external_company_name || 'Publicidade externa' : 'Anúncio legado da loja'} ·{' '}
                    {ad.category} · {ad.price > 0 ? formatMoney(ad.price, ad.currency) : 'Sem preço'}
                  </p>
                  <p className="mt-2 line-clamp-2 max-w-3xl text-sm leading-6 text-slate-600">{ad.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span>{ad.metrics.starts} inícios</span>
                    <span>{ad.metrics.completions} conclusões</span>
                    <a
                      href={ad.video_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-navy-800 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Abrir vídeo
                    </a>
                  </div>
                  {ad.rejection_reason && (
                    <p className="mt-2 flex items-start gap-1 text-xs font-medium text-rose-700">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5" /> {ad.rejection_reason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {isHouse ? (
                    <Link to="/admin/banco-anuncios">
                      <Button size="sm" variant="secondary">Gerir no banco</Button>
                    </Link>
                  ) : (
                    <>
                      {ad.is_external && ad.status === 'active' && (
                        <Button size="sm" variant="secondary" loading={busyId === ad.id} onClick={() => void changeStatus(ad, 'paused')}>
                          <Pause className="h-3.5 w-3.5" /> Pausar
                        </Button>
                      )}
                      {ad.is_external && ad.status === 'paused' && (
                        <Button size="sm" loading={busyId === ad.id} onClick={() => void changeStatus(ad, 'active')}>
                          <Play className="h-3.5 w-3.5" /> Reativar
                        </Button>
                      )}
                      {['submitted', 'under_review'].includes(ad.status) && (
                        <span className="text-xs font-medium text-slate-500">Em revisão pela plataforma</span>
                      )}
                      {ad.is_external && ['draft', 'rejected'].includes(ad.status) && (
                        <Link to={portalLink}>
                          <Button size="sm" variant="secondary">Ver pedido</Button>
                        </Link>
                      )}
                      {!ad.is_external && ['active', 'paused', 'rejected', 'approved', 'draft'].includes(ad.status) && (
                        <Button size="sm" variant="ghost" loading={busyId === ad.id} onClick={() => void changeStatus(ad, 'archived')}>
                          <Archive className="h-3.5 w-3.5" /> Arquivar
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </Shell>
  );
}
