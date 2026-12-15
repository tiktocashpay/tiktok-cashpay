import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Building2, ChartNoAxesCombined, ShieldCheck, Store, Video } from 'lucide-react';
import type { Ad, Store as StoreModel } from '../types';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { PublicLayout } from '../components/PublicLayout';
import { isAppRuntime, isPublicSite } from '../lib/runtime';
import { Badge, Button, Spinner } from '../components/ui';
import { VideoThumbnail } from '../components/VideoEmbed';

const STEPS_STORE = [
  {
    title: 'Crie a conta e a loja',
    text: 'Indique nome, descrição e país. A plataforma atribui a conta de destino e o período da assinatura semestral.',
  },
  {
    title: 'Envie o comprovativo',
    text: 'Registe a transferência de 25 USD (semestre) com referência e data. A equipa verifica a evidência antes de ativar a loja.',
  },
  {
    title: 'Publique e venda',
    text: 'Cole o link do vídeo, defina o preço e submeta à revisão. As vendas são pagas diretamente à sua conta verificada.',
  },
];

const STEPS_ADVERTISER = [
  {
    title: 'Descubra lojas',
    text: 'Explore o marketplace por categoria, país ou loja e consulte condições, preços e vídeos de apresentação.',
  },
  {
    title: 'Contrate diretamente',
    text: 'O pagamento da campanha é feito à loja, na conta de recepção verificada. A PUBLYX mantém o registo para auditoria.',
  },
  {
    title: 'Acompanhe a distribuição',
    text: 'Apenas anúncios aprovados e elegíveis entram na distribuição, com controlo de frequência e métricas observáveis.',
  },
];

export function Landing() {
  const [stores, setStores] = useState<StoreModel[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([api.listStores(), api.listAds()])
      .then(([storeRows, adRows]) => {
        if (!active) return;
        setStores(storeRows);
        setAds(adRows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featured = stores.slice(0, 3);
  const highlights = ads.slice(0, 4);

  return (
    <PublicLayout>
      <section className="bg-navy-950 text-white">
        <div className="container-page grid gap-10 py-14 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <Badge label="Marketplace de publicidade" tone="success" className="border-lime-500/40 bg-lime-500/10 text-lime-300" />
            <h1 className="mt-5 text-4xl font-extrabold leading-tight sm:text-5xl">
              Publicidade organizada,
              <span className="text-lime-400"> lojas independentes.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              A PUBLYX reúne lojas que vendem campanhas e anúncios. A plataforma define as regras, verifica o
              inventário e coordena a distribuição — com preços claros e métricas observáveis.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/mercado">
                <Button>
                  Explorar marketplace <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to={isAppRuntime ? '/app/criar-loja' : '/aplicativo'}>
                <Button variant="ghost" className="border border-white/30 text-white hover:bg-white/10">
                  {isAppRuntime ? 'Abrir uma loja' : 'Abrir uma loja no app'}
                </Button>
              </Link>
            </div>
            {isPublicSite && (
              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                Este site é informativo. Entrar, criar loja e gerir anúncios são operações do aplicativo.
              </p>
            )}
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Lojas ativas</dt>
                <dd className="mt-1 text-2xl font-bold">{loading ? '—' : stores.length}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Anúncios ativos</dt>
                <dd className="mt-1 text-2xl font-bold">{loading ? '—' : ads.length}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Assinatura de loja</dt>
                <dd className="mt-1 text-2xl font-bold">25 USD<span className="block text-xs font-normal text-slate-400">por semestre</span></dd>
              </div>
            </dl>
          </div>
          <div className="relative">
            {loading ? (
              <div className="flex h-64 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
                <Spinner label="A carregar destaques…" />
              </div>
            ) : (
              <div className="space-y-3">
                {highlights.slice(0, 2).map((ad) => (
                  <Link
                    key={ad.id}
                    to={`/anuncio/${ad.id}`}
                    className="group flex gap-4 rounded-xl border border-white/10 bg-white/5 p-3 transition hover:border-lime-400/40 hover:bg-white/10"
                  >
                    <div className="h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-navy-900">
                      <VideoThumbnail url={ad.video_url} alt={ad.title} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white group-hover:text-lime-300">{ad.title}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                        <Store className="h-3 w-3" /> {ad.store_name} · {ad.category}
                      </p>
                      <p className="mt-2 text-sm font-bold text-lime-400">{formatMoney(ad.price, ad.currency)}</p>
                    </div>
                  </Link>
                ))}
                <div className="rounded-xl border border-lime-400/30 bg-lime-400/10 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-lime-300">
                    <ShieldCheck className="h-4 w-4" /> Só entra na distribuição o que está aprovado
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Links incompatíveis são identificados como não reproduzíveis. Não prometemos que qualquer URL
                    funciona.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-navy-900">Lojas em destaque</h2>
            <p className="mt-1 text-sm text-slate-600">Cada loja gere a sua oferta, os seus clientes e as suas vendas.</p>
          </div>
          <Link to="/lojas" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-navy-950">
            Ver todas as lojas <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {loading ? (
          <Spinner />
        ) : featured.length === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
            Ainda não existem lojas ativas. A primeira loja aprovada aparece aqui.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((store) => (
              <Link
                key={store.id}
                to={`/loja/${store.slug}`}
                className="card group p-5 transition hover:border-navy-300 hover:shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-navy-900 text-lg font-bold text-lime-400">
                    {store.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy-900 group-hover:text-navy-700">{store.name}</p>
                    <p className="text-xs text-slate-500">{store.country}</p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">{store.description}</p>
                <p className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-500">
                  <BadgeCheck className="h-4 w-4 text-emerald-600" /> {store.active_ads} anúncios ativos
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="border-y border-slate-200 bg-white py-14">
        <div className="container-page">
          <h2 className="text-2xl font-bold text-navy-900">Como funciona</h2>
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-navy-700">
                <Building2 className="h-4 w-4" /> Para lojas
              </p>
              <ol className="mt-4 space-y-4">
                {STEPS_STORE.map((step, index) => (
                  <li key={step.title} className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-lime-400">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-navy-900">{step.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-navy-700">
                <ChartNoAxesCombined className="h-4 w-4" /> Para anunciantes
              </p>
              <ol className="mt-4 space-y-4">
                {STEPS_ADVERTISER.map((step, index) => (
                  <li key={step.title} className="flex gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime-500 text-sm font-bold text-navy-950">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-navy-900">{step.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <div className="grid gap-6 lg:grid-cols-3">
          {[
            {
              icon: <ShieldCheck className="h-5 w-5" />,
              title: 'Confiança verificável',
              text: 'Contas de recepção verificadas antes de uso. Ações administrativas ficam auditadas, com antes e depois.',
            },
            {
              icon: <Video className="h-5 w-5" />,
              title: 'Vídeo, sem upload',
              text: 'O anúncio é um link de vídeo. Validamos o formato e sinalizamos o que não é reproduzível.',
            },
            {
              icon: <ChartNoAxesCombined className="h-5 w-5" />,
              title: 'Métricas honestas',
              text: 'Mostramos apenas eventos observáveis: inícios, conclusões, abandono e reclamações.',
            },
          ].map((item) => (
            <div key={item.title} className="card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-lime-400">
                {item.icon}
              </span>
              <p className="mt-4 font-semibold text-navy-900">{item.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.text}</p>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
