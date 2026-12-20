import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Building2,
  ChartNoAxesCombined,
  ChevronLeft,
  Eye,
  Landmark,
  ChevronRight,
  Globe2,
  Heart,
  LogIn,
  MessageCircle,
  Music2,
  ShieldCheck,
  Share2,
  UserPlus,
  Wallet,
  Video,
} from 'lucide-react';
import type { Ad, AdPackage, CompanyPartner, PublicPlatformTerms, SiteMedia, SiteStat, SiteVideo, Store as StoreModel, StorePackageOffer, SubscriptionPlan } from '../types';
import { api } from '../lib/api';
import { SUBSCRIPTION_FEE_USD } from '../lib/config';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { usePricing } from '../lib/pricing';
import { isAppRuntime } from '../lib/runtime';
import { buildPublicPackageOffers } from '../lib/publicOffers';
import { responsiveImage } from '../lib/images';
import { publicAsset } from '../lib/assets';
import { parseVideoUrl } from '../lib/validation';
import { PublicLayout } from '../components/PublicLayout';
import { PlanCards } from '../components/PlanCards';
import { PublicPackageTable } from '../components/PublicPackageTable';
import { PublicCatalogTable } from '../components/PublicCatalogTable';
import { Reveal } from '../components/Motion';
import { VideoEmbed } from '../components/VideoEmbed';
import { OfficialAppButton } from '../components/OfficialAppButton';
import { Button, Spinner } from '../components/ui';

