import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Globe2,
  LogIn,
  ShieldCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import type { Ad, CompanyPartner, SiteMedia, SiteStat, SiteVideo, Store as StoreModel, SubscriptionPlan } from '../types';
import { api } from '../lib/api';
import { DEFAULT_COUNTRY, SUBSCRIPTION_FEE_USD, countryOption } from '../lib/config';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { usePricing } from '../lib/pricing';
import { isAppRuntime } from '../lib/runtime';
import { PublicLayout } from '../components/PublicLayout';
import { PlanCards } from '../components/PlanCards';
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
  const { format: formatLocalPrice } = usePricing();
  const [stores, setStores] = useState<StoreModel[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [media, setMedia] = useState<SiteMedia[]>(FALLBACK_MEDIA);
  const [stats, setStats] = useState<SiteStat[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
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
    api.plans()
      .then((planRows) => {
        if (active) setPlans(planRows);
      })
      .catch(() => {
        if (active) setPlans([]);
      });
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

  const subscriptionFeeUsd = (plans ?? []).length > 0
    ? Math.min(...(plans ?? []).map((plan) => plan.price_usd))
    : SUBSCRIPTION_FEE_USD;
  const localSubscription = formatLocalPrice(subscriptionFeeUsd);
  const fallbackStats = [
    { id: 'fallback-stores', label: t('landing.stats.stores'), value: loading ? '—' : String(stores.length), suffix: '' },
    { id: 'fallback-ads', label: t('landing.stats.ads'), value: loading ? '—' : String(ads.length), suffix: '' },
    { id: 'fallback-subscription', label: t('landing.stats.subscription'), value: localSubscription, suffix: t('landing.stats.perSemester') },
  ];
  const isSubscriptionStat = (row: SiteStat) =>
    /assinatura|subscription|abonnement|suscripci[oó]n/i.test(`${row.label_pt} ${row.label_en} ${row.label_fr}`) ||
    /USD/i.test(row.value);
  const displayStats = stats.length > 0
    ? stats.map((row) => ({
        id: row.id,
        label: lang === 'en' ? row.label_en || row.label_pt : lang === 'fr' ? row.label_fr || row.label_pt : row.label_pt,
        value: isSubscriptionStat(row) ? localSubscription : row.value,
        suffix: row.suffix,
      }))
    : fallbackStats;

  if (isAppRuntime) return <Navigate to="/app" replace />;
  if (user) return <Navigate to={user.isStaff ? '/admin' : '/app'} replace />;

  return (
    <PublicLayout wide>
      <section className="relative isolate overflow-hidden bg-navy-1000 text-white">
        <div className="pointer-events-none absolute inset-0 luxe-grid opacity-60" />
        <div className="pointer-events-none absolute -left-48 top-0 h-[540px] w-[540px] rounded-full bg-lime-400/10 blur-[150px]" />
        <div className="pointer-events-none absolute -right-24 top-1/4 h-[460px] w-[460px] rounded-full bg-champagne/10 blur-[150px]" />

        <div className="container-wide relative">
          <div className="grid gap-12 py-14 lg:grid-cols-[1.02fr_0.98fr] lg:items-stretch lg:gap-16 lg:py-20">
            <div className="flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[10px] font-semibold uppercase tracking-[0.3em]">
                  <span className="text-lime-300">TikTok CashPay</span>
                  <span className="text-white/20">/</span>
                  <span className="text-white/50">{t('landing.badge')}</span>
                </div>

                <h1 className="mt-8 max-w-[34rem] font-display text-[2.75rem] font-normal leading-[0.98] tracking-[-0.03em] text-white sm:text-[3.15rem] lg:text-[3.4rem]">
                  {t('landing.title1')}
                  <br />
                  <em className="font-normal italic text-lime-300">{t('landing.title2')}</em>
                </h1>

                <p className="mt-7 max-w-[32rem] text-[15px] leading-7 text-white/60">
                  {t('landing.subtitle')}
                </p>
              </div>

              <div className="mt-10">
                <div className="flex flex-wrap items-center gap-3">
                  <Link to="/entrar">
                    <Button className="rounded-full px-5 shadow-[0_18px_50px_-20px_rgba(198,242,78,0.8)]">
                      <LogIn className="h-4 w-4" /> {t('landing.ctaLogin')}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/registar">
                    <Button variant="ghost" className="rounded-full border border-white/10 px-5 text-white hover:bg-white/10">
                      <UserPlus className="h-4 w-4" /> {t('landing.ctaCreate')}
                    </Button>
                  </Link>
                  <Link
                    to="/mercado"
                    className="group inline-flex items-center gap-2 px-1 text-[13px] font-semibold text-white/60 transition hover:text-white"
                  >
                    {t('landing.ctaExplore')}
                    <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </div>

                <p className="mt-5 max-w-lg text-[11px] leading-5 text-white/30">{t('landing.siteNote')}</p>

                <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-lime-300" /> Contas verificadas
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <BadgeCheck className="h-3.5 w-3.5 text-champagne" /> Revisão humana
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Globe2 className="h-3.5 w-3.5 text-white/40" /> Multi-país
                  </span>
                </div>
              </div>
            </div>

            <div className="relative min-h-[420px] lg:min-h-[560px]">
              <div className="absolute inset-0 overflow-hidden rounded-[1.75rem] border border-white/10 bg-white/5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]">
                <img
                  src={hero.image_url}
                  alt=""
                  loading="eager"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050d18] via-[#050d18]/20 to-transparent" />
                <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5">
                  <span className="rounded-full border border-white/20 bg-black/20 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-white/70 backdrop-blur">
                    01 / Editorial
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-white/50">TikTok CashPay / 2026</span>
                </div>
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-md sm:p-5">
                    <p className="max-w-md text-[13px] leading-6 text-white/80">
                      {hero.subtitle || t('landing.heroCaption')}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {[(countryOption(DEFAULT_COUNTRY)?.flag ?? '') + ' GB · ' + DEFAULT_COUNTRY, 'Marketplace', 'TikTok CashPay'].map((label, index) => (
                        <span
                          key={label}
                          className={`rounded-full border px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                            index === 2
                              ? 'border-lime-400/50 text-lime-300'
                              : 'border-white/20 text-white/70'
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
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#0b1626] text-white">
        <div className="container-wide">
          <div className="grid grid-cols-2 gap-px bg-white/10 sm:grid-cols-4">
            {displayStats.map((stat) => (
              <div key={stat.id} className="min-w-0 bg-[#0b1626] px-4 py-6 sm:px-6">
                <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/40 sm:text-[10px]">
                  {stat.label}
                </p>
                <p className="mt-2 break-words font-display text-[1.65rem] leading-none text-white sm:text-[2rem]">
                  {stat.value}
                  {stat.suffix ? (
                    <span className="mt-1 block font-sans text-[10px] font-medium uppercase tracking-[0.14em] text-white/50 sm:ml-2 sm:mt-0 sm:inline">
                      {stat.suffix}
                    </span>
                  ) : null}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Reveal>
        <section className="bg-[#fbf8f1] py-14 sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Planos</Kicker>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-navy-950 sm:text-[2.5rem]">
                  Planos de loja na moeda do seu país.
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-slate-600">
                  O país indicado no registo define a moeda apresentada. O preço de referência da plataforma é convertido para a sua moeda.
                </p>
              </div>
              <Link to="/planos" className="inline-flex items-center gap-2 border-b border-navy-900/20 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-navy-900 transition hover:border-lime-500">
                Ver todos os planos <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-8">
              <PlanCards plans={plans ?? []} loading={plans === null} />
            </div>
          </div>
        </section>
      </Reveal>

      {video && (
        <section className="bg-navy-1000 py-14 text-white sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid gap-7 border-t border-white/10 pt-7 lg:grid-cols-[0.72fr_1.28fr] lg:gap-12">
              <div>
                <Kicker light>{t('landing.video.label')}</Kicker>
                <h2 className="mt-4 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                  {video.title || t('landing.video.title')}
                </h2>
                <p className="mt-3 max-w-sm text-[13px] leading-6 text-white/60">
                  {video.subtitle || t('landing.video.subtitle')}
                </p>
                <a
                  href={video.youtube_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 inline-flex items-center gap-2 border-b border-champagne/40 pb-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-champagne transition hover:border-lime-300 hover:text-lime-300"
                >
                  {t('landing.video.open')} <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                <YouTubeVideo video={video} />
              </div>
            </div>
            {video.autoplay && <p className="mt-3 text-[11px] text-white/30">{t('landing.video.note')}</p>}
          </div>
        </section>
      )}

      <Reveal>
        <section className="bg-ivory py-14 text-navy-950 sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Editorial</Kicker>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                  {t('landing.carousel.title')}
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-slate-600">{t('landing.carousel.subtitle')}</p>
              </div>
              {slides.length > 1 && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label="Anterior"
                    onClick={() => setSlide((value) => (value - 1 + slides.length) % slides.length)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-navy-900/20 text-navy-900 transition hover:bg-navy-900 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Seguinte"
                    onClick={() => setSlide((value) => (value + 1) % slides.length)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-navy-900/20 text-navy-900 transition hover:bg-navy-900 hover:text-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div
              className="mt-8 grid gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500/70 focus-visible:ring-offset-4 focus-visible:ring-offset-ivory lg:grid-cols-[1.55fr_0.45fr]"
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
              <Link to={current.link_url || '/mercado'} className="group relative block min-h-[360px] overflow-hidden rounded-[1.5rem] bg-navy-900">
                <img
                  src={current.image_url}
                  alt={current.title}
                  loading="eager"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8" aria-live="polite">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-champagne">TikTok CashPay / 0{slide + 1}</p>
                  <h3 className="mt-2 max-w-xl font-display text-[1.8rem] font-normal leading-tight text-white sm:text-[2.3rem]">
                    {current.title}
                  </h3>
                  <p className="mt-2 max-w-xl text-[13px] leading-6 text-white/70">{current.subtitle}</p>
                </div>
              </Link>

              <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
                {slides.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSlide(index)}
                    className={`group relative min-h-[96px] overflow-hidden rounded-xl text-left ring-1 transition ${
                      index === slide ? 'ring-lime-500' : 'ring-navy-900/10 hover:ring-navy-900/30'
                    }`}
                  >
                    <img src={item.image_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-80 transition group-hover:opacity-100" />
                    <div className="absolute inset-0 bg-black/40" />
                    <div className="relative flex h-full min-h-[96px] flex-col justify-between p-3">
                      <span className="font-display text-sm text-champagne">0{index + 1}</span>
                      <span className="line-clamp-2 text-[11px] font-semibold leading-snug text-white">{item.title}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-[#fbf8f1] py-14 sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Portfolio</Kicker>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-navy-950 sm:text-[2.5rem]">
                  {t('landing.featured.title')}
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-slate-600">{t('landing.featured.subtitle')}</p>
              </div>
              <Link to="/lojas" className="inline-flex items-center gap-2 border-b border-navy-900/20 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-navy-900 transition hover:border-lime-500">
                {t('landing.featured.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <Spinner />
            ) : featured.length === 0 ? (
              <p className="mt-8 border-y border-navy-900/10 py-8 text-[13px] text-slate-600">{t('landing.featured.empty')}</p>
            ) : (
              <div className="mt-8 grid gap-3">
                {featured.map((store, index) => (
                  <Link
                    key={store.id}
                    to={`/loja/${store.slug}`}
                    className="group grid gap-4 rounded-2xl border border-navy-900/10 bg-white/60 px-4 py-5 transition hover:border-navy-900/20 hover:bg-white sm:grid-cols-[44px_1fr_auto] sm:items-center"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-950 font-display text-xl text-champagne">
                      {store.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <p className="text-[15px] font-semibold text-navy-950 group-hover:text-navy-700">{store.name}</p>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{store.country}</p>
                      </div>
                      <p className="mt-1 line-clamp-2 max-w-2xl text-[13px] leading-6 text-slate-600">{store.description}</p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-slate-500 sm:flex-col sm:items-end sm:gap-1">
                      <span className="font-display text-sm text-slate-400">0{index + 1}</span>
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
          <section className="border-y border-navy-900/10 bg-white py-14 sm:py-20">
            <div className="container-wide">
              <Kicker>{t('landing.partners.label')}</Kicker>
              <h2 className="mt-3 max-w-3xl font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-navy-950 sm:text-[2.5rem]">
                {t('landing.partners.title')}
              </h2>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {partners.map((partner) => (
                  <a
                    key={partner.id}
                    href={partner.website || undefined}
                    target={partner.website ? '_blank' : undefined}
                    rel={partner.website ? 'noreferrer' : undefined}
                    className="flex min-h-[136px] flex-col justify-between rounded-2xl border border-navy-900/10 p-4 transition hover:border-navy-900/25 hover:bg-ivory"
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
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-950 font-display text-sm text-champagne">
                          {partner.name.slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-navy-950">{partner.name}</p>
                        {partner.partnership_type && (
                          <p className="truncate text-[10px] uppercase tracking-[0.1em] text-slate-500">{partner.partnership_type}</p>
                        )}
                      </div>
                    </div>
                    {partner.description && (
                      <p className="mt-3 line-clamp-2 text-[12px] leading-5 text-slate-600">{partner.description}</p>
                    )}
                  </a>
                ))}
              </div>
            </div>
          </section>
        </Reveal>
      )}

      <Reveal>
        <section className="relative overflow-hidden bg-navy-1000 py-14 text-white sm:py-20">
          <div className="pointer-events-none absolute inset-0 luxe-grid opacity-40" />
          <div className="container-wide relative">
            <div className="flex flex-wrap items-end justify-between gap-5 border-b border-white/10 pb-7">
              <div>
                <Kicker light>Protocolo</Kicker>
                <h2 className="mt-3 max-w-2xl font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                  {t('landing.how.title')}
                </h2>
              </div>
              <p className="max-w-xs text-[12px] leading-5 text-white/60">Uma operação clara, do primeiro contacto à confirmação da venda.</p>
            </div>

            <div className="mt-10 grid gap-12 lg:grid-cols-2">
              {[
                { label: t('landing.stores.label'), icon: <Building2 className="h-4 w-4" />, prefix: 'store' },
                { label: t('landing.advertisers.label'), icon: <ChartNoAxesCombined className="h-4 w-4" />, prefix: 'adv' },
              ].map((column) => (
                <div key={column.prefix}>
                  <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-champagne">
                    {column.icon} {column.label}
                  </p>
                  <ol className="mt-5 border-t border-white/10">
                    {STEPS.map((step) => (
                      <li key={step} className="grid gap-4 border-b border-white/10 py-5 sm:grid-cols-[42px_1fr]">
                        <span className="font-display text-xl text-champagne/80">0{step}</span>
                        <div>
                          <p className="text-[13px] font-semibold text-white">{t(`landing.steps.${column.prefix}.${step}.title`)}</p>
                          <p className="mt-1 max-w-md text-[12px] leading-5 text-white/60">{t(`landing.steps.${column.prefix}.${step}.text`)}</p>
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
        <section className="border-t border-navy-900/10 bg-ivory py-14 sm:py-20">
          <div className="container-wide grid gap-8 sm:grid-cols-3">
            {[
              { icon: <ShieldCheck className="h-5 w-5" />, title: t('landing.trust.1.title'), text: t('landing.trust.1.text') },
              { icon: <Video className="h-5 w-5" />, title: t('landing.trust.2.title'), text: t('landing.trust.2.text') },
              { icon: <ChartNoAxesCombined className="h-5 w-5" />, title: t('landing.trust.3.title'), text: t('landing.trust.3.text') },
            ].map((item) => (
              <div key={item.title} className="border-t border-navy-900/15 pt-5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-navy-900/15 text-navy-800">
                  {item.icon}
                </span>
                <p className="mt-4 text-[13px] font-semibold text-navy-950">{item.title}</p>
                <p className="mt-1 text-[12px] leading-5 text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>
    </PublicLayout>
  );
}

function Kicker({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`text-[10px] font-semibold uppercase tracking-[0.28em] ${light ? 'text-white/40' : 'text-slate-500'}`}>
      {children}
    </p>
  );
}
