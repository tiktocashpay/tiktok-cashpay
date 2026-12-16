import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  LogIn,
  ShieldCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import type { Ad, CompanyPartner, SiteMedia, SiteStat, SiteVideo, Store as StoreModel } from '../types';
import { api } from '../lib/api';
import { DEFAULT_COUNTRY } from '../lib/config';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { isAppRuntime } from '../lib/runtime';
import { PublicLayout } from '../components/PublicLayout';
import { Reveal } from '../components/Motion';
import { YouTubeVideo } from '../components/YouTubeVideo';
import { Button, Spinner } from '../components/ui';

const FALLBACK_MEDIA: SiteMedia[] = [
  {
    id: 'fallback-hero',
    slot: 'hero',
    title: 'Publicidade que faz a loja crescer.',
    subtitle: 'Lojas independentes, campanhas reais e distribuição com critério.',
    image_url: '/media/hero-market.jpg',
    link_url: '/mercado',
    sort_order: 0,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fallback-slide-1',
    slot: 'carousel',
    title: 'Uma montra, muitas histórias.',
    subtitle: 'Lojas que constroem clientes todos os dias.',
    image_url: '/media/carousel-storefront.jpg',
    link_url: '/lojas',
    sort_order: 1,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fallback-slide-2',
    slot: 'carousel',
    title: 'O pagamento também é parte da experiência.',
    subtitle: 'Confirmação clara, conta verificada e registo para auditoria.',
    image_url: '/media/carousel-payment.jpg',
    link_url: '/como-funciona',
    sort_order: 2,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fallback-slide-3',
    slot: 'carousel',
    title: 'Produto, pessoas e proximidade.',
    subtitle: 'A distribuição certa para quem já está pronto para comprar.',
    image_url: '/media/carousel-retail.jpg',
    link_url: '/mercado',
    sort_order: 3,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
];

const STEPS = ['1', '2', '3'] as const;

export function Landing() {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [stores, setStores] = useState<StoreModel[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [media, setMedia] = useState<SiteMedia[]>(FALLBACK_MEDIA);
  const [stats, setStats] = useState<SiteStat[]>([]);
  const [video, setVideo] = useState<SiteVideo | null>(null);
  const [partners, setPartners] = useState<CompanyPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([api.listStores(), api.listAds(), api.listSiteMedia()])
      .then(([storeRows, adRows, mediaRows]) => {
        if (!active) return;
        setStores(storeRows);
        setAds(adRows);
        if (mediaRows.length > 0) setMedia(mediaRows);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    api.listSiteStats()
      .then((statRows) => {
        if (active) setStats(statRows);
      })
      .catch(() => undefined);
    api.listSiteVideos()
      .then((videoRows) => {
        if (active) setVideo(videoRows[0] ?? null);
      })
      .catch(() => undefined);
    api.companyPartners()
      .then((rows) => {
        if (active) setPartners(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const hero = useMemo(() => media.find((row) => row.slot === 'hero') ?? FALLBACK_MEDIA[0], [media]);
  const slides = useMemo(() => {
    const rows = media.filter((row) => row.slot === 'carousel');
    return rows.length > 0 ? rows : FALLBACK_MEDIA.filter((row) => row.slot === 'carousel');
  }, [media]);
  const current = slides[slide % slides.length];

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => setSlide((value) => (value + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const featured = stores.slice(0, 3);

  const fallbackStats = [
    { id: 'fallback-stores', label: t('landing.stats.stores'), value: loading ? '—' : String(stores.length), suffix: '' },
    { id: 'fallback-ads', label: t('landing.stats.ads'), value: loading ? '—' : String(ads.length), suffix: '' },
    { id: 'fallback-subscription', label: t('landing.stats.subscription'), value: '25 USD+', suffix: t('landing.stats.perSemester') },
  ];
  const displayStats = stats.length > 0
    ? stats.map((row) => ({
        id: row.id,
        label: lang === 'en' ? row.label_en || row.label_pt : lang === 'fr' ? row.label_fr || row.label_pt : row.label_pt,
        value: row.value,
        suffix: row.suffix,
      }))
    : fallbackStats;

  if (isAppRuntime) return <Navigate to="/app" replace />;
  if (user) return <Navigate to={user.isStaff ? '/admin' : '/app'} replace />;

  return (
    <PublicLayout wide>
      <section className="bg-navy-1000 text-white">
        <div className="container-wide">
          <div className="grid min-h-[600px] gap-0 lg:grid-cols-[1.02fr_0.98fr]">
            <div className="flex flex-col justify-between py-12 lg:py-16 lg:pr-14">
              <div>
                <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                  <span className="h-px w-8 bg-lime-400" />
                  {t('landing.badge')}
                </div>
                <h1 className="mt-7 max-w-2xl text-[2.1rem] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem] lg:text-[3rem]">
                  {t('landing.title1')}
                  <br />
                  <span className="text-lime-300">{t('landing.title2')}</span>
                </h1>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                  {t('landing.subtitle')}
                </p>
              </div>

              <div className="mt-12 border-t border-white/15 pt-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Link to="/entrar">
                    <Button>
                      <LogIn className="h-4 w-4" /> {t('landing.ctaLogin')}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/registar">
                    <Button variant="ghost" className="border border-white/25 text-white hover:bg-white/10">
                      <UserPlus className="h-4 w-4" /> {t('landing.ctaCreate')}
                    </Button>
                  </Link>
                  <Link
                    to="/mercado"
                    className="text-sm font-semibold text-slate-300 underline decoration-white/30 underline-offset-4 hover:text-white"
                  >
                    {t('landing.ctaExplore')}
                  </Link>
                </div>
                <p className="mt-4 max-w-lg text-xs leading-relaxed text-slate-400">{t('landing.siteNote')}</p>
              </div>
            </div>

            <div className="relative min-h-[380px] overflow-hidden lg:min-h-full">
              <img src={hero.image_url} alt="" loading="eager" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#08111f] via-[#08111f]/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 lg:p-10">
                <p className="max-w-md text-sm leading-relaxed text-white/90">
                  {hero.subtitle || t('landing.heroCaption')}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {[DEFAULT_COUNTRY, 'Marketplace', 'PUBLYX'].map((label, index) => (
                    <span
                      key={label}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${
                        index === 2
                          ? 'border-lime-400/50 text-lime-300'
                          : 'border-white/25 text-white/80'
                      }`}
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-navy-950 text-white">
        <div className="container-wide">
          <div className="grid grid-cols-2 gap-px bg-white/10 sm:grid-cols-4">
            {displayStats.map((stat, index) => (
              <div
                key={stat.id}
                className={`min-w-0 bg-navy-950 px-4 py-5 sm:px-6 sm:py-6 ${
                  index % 2 === 0 ? 'sm:pl-0' : ''
                } ${index === displayStats.length - 1 ? 'sm:pr-0' : ''}`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 sm:text-[11px] sm:tracking-[0.18em]">
                  {stat.label}
                </p>
                <p className="mt-2 break-words text-2xl font-semibold sm:text-3xl">
                  {stat.value}
                  {stat.suffix ? (
                    <span className="mt-1 block text-xs font-normal text-slate-400 sm:ml-2 sm:mt-0 sm:inline sm:text-sm">
                      {stat.suffix}
                    </span>
                  ) : null}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {video && (
        <section className="bg-navy-1000 py-12 text-white sm:py-16">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-6">
              <div>
                <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                  <span className="h-px w-8 bg-lime-400" />
                  {t('landing.video.label')}
                </div>
                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
                  {video.title || t('landing.video.title')}
                </h2>
                <p className="mt-1 max-w-xl text-sm text-slate-400">
                  {video.subtitle || t('landing.video.subtitle')}
                </p>
              </div>
              <a
                href={video.youtube_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-semibold text-slate-300 underline decoration-white/30 underline-offset-4 hover:text-white"
              >
                {t('landing.video.open')} <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
            <div className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-black shadow-2xl">
              <YouTubeVideo video={video} />
            </div>
            {video.autoplay && <p className="mt-3 text-xs text-slate-500">{t('landing.video.note')}</p>}
          </div>
        </section>
      )}

      <Reveal>
      <section className="bg-navy-1000 py-12 text-white sm:py-16">
        <div className="container-wide">
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-6">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{t('landing.carousel.title')}</h2>
              <p className="mt-1 text-sm text-slate-400">{t('landing.carousel.subtitle')}</p>
            </div>
            {slides.length > 1 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-label="Anterior"
                  onClick={() => setSlide((value) => (value - 1 + slides.length) % slides.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Seguinte"
                  onClick={() => setSlide((value) => (value + 1) % slides.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div
            className="mt-6 grid gap-5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400/70 focus-visible:ring-offset-4 focus-visible:ring-offset-navy-1000 lg:grid-cols-[1.55fr_0.45fr]"
            role="region"
            aria-label={t('landing.carousel.title')}
            tabIndex={0}
            onKeyDown={(event) => {
              if (slides.length < 2) return;
              if (event.key === 'ArrowLeft') {
                event.preventDefault();
                setSlide((value) => (value - 1 + slides.length) % slides.length);
              }
              if (event.key === 'ArrowRight') {
                event.preventDefault();
                setSlide((value) => (value + 1) % slides.length);
              }
            }}
          >
            <Link to={current.link_url || '/mercado'} className="group relative block min-h-[320px] overflow-hidden bg-white/5">
              <img
                src={current.image_url}
                alt={current.title}
                loading="eager"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8" aria-live="polite">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-lime-300">PUBLYX / 0{slide + 1}</p>
                <h3 className="mt-2 max-w-xl text-2xl font-semibold leading-tight sm:text-3xl">{current.title}</h3>
                <p className="mt-2 max-w-xl text-sm text-white/75">{current.subtitle}</p>
              </div>
            </Link>

            <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
              {slides.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSlide(index)}
                  className={`group relative min-h-[92px] overflow-hidden text-left ring-1 transition ${
                    index === slide ? 'ring-lime-400' : 'ring-white/10 hover:ring-white/30'
                  }`}
                >
                  <img src={item.image_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-70 transition group-hover:opacity-90" />
                  <div className="absolute inset-0 bg-black/35" />
                  <div className="relative flex h-full min-h-[92px] flex-col justify-between p-3">
                    <span className="text-[10px] font-semibold text-white/70">0{index + 1}</span>
                    <span className="line-clamp-2 text-xs font-semibold leading-snug text-white">{item.title}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      </Reveal>

      <Reveal>
      <section className="bg-cream py-14 sm:py-20">
        <div className="container-wide">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-navy-900 sm:text-3xl">{t('landing.featured.title')}</h2>
              <p className="mt-1 text-sm text-slate-600">{t('landing.featured.subtitle')}</p>
            </div>
            <Link to="/lojas" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-900 hover:text-navy-700">
              {t('landing.featured.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <Spinner />
          ) : featured.length === 0 ? (
            <p className="mt-8 border-y border-slate-300 py-8 text-sm text-slate-600">{t('landing.featured.empty')}</p>
          ) : (
            <div className="mt-6 divide-y divide-slate-300 border-y border-slate-300">
              {featured.map((store, index) => (
                <Link
                  key={store.id}
                  to={`/loja/${store.slug}`}
                  className="group grid gap-4 py-6 sm:grid-cols-[52px_1fr_auto] sm:items-center"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-900 text-lg font-semibold text-lime-300">
                    {store.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <p className="text-lg font-semibold text-navy-900 group-hover:text-navy-700">{store.name}</p>
                      <p className="text-xs uppercase tracking-wide text-slate-500">{store.country}</p>
                    </div>
                    <p className="mt-1 line-clamp-2 max-w-2xl text-sm leading-relaxed text-slate-600">{store.description}</p>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500 sm:flex-col sm:items-end sm:gap-1">
                    <span className="font-mono text-slate-500">0{index + 1}</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                      <BadgeCheck className="h-4 w-4 text-emerald-600" /> {store.active_ads} anúncios
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
      </Reveal>

      {partners.length > 0 && (
        <Reveal>
          <section className="border-y border-slate-200 bg-white py-12 sm:py-16">
            <div className="container-wide">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {t('landing.partners.label')}
              </p>
              <h2 className="mt-2 max-w-3xl text-2xl font-semibold tracking-[-0.02em] text-navy-900 sm:text-3xl">
                {t('landing.partners.title')}
              </h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {partners.map((partner) => (
                  <a
                    key={partner.id}
                    href={partner.website || undefined}
                    target={partner.website ? '_blank' : undefined}
                    rel={partner.website ? 'noreferrer' : undefined}
                    className="flex min-h-[132px] flex-col justify-between rounded-2xl border border-slate-200 p-4 transition hover:border-navy-300 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3">
                      {partner.logo_url ? (
                        <img
                          src={partner.logo_url}
                          alt={partner.name}
                          loading="lazy"
                          className="h-10 w-10 rounded-lg object-contain"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-sm font-bold text-lime-300">
                          {partner.name.slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-navy-900">{partner.name}</p>
                        {partner.partnership_type && (
                          <p className="truncate text-xs text-slate-500">{partner.partnership_type}</p>
                        )}
                      </div>
                    </div>
                    {partner.description && (
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">{partner.description}</p>
                    )}
                  </a>
                ))}
              </div>
            </div>
          </section>
        </Reveal>
      )}

      <Reveal>
      <section className="bg-white py-14 sm:py-20">
        <div className="container-wide">
          <h2 className="max-w-3xl text-2xl font-semibold tracking-[-0.02em] text-navy-900 sm:text-4xl">{t('landing.how.title')}</h2>
          <div className="mt-10 grid gap-12 lg:grid-cols-2">
            {[
              { label: t('landing.stores.label'), icon: <Building2 className="h-4 w-4" />, prefix: 'store' },
              { label: t('landing.advertisers.label'), icon: <ChartNoAxesCombined className="h-4 w-4" />, prefix: 'adv' },
            ].map((column) => (
              <div key={column.prefix}>
                <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-navy-700">
                  {column.icon} {column.label}
                </p>
                <ol className="mt-5 border-t border-slate-200">
                  {STEPS.map((step) => (
                    <li key={step} className="grid gap-4 border-b border-slate-200 py-5 sm:grid-cols-[42px_1fr]">
                      <span className="font-mono text-sm text-slate-500">0{step}</span>
                      <div>
                        <p className="font-semibold text-navy-900">{t(`landing.steps.${column.prefix}.${step}.title`)}</p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{t(`landing.steps.${column.prefix}.${step}.text`)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>
      </Reveal>

      <Reveal>
      <section className="border-t border-slate-200 bg-cream py-12 sm:py-16">
        <div className="container-wide grid gap-8 sm:grid-cols-3">
          {[
            { icon: <ShieldCheck className="h-5 w-5" />, title: t('landing.trust.1.title'), text: t('landing.trust.1.text') },
            { icon: <Video className="h-5 w-5" />, title: t('landing.trust.2.title'), text: t('landing.trust.2.text') },
            { icon: <ChartNoAxesCombined className="h-5 w-5" />, title: t('landing.trust.3.title'), text: t('landing.trust.3.text') },
          ].map((item) => (
            <div key={item.title} className="border-t border-navy-900/20 pt-5">
              <span className="text-navy-800">{item.icon}</span>
              <p className="mt-4 font-semibold text-navy-900">{item.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.text}</p>
            </div>
          ))}
        </div>
      </section>
      </Reveal>
    </PublicLayout>
  );
}