const FALLBACK_MEDIA: SiteMedia[] = [
  {
    id: 'fallback-hero',
    slot: 'hero',
    title: 'Publicidade que faz o participante crescer.',
    subtitle: 'Participantes, lojas e empresas, com regras claras e distribuição auditada.',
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
  const [packages, setPackages] = useState<AdPackage[]>([]);
  const [offerRows, setOfferRows] = useState<StorePackageOffer[]>([]);
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [videos, setVideos] = useState<SiteVideo[]>([]);
  const [partners, setPartners] = useState<CompanyPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [slide, setSlide] = useState(0);
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);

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
        if (active) setVideos(videoRows);
      })
      .catch(() => undefined);
    api.companyPartners()
      .then((rows) => {
        if (active) setPartners(rows);
      })
      .catch(() => undefined);
    Promise.all([api.packages(), api.publicPackageOffers(), api.publicPlatformTerms()])
      .then(([packageRows, offerRows, termRows]) => {
        if (!active) return;
        setPackages(packageRows);
        setOfferRows(offerRows);
        setTerms(termRows);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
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
  const heroVideo = videos.find((row) => parseVideoUrl(row.youtube_url)?.provider === 'file') ?? null;
  const heroVideoUrl = heroVideo?.youtube_url ?? null;
  const sectionVideo = videos.find((row) => row.id !== heroVideo?.id) ?? videos[0] ?? null;
  const heroImage = responsiveImage(hero.image_url, '(min-width: 1024px) 336px, 300px');

  useEffect(() => {
    setHeroVideoFailed(false);
  }, [heroVideoUrl]);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => setSlide((value) => (value + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const featured = stores.slice(0, 3);
  const packageOffers = useMemo(
    () => buildPublicPackageOffers(stores, packages, offerRows),
    [stores, packages, offerRows],
  );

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
      <section className="site-hero relative isolate overflow-hidden text-white">
        <div className="site-grid pointer-events-none absolute inset-0 opacity-70" />
        <div className="pointer-events-none absolute -left-44 top-0 h-[560px] w-[560px] rounded-full bg-[#25f4ee]/10 blur-[150px]" />
        <div className="pointer-events-none absolute -right-32 top-1/3 h-[520px] w-[520px] rounded-full bg-[#fe2c55]/15 blur-[160px]" />

        <div className="container-wide relative">
          <div className="grid gap-12 py-12 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16 lg:py-20">
            <div className="flex flex-col justify-center">
              <div className="inline-flex w-fit flex-wrap items-center gap-2.5 rounded-full border border-white/12 bg-[#fffcf7]/[0.045] px-3 py-1.5 backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#25f4ee] opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#25f4ee]" />
                </span>
                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white/75">LIVE</span>
                <span className="h-3 w-px bg-white/15" />
                <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/35">{t('landing.badge')}</span>
              </div>

              <h1 className="mt-8 max-w-[35rem] font-display text-[2.9rem] font-normal leading-[0.94] tracking-[-0.035em] text-white sm:text-[3.5rem] lg:text-[4rem]">
                {t('landing.title1')}
                <br />
                <em className="site-gradient-text font-normal italic">{t('landing.title2')}</em>
              </h1>

              <p className="mt-7 max-w-[32rem] text-[15px] leading-7 text-white/60">
                {t('landing.subtitle')}
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link to="/entrar">
                  <Button className="site-cta rounded-full px-5 text-white">
                    <LogIn className="h-4 w-4" /> {t('landing.ctaLogin')}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/registar">
                  <Button variant="ghost" className="site-ghost rounded-full px-5 text-white">
                    <UserPlus className="h-4 w-4" /> {t('landing.ctaCreate')}
                  </Button>
                </Link>
                <OfficialAppButton dark className="rounded-full px-5" />
                <Link
                  to="/mercado"
                  className="group inline-flex items-center gap-2 px-1 text-[13px] font-semibold text-white/60 transition hover:text-white"
                >
                  {t('landing.ctaExplore')}
                  <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>

              <p className="mt-5 max-w-lg text-[11px] leading-5 text-white/30">{t('landing.siteNote')}</p>

              <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#25f4ee]" /> Contas verificadas
                </span>
                <span className="inline-flex items-center gap-2">
                  <BadgeCheck className="h-3.5 w-3.5 text-[#fe2c55]" /> Revisão humana
                </span>
                <span className="inline-flex items-center gap-2">
                  <Globe2 className="h-3.5 w-3.5 text-white/40" /> Multi-país
                </span>
                <span className="inline-flex items-center gap-2">
                  <Video className="h-3.5 w-3.5 text-white/40" /> Vídeos: MP4 e TikTok
                </span>
              </div>
            </div>

            <div className="relative flex min-h-[540px] items-center justify-center lg:min-h-[640px]">
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fe2c55]/20 blur-[100px]" />
              <div className="pointer-events-none absolute left-10 top-16 h-[260px] w-[260px] rounded-full bg-[#25f4ee]/20 blur-[90px]" />

              <div className="absolute left-2 top-16 hidden h-[410px] w-[205px] -rotate-[10deg] overflow-hidden rounded-[2rem] border border-white/10 opacity-45 blur-[1px] sm:block">
                <img {...responsiveImage(slides[1]?.image_url ?? hero.image_url, '205px')} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                <div className="absolute inset-0 bg-black/50" />
              </div>
              <div className="absolute right-1 bottom-14 hidden h-[430px] w-[215px] rotate-[9deg] overflow-hidden rounded-[2rem] border border-white/10 opacity-35 blur-[1px] sm:block">
                <img {...responsiveImage(slides[2]?.image_url ?? hero.image_url, '215px')} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                <div className="absolute inset-0 bg-black/55" />
              </div>

              <div className="relative z-10 w-[300px] sm:w-[336px]">
                <div className="site-phone-frame rounded-[2.5rem] p-2">
                  <Link
                    to="/entrar"
                    aria-label="Entrar na TikTok CashPay"
                    className="site-phone-screen relative block aspect-[9/16] overflow-hidden rounded-[2rem]"
                  >
                    {heroVideoUrl && !heroVideoFailed ? (
                      <video
                        src={heroVideoUrl}
                        poster={publicAsset(hero.image_url)}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="auto"
                        onError={() => setHeroVideoFailed(true)}
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                        aria-hidden="true"
                      />
                    ) : (
                      <img
                        {...heroImage}
                        alt=""
                        loading="eager"
                        fetchPriority="high"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/10 to-[#050507]/30" />

                    <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/30 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-white/85 backdrop-blur">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#fe2c55]" /> Para ti
                      </span>
                      <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-white/45">Cashtag / 01</span>
                    </div>

                    <div className="absolute bottom-28 right-3 flex flex-col items-center gap-3" aria-hidden="true">
                      {[
                        { icon: <Heart className="h-4 w-4" />, label: 'Guardar' },
                        { icon: <MessageCircle className="h-4 w-4" />, label: 'Falar' },
                        { icon: <Bookmark className="h-4 w-4" />, label: 'Marcar' },
                        { icon: <Share2 className="h-4 w-4" />, label: 'Partilhar' },
                      ].map((item) => (
                        <span key={item.label} className="flex flex-col items-center gap-1">
                          <span className="site-rail-icon">{item.icon}</span>
                          <span className="text-[7px] font-semibold uppercase tracking-[0.08em] text-white/55">{item.label}</span>
                        </span>
                      ))}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-4">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#fffcf7]/10 text-[10px] font-bold text-white">
                          T
                        </span>
                        <span className="text-[12px] font-bold text-white">@tiktokcashpay</span>
                        <BadgeCheck className="h-3.5 w-3.5 text-[#25f4ee]" />
                      </div>
                      <p className="mt-3 line-clamp-2 font-display text-[1.45rem] leading-[1.08] text-white">
                        {hero.title || t('landing.heroCaption')}
                      </p>
                      <p className="mt-2 line-clamp-2 text-[10px] leading-4 text-white/65">
                        {hero.subtitle || t('landing.heroCaption')}
                      </p>
                      <div className="mt-3 flex items-center gap-2 text-[9px] text-white/55">
                        <Music2 className="h-3 w-3 text-[#25f4ee]" />
                        <span className="truncate">som original — TikTok CashPay</span>
                      </div>
                      <div className="mt-3 h-0.5 overflow-hidden rounded-full bg-[#fffcf7]/20">
                        <span className="block h-full w-2/3 rounded-full bg-gradient-to-r from-[#25f4ee] to-[#fe2c55]" />
                      </div>
                    </div>
                  </Link>
                </div>

              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#08080c] text-white">
        <div className="container-wide">
          <div className="grid grid-cols-2 gap-px bg-[#fffcf7]/10 sm:grid-cols-4">
            {displayStats.map((stat) => (
              <div key={stat.id} className="site-stat min-w-0 px-4 sm:px-6">
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-white/35 sm:text-[10px]">
                  {stat.label}
                </p>
                <p className="mt-3 break-words font-display text-[1.7rem] leading-none text-white sm:text-[2.1rem]">
                  {stat.value}
                  {stat.suffix ? (
                    <span className="mt-1 block font-sans text-[10px] font-medium uppercase tracking-[0.14em] text-white/45 sm:ml-2 sm:mt-0 sm:inline">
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
        <section className="bg-[#fffcf7] py-14 sm:py-20">
          <div className="container-wide">
            <div className="max-w-3xl">
              <Kicker>{t('landing.user.kicker')}</Kicker>
              <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                {t('landing.user.title')}
              </h2>
              <p className="mt-3 text-[14px] leading-7 text-[#52525b]">{t('landing.user.lead')}</p>
            </div>
            <div className="mt-8 grid gap-3 md:grid-cols-3">
              {[
                { icon: <Eye className="h-5 w-5" />, title: t('landing.user.card1.title'), text: t('landing.user.card1.text'), to: '/ver' },
                { icon: <Wallet className="h-5 w-5" />, title: t('landing.user.card2.title'), text: t('landing.user.card2.text'), to: '/tabelas' },
                { icon: <Landmark className="h-5 w-5" />, title: t('landing.user.card3.title'), text: t('landing.user.card3.text'), to: '/transparencia' },
              ].map((item) => (
                <Link key={item.title} to={item.to} className="group rounded-2xl border border-black/10 bg-[#f3eee5] p-5 transition hover:border-[#fe2c55]/40 hover:bg-[#fffcf7]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#08080c] text-[#25f4ee]">{item.icon}</span>
                  <h3 className="mt-4 text-[15px] font-semibold text-[#08080c]">{item.title}</h3>
                  <p className="mt-2 text-[12px] leading-6 text-[#52525b]">{item.text}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#fe2c55]">
                    {t('landing.user.cardCta')} <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to="/transparencia" className="site-cta inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold">
                {t('landing.user.cta')} <ArrowRight className="h-4 w-4" />
              </Link>
              <span className="max-w-xl text-[11px] leading-5 text-[#71717a]">{t('landing.user.note')}</span>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="border-y border-black/10 bg-[#08080c] py-14 text-white sm:py-20">
          <div className="container-wide">
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
              <div>
                <Kicker light>O modelo</Kicker>
                <h2 className="mt-3 max-w-xl font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                  O dinheiro entra primeiro. Depois é dividido.
                </h2>
                <p className="mt-3 max-w-lg text-[13px] leading-6 text-white/60">
                  O anunciante paga à empresa antes de a campanha começar. A receita é repartida em três cofres.
                  O participante recebe do cofre de participantes; a loja parceira recebe a sua comissão no cofre de lucro.
                </p>
              </div>
              <div className="grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3">
                {[
                  { label: 'Imposto', value: terms?.company_vault_tax_pct ?? 20, text: 'Reservado para obrigações fiscais.' },
                  { label: 'Participantes', value: terms?.company_vault_participants_pct ?? 60, text: 'É daqui que saem os pagamentos das tarefas.' },
                  { label: 'Lucro', value: terms?.company_vault_profit_pct ?? 20, text: 'Inclui a comissão da loja parceira.' },
                ].map((item) => (
                  <div key={item.label} className="bg-[#08080c] p-5">
                    <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/35">{item.label}</p>
                    <p className="mt-3 font-display text-[2.2rem] leading-none text-white">{item.value}%</p>
                    <p className="mt-2 text-[11px] leading-5 text-white/50">{item.text}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-6 grid gap-3 text-[12px] leading-6 text-white/60 sm:grid-cols-3">
              <p><span className="font-semibold text-white">Entrada grátis.</span> Ver anúncios não custa nada. O pacote semanal ou mensal é opcional.</p>
              <p><span className="font-semibold text-white">Tarefa com prova.</span> Ver, partilhar ou publicar. Partilha e publicação só contam com prova validada.</p>
              <p><span className="font-semibold text-white">Sem anúncios, sem ganho.</span> Sem orçamento de anunciantes não há tarefas nem pagamentos.</p>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-[#f3eee5] py-14 sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Planos</Kicker>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                  Planos de loja na moeda do seu país.
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-[#52525b]">
                  O país indicado no registo define a moeda apresentada. O preço de referência da plataforma é convertido para a sua moeda.
                </p>
              </div>
              <Link to="/planos" className="inline-flex items-center gap-2 border-b border-black/15 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#08080c] transition hover:border-[#fe2c55]">
                Ver todos os planos <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-8">
              <PlanCards plans={plans ?? []} loading={plans === null} theme="site" />
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-[#fffcf7] py-14 sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Tabelas</Kicker>
                <h2 className="mt-3 max-w-2xl font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                  Anúncios à venda, valores a receber e prazos.
                </h2>
                <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#52525b]">
                  Compare o preço de cada pacote, a parte que fica para a loja, a recompensa total e a duração da
                  campanha. Os valores vêm diretamente das ofertas ativas.
                </p>
              </div>
              <Link to="/tabelas" className="inline-flex items-center gap-2 border-b border-black/15 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#08080c] transition hover:border-[#fe2c55]">
                Ver tabelas completas <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-8">
              <PublicPackageTable offers={packageOffers} loading={loading || catalogLoading} limit={4} rewardPerViewUsd={terms?.reward_per_complete_usd} />
            </div>

            {!catalogLoading && packageOffers.length === 0 && packages.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">
                  Catálogo base — preços de referência enquanto não há ofertas de lojas
                </p>
                <PublicCatalogTable packages={packages} limit={4} rewardPerViewUsd={terms?.reward_per_complete_usd} />
              </div>
            )}
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <InfoNote title="Empresa recebe" text="O anunciante paga primeiro à empresa. A receita é dividida em imposto, participantes e lucro." />
              <InfoNote title="Parceiro recebe" text="A loja é parceira: recebe uma comissão sobre a venda, creditada no cofre de lucro da loja." />
              <InfoNote title="Participante recebe" text="O valor da tarefa aparece antes de aceitar. O pagamento sai do cofre de participantes depois da validação." />
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/tabelas" className="site-cta inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold">
                Comparar todas as ofertas <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/mercado" className="inline-flex items-center gap-2 rounded-full border border-black/15 px-5 py-3 text-sm font-semibold text-[#08080c] transition hover:border-[#fe2c55]">
                Explorar anúncios
              </Link>
            </div>
          </div>
        </section>
      </Reveal>

      {sectionVideo && (
        <section className="bg-[#08080c] py-14 text-white sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid gap-7 border-t border-white/10 pt-7 lg:grid-cols-[0.72fr_1.28fr] lg:gap-12">
              <div>
                <Kicker light>{t('landing.video.label')}</Kicker>
                <h2 className="mt-4 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                  {sectionVideo.title || t('landing.video.title')}
                </h2>
                <p className="mt-3 max-w-sm text-[13px] leading-6 text-white/60">
                  {sectionVideo.subtitle || t('landing.video.subtitle')}
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                <VideoEmbed
                  url={sectionVideo.youtube_url}
                  title={sectionVideo.title || t('landing.video.title')}
                  autoPlay={sectionVideo.autoplay}
                  muted
                  loop
                  controls
                  aspect="video"
                />
              </div>
            </div>
            {sectionVideo.autoplay && <p className="mt-3 text-[11px] text-white/30">{t('landing.video.note')}</p>}
          </div>
        </section>
      )}

      <Reveal>
        <section className="bg-[#f3eee5] py-14 text-[#08080c] sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Editorial</Kicker>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                  {t('landing.carousel.title')}
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-[#52525b]">{t('landing.carousel.subtitle')}</p>
              </div>
              {slides.length > 1 && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label="Anterior"
                    onClick={() => setSlide((value) => (value - 1 + slides.length) % slides.length)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-black/15 text-[#08080c] transition hover:bg-[#08080c] hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Seguinte"
                    onClick={() => setSlide((value) => (value + 1) % slides.length)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-black/15 text-[#08080c] transition hover:bg-[#08080c] hover:text-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div
              className="mt-8 grid gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fe2c55]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#f3eee5] lg:grid-cols-[1.55fr_0.45fr]"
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
                  {...responsiveImage(current.image_url, '(min-width: 1024px) 70vw, 100vw')}
                  alt={current.title}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8" aria-live="polite">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#25f4ee]">TikTok CashPay / 0{slide + 1}</p>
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
                      index === slide ? 'ring-[#fe2c55]' : 'ring-black/10 hover:ring-black/25'
                    }`}
                  >
                    <img {...responsiveImage(item.image_url, '(min-width: 1024px) 180px, 30vw')} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-80 transition group-hover:opacity-100" />
                    <div className="absolute inset-0 bg-black/40" />
                    <div className="relative flex h-full min-h-[96px] flex-col justify-between p-3">
                      <span className="font-display text-sm text-[#25f4ee]">0{index + 1}</span>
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
        <section className="bg-[#f3eee5] py-14 sm:py-20">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Kicker>Portfolio</Kicker>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                  {t('landing.featured.title')}
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-[#52525b]">{t('landing.featured.subtitle')}</p>
              </div>
              <Link to="/lojas" className="inline-flex items-center gap-2 border-b border-black/15 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#08080c] transition hover:border-[#fe2c55]">
                {t('landing.featured.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <Spinner />
            ) : featured.length === 0 ? (
              <p className="mt-8 border-y border-black/10 py-8 text-[13px] text-[#52525b]">{t('landing.featured.empty')}</p>
            ) : (
              <div className="mt-8 grid gap-3">
                {featured.map((store, index) => (
                  <Link
                    key={store.id}
                    to={`/loja/${store.slug}`}
                    className="group grid gap-4 rounded-2xl border border-black/10 bg-[#fffcf7] px-4 py-5 transition hover:border-black/15 hover:bg-[#fffcf7] sm:grid-cols-[44px_1fr_auto] sm:items-center"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#08080c] font-display text-xl text-[#25f4ee]">
                      {store.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <p className="text-[15px] font-semibold text-[#08080c] group-hover:text-[#fe2c55]">{store.name}</p>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-[#71717a]">{store.country}</p>
                      </div>
                      <p className="mt-1 line-clamp-2 max-w-2xl text-[13px] leading-6 text-[#52525b]">{store.description}</p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-[#71717a] sm:flex-col sm:items-end sm:gap-1">
                      <span className="font-display text-sm text-[#71717a]">0{index + 1}</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#52525b]">
                        <BadgeCheck className="h-4 w-4 text-[#fe2c55]" /> {store.active_ads} anúncios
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
          <section className="border-y border-black/10 bg-[#fffcf7] py-14 sm:py-20">
            <div className="container-wide">
              <Kicker>{t('landing.partners.label')}</Kicker>
              <h2 className="mt-3 max-w-3xl font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                {t('landing.partners.title')}
              </h2>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {partners.map((partner) => (
                  <a
                    key={partner.id}
                    href={partner.website || undefined}
                    target={partner.website ? '_blank' : undefined}
                    rel={partner.website ? 'noreferrer' : undefined}
                    className="flex min-h-[136px] flex-col justify-between rounded-2xl border border-black/10 p-4 transition hover:border-black/25 hover:bg-[#f3eee5]"
                  >
                    <div className="flex items-center gap-3">
                      {partner.logo_url ? (
                        <img
                          src={publicAsset(partner.logo_url)}
                          alt={partner.name}
                          loading="lazy"
                          decoding="async"
                          className="h-8 w-auto max-w-[120px] object-contain"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#08080c] font-display text-sm text-[#25f4ee]">
                          {partner.name.slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className={partner.logo_url ? 'sr-only' : 'truncate text-[13px] font-semibold text-[#08080c]'}>{partner.name}</p>
                        {partner.partnership_type && (
                          <p className="truncate text-[10px] uppercase tracking-[0.1em] text-[#71717a]">{partner.partnership_type}</p>
                        )}
                      </div>
                    </div>
                    {partner.description && (
                      <p className="mt-3 line-clamp-2 text-[12px] leading-5 text-[#52525b]">{partner.description}</p>
                    )}
                  </a>
                ))}
              </div>
            </div>
          </section>
        </Reveal>
      )}

      <Reveal>
        <section className="relative overflow-hidden bg-[#08080c] py-14 text-white sm:py-20">
          <div className="pointer-events-none absolute inset-0 site-grid opacity-40" />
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
                  <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25f4ee]">
                    {column.icon} {column.label}
                  </p>
                  <ol className="mt-5 border-t border-white/10">
                    {STEPS.map((step) => (
                      <li key={step} className="grid gap-4 border-b border-white/10 py-5 sm:grid-cols-[42px_1fr]">
                        <span className="font-display text-xl text-[#25f4ee]/80">0{step}</span>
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
        <section className="border-t border-black/10 bg-[#f3eee5] py-14 sm:py-20">
          <div className="container-wide grid gap-8 sm:grid-cols-3">
            {[
              { icon: <ShieldCheck className="h-5 w-5" />, title: t('landing.trust.1.title'), text: t('landing.trust.1.text') },
              { icon: <Video className="h-5 w-5" />, title: t('landing.trust.2.title'), text: t('landing.trust.2.text') },
              { icon: <ChartNoAxesCombined className="h-5 w-5" />, title: t('landing.trust.3.title'), text: t('landing.trust.3.text') },
            ].map((item) => (
              <div key={item.title} className="border-t border-black/10 pt-5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 text-[#08080c]">
                  {item.icon}
                </span>
                <p className="mt-4 text-[13px] font-semibold text-[#08080c]">{item.title}</p>
                <p className="mt-1 text-[12px] leading-5 text-[#52525b]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>
    </PublicLayout>
  );
}

function Kicker({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return <p className={`site-kicker ${light ? 'site-kicker-light' : ''}`}>{children}</p>;
}

function InfoNote({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-black/10 bg-[#f3eee5] px-4 py-3">
      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#71717a]">{title}</p>
      <p className="mt-1 text-[11px] leading-5 text-[#52525b]">{text}</p>
    </div>
  );
}
