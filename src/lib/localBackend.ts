import type {
  ActivityEvent,
  Ad,
  AdMetrics,
  AdReview,
  AdminOverview,
  AdminReports,
  AuditLog,
  DistributionEvent,
  DistributionEventRow,
  DistributionRules,
  JoinPayment,
  PlatformBankAccount,
  PayoutAccount,
  Profile,
  Role,
  Sale,
  SessionUser,
  StaffMember,
  Store,
  StoreDashboard,
  StoreMetrics,
} from '../types';
import {
  ApiError,
  type AdFilters,
  type AdPayload,
  type BankAccountPayload,
  type JoinProofPayload,
  type NewStoreInput,
  type PayoutPayload,
  type PublyxApi,
  type SalePayload,
  type StoreFilters,
} from './backend';
import { canActivateAd, canTransitionSale, selectNextAd } from './domain';
import { slugify } from './format';

const STORAGE_KEY = 'publyx.demo.v1';
const SESSION_KEY = 'publyx.demo.session';
const DEMO_PASSWORD = 'publyx123';

interface DemoDb {
  profiles: Profile[];
  passwords: Record<string, string>;
  roles: Record<string, Role[]>;
  stores: Store[];
  joinPayments: JoinPayment[];
  bankAccounts: PlatformBankAccount[];
  payoutAccounts: PayoutAccount[];
  ads: Ad[];
  reviews: AdReview[];
  sales: Sale[];
  rules: DistributionRules;
  distributions: DistributionEventRow[];
  audit: AuditLog[];
}

function uid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

function iso(daysAgo = 0, hoursAgo = 0) {
  return new Date(Date.now() - daysAgo * 86_400_000 - hoursAgo * 3_600_000).toISOString();
}

function emptyMetrics(): AdMetrics {
  return {
    impressions: 0,
    starts: 0,
    completions: 0,
    abandonments: 0,
    complaints: 0,
    avg_watched_seconds: 0,
  };
}

function seededMetrics(seed: number): AdMetrics {
  const impressions = 900 + (seed * 733) % 7200;
  const completionRate = 0.45 + ((seed * 37) % 30) / 100;
  const completions = Math.round(impressions * completionRate);
  const abandonments = Math.round((impressions - completions) * 0.4);
  return {
    impressions,
    starts: impressions,
    completions,
    abandonments,
    complaints: seed % 5 === 0 ? 2 : 0,
    avg_watched_seconds: 9 + (seed % 17),
  };
}

function buildSeed(): DemoDb {
  const profiles: Profile[] = [
    { id: 'u-admin', full_name: 'Ana Miguel', email: 'admin@publyx.app', country: 'Angola', phone: '+244 923 000 001', created_at: iso(120) },
    { id: 'u-ndala', full_name: 'Nzinga Ndala', email: 'loja@publyx.app', country: 'Angola', phone: '+244 923 000 002', created_at: iso(90) },
    { id: 'u-palanca', full_name: 'Bruno Kiala', email: 'palanca@publyx.app', country: 'Angola', phone: '+244 923 000 003', created_at: iso(75) },
    { id: 'u-kwanza', full_name: 'Diogo Mateus', email: 'kwanza@publyx.app', country: 'Angola', phone: '+244 923 000 004', created_at: iso(12) },
    { id: 'u-zango', full_name: 'Eva Zango', email: 'zango@publyx.app', country: 'Angola', phone: '+244 923 000 005', created_at: iso(60) },
    { id: 'u-muxima', full_name: 'Hélder Muxima', email: 'muxima@publyx.app', country: 'Angola', phone: '+244 923 000 006', created_at: iso(45) },
    { id: 'u-novo', full_name: 'Carla Sousa', email: 'novo@publyx.app', country: 'Angola', phone: null, created_at: iso(3) },
  ];

  const roles: Record<string, Role[]> = {
    'u-admin': ['admin', 'finance'],
    'u-ndala': [],
    'u-palanca': [],
    'u-kwanza': [],
    'u-zango': [],
    'u-muxima': [],
    'u-novo': [],
  };

  const stores: Store[] = [
    {
      id: 's-ndala', owner_id: 'u-ndala', owner_name: 'Nzinga Ndala', name: 'Ndala Media',
      slug: 'ndala-media', description:
        'Loja de publicidade digital focada em comércio, formação e serviços em Luanda. Produzimos campanhas com métricas observáveis.',
      country: 'Angola', status: 'active', ad_limit: 8, active_ads: 0, created_at: iso(85),
    },
    {
      id: 's-palanca', owner_id: 'u-palanca', owner_name: 'Bruno Kiala', name: 'Palanca Digital',
      slug: 'palanca-digital', description:
        'Agência de Benguela especializada em saúde, educação e imobiliário. Trabalhamos com criadores locais verificados.',
      country: 'Angola', status: 'active', ad_limit: 5, active_ads: 0, created_at: iso(70),
    },
    {
      id: 's-kwanza', owner_id: 'u-kwanza', owner_name: 'Diogo Mateus', name: 'Kwanza Ads',
      slug: 'kwanza-ads', description:
        'Nova loja de Luanda dedicada a electrónica e tecnologia, com campanhas de lançamento e comparativos de produto.',
      country: 'Angola', status: 'under_review', ad_limit: 3, active_ads: 0, created_at: iso(10),
    },
    {
      id: 's-zango', owner_id: 'u-zango', owner_name: 'Eva Zango', name: 'Zango Studio',
      slug: 'zango-studio', description:
        'Estúdio do Huambo com foco em entretenimento e eventos culturais. Suspensa por reclamações em revisão.',
      country: 'Angola', status: 'suspended', ad_limit: 4, active_ads: 0, created_at: iso(55),
    },
    {
      id: 's-muxima', owner_id: 'u-muxima', owner_name: 'Hélder Muxima', name: 'Muxima Criativa',
      slug: 'muxima-criativa', description:
        'Loja criativa de Luanda para viagens, moda e lifestyle. Campanhas com vídeo vertical e foco em retenção.',
      country: 'Angola', status: 'active', ad_limit: 6, active_ads: 0, created_at: iso(40),
    },
  ];

  const bankAccounts: PlatformBankAccount[] = [
    {
      id: 'b-aoa-bai', country: 'Angola', bank_name: 'BAI', account_holder: 'PUBLYX — Serviços Digitais',
      currency: 'AOA', account_number: '0040 0000 1234 5678 9012 3',
      instructions: 'Transferência interbancária. Indique a referência PUBLYX-<nome da loja> no descritivo.',
      is_preferred: true, status: 'active', created_at: iso(110),
    },
    {
      id: 'b-usd-bfa', country: 'Angola', bank_name: 'BFA', account_holder: 'PUBLYX — Serviços Digitais',
      currency: 'USD', account_number: '0006 0000 9876 5432 1011 2',
      instructions: 'Transferência em USD. Envie o comprovativo com referência e data.',
      is_preferred: true, status: 'active', created_at: iso(110),
    },
    {
      id: 'b-eur-mill', country: 'Portugal', bank_name: 'Millennium BCP', account_holder: 'PUBLYX Lda',
      currency: 'EUR', account_number: 'PT50 0033 0000 1234 5678 9012 3',
      instructions: 'Transferência SEPA. Indique o nome da loja na descrição.',
      is_preferred: true, status: 'active', created_at: iso(80),
    },
  ];

  const joinPayments: JoinPayment[] = [
    {
      id: 'j-ndala', store_id: 's-ndala', store_name: 'Ndala Media', requested_by: 'u-ndala',
      amount_usd: 25, currency: 'USD', reference: 'PUBLYX-NDALA-001', paid_on: iso(84),
      proof_path: 'demo/comprovativo-ndala.pdf', bank_account_id: 'b-usd-bfa', status: 'confirmed',
      review_reason: null, reviewed_by: 'Ana Miguel', reviewed_at: iso(83), created_at: iso(85),
    },
    {
      id: 'j-palanca', store_id: 's-palanca', store_name: 'Palanca Digital', requested_by: 'u-palanca',
      amount_usd: 25, currency: 'USD', reference: 'PUBLYX-PALANCA-002', paid_on: iso(69),
      proof_path: 'demo/comprovativo-palanca.pdf', bank_account_id: 'b-usd-bfa', status: 'confirmed',
      review_reason: null, reviewed_by: 'Ana Miguel', reviewed_at: iso(68), created_at: iso(70),
    },
    {
      id: 'j-kwanza', store_id: 's-kwanza', store_name: 'Kwanza Ads', requested_by: 'u-kwanza',
      amount_usd: 25, currency: 'USD', reference: 'TRX-99213', paid_on: iso(1),
      proof_path: 'demo/comprovativo-kwanza.pdf', bank_account_id: 'b-usd-bfa', status: 'proof_submitted',
      review_reason: null, reviewed_by: null, reviewed_at: null, created_at: iso(10),
    },
    {
      id: 'j-zango', store_id: 's-zango', store_name: 'Zango Studio', requested_by: 'u-zango',
      amount_usd: 25, currency: 'USD', reference: 'PUBLYX-ZANGO-004', paid_on: iso(54),
      proof_path: 'demo/comprovativo-zango.pdf', bank_account_id: 'b-usd-bfa', status: 'confirmed',
      review_reason: null, reviewed_by: 'Ana Miguel', reviewed_at: iso(53), created_at: iso(55),
    },
    {
      id: 'j-muxima', store_id: 's-muxima', store_name: 'Muxima Criativa', requested_by: 'u-muxima',
      amount_usd: 25, currency: 'USD', reference: 'PUBLYX-MUXIMA-005', paid_on: iso(39),
      proof_path: 'demo/comprovativo-muxima.pdf', bank_account_id: 'b-usd-bfa', status: 'confirmed',
      review_reason: null, reviewed_by: 'Ana Miguel', reviewed_at: iso(38), created_at: iso(40),
    },
  ];

  const ads: Ad[] = [
    {
      id: 'a-1', store_id: 's-ndala', store_name: 'Ndala Media', store_slug: 'ndala-media',
      title: 'Campanha Lançamento — Loja Kudi', description:
        'Vídeo de lançamento da nova loja Kudi em Talatona. Oferta de abertura com 20% em toda a loja.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', category: 'Comércio',
      price: 45000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(30), submitted_at: iso(29), approved_at: iso(28), metrics: seededMetrics(3),
    },
    {
      id: 'a-2', store_id: 's-ndala', store_name: 'Ndala Media', store_slug: 'ndala-media',
      title: 'Formação Excel Avançado — Turma de Janeiro', description:
        'Curso prático de Excel avançado com certificado. Inscrições abertas para profissionais de Luanda.',
      video_url: 'https://www.youtube.com/watch?v=ScMzIvxBSi4', category: 'Formação',
      price: 25000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(24), submitted_at: iso(23), approved_at: iso(22), metrics: seededMetrics(7),
    },
    {
      id: 'a-3', store_id: 's-ndala', store_name: 'Ndala Media', store_slug: 'ndala-media',
      title: 'Móveis Sob Medida — Talatona', description:
        'Apresentação da linha de móveis planeados para salas e escritórios. Entrega em Luanda em 15 dias.',
      video_url: 'https://www.youtube.com/watch?v=LXb3EKWsInQ', category: 'Imobiliário',
      price: 60000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(20), submitted_at: iso(19), approved_at: iso(18), metrics: seededMetrics(11),
    },
    {
      id: 'a-4', store_id: 's-ndala', store_name: 'Ndala Media', store_slug: 'ndala-media',
      title: 'Consultoria Fiscal para PME', description:
        'Sessão de consultoria fiscal para pequenas empresas. Inclui diagnóstico e plano de conformidade.',
      video_url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', category: 'Serviços',
      price: 35000, currency: 'AOA', status: 'paused', rejection_reason: null,
      created_at: iso(18), submitted_at: iso(17), approved_at: iso(16), metrics: seededMetrics(5),
    },
    {
      id: 'a-5', store_id: 's-ndala', store_name: 'Ndala Media', store_slug: 'ndala-media',
      title: 'App de entregas Zippy', description:
        'Campanha de instalação da app Zippy com entregas em 45 minutos. Válido nos municípios de Luanda.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', category: 'Tecnologia',
      price: 80000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(14), submitted_at: iso(13), approved_at: iso(12), metrics: seededMetrics(13),
    },
    {
      id: 'a-6', store_id: 's-ndala', store_name: 'Ndala Media', store_slug: 'ndala-media',
      title: 'Jantar Executivo — Restaurante Mukua', description:
        'Menu executivo de segunda a sexta no restaurante Mukua, Marginal de Luanda. Reservas pelo telefone.',
      video_url: 'https://www.youtube.com/watch?v=ScMzIvxBSi4', category: 'Restauração',
      price: 30000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(9), submitted_at: iso(8), approved_at: iso(7), metrics: seededMetrics(17),
    },
    {
      id: 'a-7', store_id: 's-palanca', store_name: 'Palanca Digital', store_slug: 'palanca-digital',
      title: 'Clínica Sagrada Esperança — Check-up', description:
        'Campanha de check-up executivo com análises incluídas. Marcações na clínica de Benguela.',
      video_url: 'https://www.youtube.com/watch?v=LXb3EKWsInQ', category: 'Saúde',
      price: 40000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(26), submitted_at: iso(25), approved_at: iso(24), metrics: seededMetrics(19),
    },
    {
      id: 'a-8', store_id: 's-palanca', store_name: 'Palanca Digital', store_slug: 'palanca-digital',
      title: 'Curso de Inglês Intensivo — Benguela', description:
        'Curso intensivo de inglês com professores certificados. Turmas de manhã e de tarde.',
      video_url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', category: 'Formação',
      price: 32000, currency: 'AOA', status: 'under_review', rejection_reason: null,
      created_at: iso(4), submitted_at: iso(2), approved_at: null, metrics: emptyMetrics(),
    },
    {
      id: 'a-9', store_id: 's-palanca', store_name: 'Palanca Digital', store_slug: 'palanca-digital',
      title: 'Imóveis Benguela — T3 Nova', description:
        'Tour em vídeo de apartamento T3 novo no centro de Benguela. Visitas agendadas com a imobiliária.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', category: 'Imobiliário',
      price: 75000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(16), submitted_at: iso(15), approved_at: iso(14), metrics: seededMetrics(23),
    },
    {
      id: 'a-10', store_id: 's-kwanza', store_name: 'Kwanza Ads', store_slug: 'kwanza-ads',
      title: 'Loja de Electrónica Kilamba', description:
        'Campanha de inauguração da loja de electrónica no Kilamba. Descontos em telefones e acessórios.',
      video_url: 'https://www.youtube.com/watch?v=ScMzIvxBSi4', category: 'Tecnologia',
      price: 55000, currency: 'AOA', status: 'approved', rejection_reason: null,
      created_at: iso(6), submitted_at: iso(5), approved_at: iso(4), metrics: emptyMetrics(),
    },
    {
      id: 'a-11', store_id: 's-kwanza', store_name: 'Kwanza Ads', store_slug: 'kwanza-ads',
      title: 'Marketing Digital para Iniciantes', description:
        'Formação introdutória de marketing digital para pequenos negócios. Conteúdo gravado e sessões ao vivo.',
      video_url: 'https://www.youtube.com/watch?v=LXb3EKWsInQ', category: 'Formação',
      price: 20000, currency: 'AOA', status: 'draft', rejection_reason: null,
      created_at: iso(3), submitted_at: null, approved_at: null, metrics: emptyMetrics(),
    },
    {
      id: 'a-12', store_id: 's-zango', store_name: 'Zango Studio', store_slug: 'zango-studio',
      title: 'Festival Zango 2027', description:
        'Divulgação do festival cultural do Huambo com artistas nacionais. Bilhetes à venda nos pontos oficiais.',
      video_url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', category: 'Entretenimento',
      price: 15000, currency: 'AOA', status: 'paused', rejection_reason: null,
      created_at: iso(50), submitted_at: iso(49), approved_at: iso(48), metrics: seededMetrics(29),
    },
    {
      id: 'a-13', store_id: 's-muxima', store_name: 'Muxima Criativa', store_slug: 'muxima-criativa',
      title: 'Agência de Viagens Kwanza Tour', description:
        'Pacotes de fim de semana para Cabo Ledo e Benguela. Transporte, estadia e pequeno-almoço incluídos.',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', category: 'Serviços',
      price: 90000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(12), submitted_at: iso(11), approved_at: iso(10), metrics: seededMetrics(31),
    },
    {
      id: 'a-14', store_id: 's-muxima', store_name: 'Muxima Criativa', store_slug: 'muxima-criativa',
      title: 'Boutique Afro Chic — Coleção Nova', description:
        'Coleção de moda afro-contemporânea com peças limitadas. Envios para todo o país.',
      video_url: 'https://www.youtube.com/watch?v=ScMzIvxBSi4', category: 'Comércio',
      price: 22000, currency: 'AOA', status: 'active', rejection_reason: null,
      created_at: iso(8), submitted_at: iso(7), approved_at: iso(6), metrics: seededMetrics(37),
    },
  ];

  const reviews: AdReview[] = [
    {
      id: 'r-1', ad_id: 'a-1', ad_title: 'Campanha Lançamento — Loja Kudi', reviewer_name: 'Ana Miguel',
      decision: 'approved', reason: 'Link reproduzível e conteúdo conforme.', created_at: iso(28),
    },
    {
      id: 'r-2', ad_id: 'a-12', ad_title: 'Festival Zango 2027', reviewer_name: 'Ana Miguel',
      decision: 'changes_requested', reason: 'Confirmar direitos de utilização da banda sonora.', created_at: iso(47),
    },
  ];

  const sales: Sale[] = [
    {
      id: 'v-1', store_id: 's-ndala', ad_id: 'a-1', ad_title: 'Campanha Lançamento — Loja Kudi',
      buyer_name: 'Loja Kudi', buyer_contact: '+244 924 111 222', amount: 45000, currency: 'AOA',
      status: 'confirmed', note: 'Pagamento direto na conta da loja.', created_at: iso(21), updated_at: iso(20),
    },
    {
      id: 'v-2', store_id: 's-ndala', ad_id: 'a-2', ad_title: 'Formação Excel Avançado — Turma de Janeiro',
      buyer_name: 'Instituto Horizonte', buyer_contact: 'formacao@horizonte.ao', amount: 25000, currency: 'AOA',
      status: 'payment_reported', note: 'Comprovativo recebido por email.', created_at: iso(12), updated_at: iso(11),
    },
    {
      id: 'v-3', store_id: 's-ndala', ad_id: 'a-5', ad_title: 'App de entregas Zippy',
      buyer_name: 'Zippy Angola', buyer_contact: '+244 926 333 444', amount: 80000, currency: 'AOA',
      status: 'awaiting_payment', note: null, created_at: iso(5), updated_at: iso(5),
    },
    {
      id: 'v-4', store_id: 's-palanca', ad_id: 'a-7', ad_title: 'Clínica Sagrada Esperança — Check-up',
      buyer_name: 'Clínica Sagrada Esperança', buyer_contact: 'geral@clinica.ao', amount: 40000, currency: 'AOA',
      status: 'confirmed', note: null, created_at: iso(19), updated_at: iso(18),
    },
    {
      id: 'v-5', store_id: 's-palanca', ad_id: 'a-9', ad_title: 'Imóveis Benguela — T3 Nova',
      buyer_name: 'Imobiliária Kalunga', buyer_contact: '+244 927 555 666', amount: 75000, currency: 'AOA',
      status: 'disputed', note: 'Cliente alega atraso na entrega do vídeo final.', created_at: iso(10), updated_at: iso(6),
    },
    {
      id: 'v-6', store_id: 's-muxima', ad_id: 'a-13', ad_title: 'Agência de Viagens Kwanza Tour',
      buyer_name: 'Kwanza Tour', buyer_contact: 'reservas@kwanzatour.ao', amount: 90000, currency: 'AOA',
      status: 'confirmed', note: null, created_at: iso(9), updated_at: iso(8),
    },
    {
      id: 'v-7', store_id: 's-muxima', ad_id: 'a-14', ad_title: 'Boutique Afro Chic — Coleção Nova',
      buyer_name: 'Afro Chic', buyer_contact: '+244 928 777 888', amount: 22000, currency: 'AOA',
      status: 'created', note: null, created_at: iso(2), updated_at: iso(2),
    },
  ];

  const payoutAccounts: PayoutAccount[] = [
    {
      id: 'p-ndala', store_id: 's-ndala', bank_name: 'BAI', account_holder: 'Ndala Media Lda',
      country: 'Angola', currency: 'AOA', account_number: '0040 0000 5555 4444 3333 2',
      status: 'verified', review_reason: null, updated_at: iso(80),
    },
    {
      id: 'p-palanca', store_id: 's-palanca', bank_name: 'BFA', account_holder: 'Palanca Digital',
      country: 'Angola', currency: 'AOA', account_number: '0006 0000 1111 2222 3333 4',
      status: 'submitted', review_reason: null, updated_at: iso(3),
    },
  ];

  const activeAds = ads.filter((a) => a.status === 'active');
  const distributions: DistributionEventRow[] = [];
  let eventIndex = 0;
  activeAds.forEach((ad, adIndex) => {
    const starts = 2 + (adIndex % 3);
    const completes = Math.max(1, starts - (adIndex % 2));
    const abandons = starts - completes;
    const kinds: DistributionEvent[] = [
      ...Array<DistributionEvent>(starts).fill('start'),
      ...Array<DistributionEvent>(completes).fill('complete'),
      ...Array<DistributionEvent>(abandons).fill('abandon'),
    ];
    kinds.forEach((kind) => {
      const i = eventIndex++;
      distributions.push({
        id: `d-${i}`,
        ad_id: ad.id,
        ad_title: ad.title,
        store_name: ad.store_name,
        event: kind,
        watched_seconds: kind === 'complete' ? 15 + (i % 12) : 3 + (i % 6),
        viewer_ref: `demo-viewer-${(i % 5) + 1}`,
        created_at: iso(0, ((i * 7) % 20) + 1),
      });
    });
  });

  const audit: AuditLog[] = [
    {
      id: 'l-1', actor_name: 'Ana Miguel', action: 'join_payment.confirmed', entity: 'store_join_payments',
      entity_id: 'j-ndala', reason: 'Comprovativo validado no extrato BFA.', before: { status: 'under_review' },
      after: { status: 'confirmed' }, created_at: iso(83),
    },
    {
      id: 'l-2', actor_name: 'Ana Miguel', action: 'store.limit_updated', entity: 'stores', entity_id: 's-ndala',
      reason: 'Ajuste após revisão trimestral de capacidade.', before: { ad_limit: 6 }, after: { ad_limit: 8 },
      created_at: iso(30),
    },
    {
      id: 'l-3', actor_name: 'Ana Miguel', action: 'store.suspended', entity: 'stores', entity_id: 's-zango',
      reason: 'Reclamações graves em análise.', before: { status: 'active' }, after: { status: 'suspended' },
      created_at: iso(20),
    },
    {
      id: 'l-4', actor_name: 'Ana Miguel', action: 'ad.reviewed', entity: 'ads', entity_id: 'a-12',
      reason: 'Confirmar direitos de utilização da banda sonora.', before: { status: 'under_review' },
      after: { status: 'rejected' }, created_at: iso(47),
    },
  ];

  return {
    profiles,
    passwords: Object.fromEntries(profiles.map((p) => [p.id, DEMO_PASSWORD])),
    roles,
    stores,
    joinPayments,
    bankAccounts,
    payoutAccounts,
    ads,
    reviews,
    sales,
    rules: {
      frequency_cap_per_hour: 3,
      min_quality_score: 0.35,
      max_share_per_store_pct: 45,
      updated_at: iso(20),
    },
    distributions,
    audit,
  };
}

function readDb(): DemoDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoDb;
  } catch {
    /* storage indisponível: recomeça com a semente */
  }
  const seed = buildSeed();
  writeDb(seed);
  return seed;
}

function writeDb(db: DemoDb) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* ignora quota */
  }
}

function readSessionId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionId(id: string | null) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignora */
  }
}


const VIEWER_LINK_KEY = 'publyx.demo.viewerlink';

function readViewerLinks(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(VIEWER_LINK_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function writeViewerLink(profileId: string, ref: string) {
  try {
    const links = readViewerLinks();
    links[profileId] = ref;
    localStorage.setItem(VIEWER_LINK_KEY, JSON.stringify(links));
  } catch {
    /* ignora */
  }
}

function withActiveAds(db: DemoDb, store: Store): Store {
  return {
    ...store,
    active_ads: db.ads.filter((a) => a.store_id === store.id && a.status === 'active').length,
  };
}

function toSession(db: DemoDb, profile: Profile): SessionUser {
  const roles = db.roles[profile.id] ?? [];
  return { ...profile, roles, isAdmin: roles.length > 0 };
}

function requireUser(db: DemoDb): SessionUser {
  const id = readSessionId();
  const profile = db.profiles.find((p) => p.id === id);
  if (!profile) throw new ApiError('Sessão expirada. Entre novamente.', 'unauthorized');
  return toSession(db, profile);
}

function isOwner(db: DemoDb, user: SessionUser, storeId: string) {
  if (user.isAdmin) return true;
  return db.stores.some((s) => s.id === storeId && s.owner_id === user.id);
}

function requireOwner(db: DemoDb, storeId: string): { user: SessionUser; store: Store } {
  const user = requireUser(db);
  const store = db.stores.find((s) => s.id === storeId);
  if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
  if (!isOwner(db, user, storeId)) throw new ApiError('Sem permissão para esta loja.', 'forbidden');
  return { user, store };
}

function requireAdmin(db: DemoDb): SessionUser {
  const user = requireUser(db);
  if (!user.isAdmin) throw new ApiError('Acesso restrito à administração.', 'forbidden');
  return user;
}

function audit(
  db: DemoDb,
  actor: string,
  action: string,
  entity: string,
  entityId: string | null,
  reason: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
) {
  db.audit.unshift({
    id: uid(),
    actor_name: actor,
    action,
    entity,
    entity_id: entityId,
    reason,
    before,
    after,
    created_at: new Date().toISOString(),
  });
}

function hydrateAd(db: DemoDb, ad: Ad): Ad {
  const store = db.stores.find((s) => s.id === ad.store_id);
  return { ...ad, store_name: store?.name ?? ad.store_name, store_slug: store?.slug ?? ad.store_slug };
}

function hydratePayment(db: DemoDb, payment: JoinPayment): JoinPayment {
  const store = db.stores.find((s) => s.id === payment.store_id);
  return { ...payment, store_name: store?.name ?? payment.store_name };
}

export function resetDemoData(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  window.localStorage.removeItem(SESSION_KEY);
}

export class LocalBackend implements PublyxApi {
  readonly mode = 'demo' as const;

  async signIn(email: string, password: string): Promise<SessionUser> {
    const db = readDb();
    const profile = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!profile || db.passwords[profile.id] !== password) {
      throw new ApiError('Email ou palavra-passe incorretos.', 'invalid_credentials');
    }
    writeSessionId(profile.id);
    return toSession(db, profile);
  }

  async signUp(fullName: string, email: string, password: string, country: string): Promise<SessionUser> {
    const db = readDb();
    const normalized = email.trim().toLowerCase();
    if (db.profiles.some((p) => p.email.toLowerCase() === normalized)) {
      throw new ApiError('Já existe uma conta com este email.', 'email_taken');
    }
    if (password.length < 8) throw new ApiError('A palavra-passe deve ter pelo menos 8 caracteres.', 'weak_password');
    const profile: Profile = {
      id: uid(),
      full_name: fullName.trim(),
      email: normalized,
      country,
      phone: null,
      created_at: new Date().toISOString(),
    };
    db.profiles.push(profile);
    db.passwords[profile.id] = password;
    db.roles[profile.id] = [];
    writeDb(db);
    writeSessionId(profile.id);
    return toSession(db, profile);
  }

  async signOut(): Promise<void> {
    writeSessionId(null);
  }

  async getSession(): Promise<SessionUser | null> {
    const db = readDb();
    const id = readSessionId();
    const profile = db.profiles.find((p) => p.id === id);
    return profile ? toSession(db, profile) : null;
  }

  async updateProfile(patch: { full_name: string; country: string; phone: string | null }): Promise<SessionUser> {
    const db = readDb();
    const user = requireUser(db);
    const profile = db.profiles.find((p) => p.id === user.id)!;
    profile.full_name = patch.full_name.trim();
    profile.country = patch.country;
    profile.phone = patch.phone?.trim() || null;
    writeDb(db);
    return toSession(db, profile);
  }

  async listStores(filters: StoreFilters = {}): Promise<Store[]> {
    const db = readDb();
    const query = filters.query?.trim().toLowerCase() ?? '';
    return db.stores
      .filter((s) => s.status === 'active')
      .map((s) => withActiveAds(db, s))
      .filter((s) => {
        if (filters.country && s.country !== filters.country) return false;
        if (!query) return true;
        return s.name.toLowerCase().includes(query) || s.description.toLowerCase().includes(query);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getStoreBySlug(slug: string): Promise<Store | null> {
    const db = readDb();
    const store = db.stores.find((s) => s.slug === slug);
    if (!store) return null;
    const session = readSessionId();
    const profile = db.profiles.find((p) => p.id === session);
    const isAdmin = profile ? (db.roles[profile.id]?.length ?? 0) > 0 : false;
    if (store.status !== 'active' && store.owner_id !== session && !isAdmin) return null;
    return withActiveAds(db, store);
  }

  async listAds(filters: AdFilters = {}): Promise<Ad[]> {
    const db = readDb();
    const query = filters.query?.trim().toLowerCase() ?? '';
    const activeStoreIds = new Set(db.stores.filter((s) => s.status === 'active').map((s) => s.id));
    return db.ads
      .filter((ad) => {
        if (filters.storeId && ad.store_id !== filters.storeId) return false;
        if (filters.onlyActive !== false && ad.status !== 'active') return false;
        if (!activeStoreIds.has(ad.store_id)) return false;
        if (filters.category && ad.category !== filters.category) return false;
        if (filters.country) {
          const store = db.stores.find((s) => s.id === ad.store_id);
          if (store?.country !== filters.country) return false;
        }
        if (filters.store && ad.store_slug !== filters.store) return false;
        if (!query) return true;
        return (
          ad.title.toLowerCase().includes(query) ||
          ad.description.toLowerCase().includes(query) ||
          ad.store_name.toLowerCase().includes(query)
        );
      })
      .map((ad) => hydrateAd(db, ad));
  }

  async getAd(id: string): Promise<Ad | null> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === id);
    if (!ad) return null;
    const store = db.stores.find((s) => s.id === ad.store_id);
    if (!store) return null;
    const session = readSessionId();
    const profile = db.profiles.find((p) => p.id === session);
    const isAdmin = profile ? (db.roles[profile.id]?.length ?? 0) > 0 : false;
    const visible = ad.status === 'active' && store.status === 'active';
    if (!visible && store.owner_id !== session && !isAdmin) return null;
    return hydrateAd(db, ad);
  }

  async myStores(): Promise<Store[]> {
    const db = readDb();
    const user = requireUser(db);
    return db.stores
      .filter((s) => s.owner_id === user.id)
      .map((s) => withActiveAds(db, s))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async myJoinPayments(): Promise<JoinPayment[]> {
    const db = readDb();
    const user = requireUser(db);
    const storeIds = new Set(db.stores.filter((s) => s.owner_id === user.id).map((s) => s.id));
    return db.joinPayments
      .filter((p) => storeIds.has(p.store_id))
      .map((p) => hydratePayment(db, p))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async platformBankAccounts(country?: string, currency?: string): Promise<PlatformBankAccount[]> {
    const db = readDb();
    return db.bankAccounts
      .filter((b) => b.status === 'active')
      .filter((b) => (country ? b.country === country : true))
      .filter((b) => (currency ? b.currency === currency : true))
      .sort((a, b) => Number(b.is_preferred) - Number(a.is_preferred));
  }

  async requestStore(input: NewStoreInput): Promise<Store> {
    const db = readDb();
    const user = requireUser(db);
    const slug = slugify(input.name);
    if (db.stores.some((s) => s.slug === slug)) {
      throw new ApiError('Já existe uma loja com este nome. Escolha outro.', 'duplicate_slug');
    }
    if (db.stores.some((s) => s.owner_id === user.id && s.status !== 'closed')) {
      throw new ApiError('Já tem uma loja em processo. Acompanhe o pedido na área de utilizador.', 'store_exists');
    }
    const store: Store = {
      id: uid(),
      owner_id: user.id,
      owner_name: user.full_name,
      name: input.name.trim(),
      slug,
      description: input.description.trim(),
      country: input.country,
      status: 'payment_pending',
      ad_limit: 3,
      active_ads: 0,
      created_at: new Date().toISOString(),
    };
    db.stores.push(store);
    const payment: JoinPayment = {
      id: uid(),
      store_id: store.id,
      store_name: store.name,
      requested_by: user.id,
      amount_usd: 25,
      currency: 'USD',
      reference: '',
      paid_on: null,
      proof_path: null,
      bank_account_id: null,
      status: 'initiated',
      review_reason: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
    };
    db.joinPayments.unshift(payment);
    audit(db, user.full_name, 'store.requested', 'stores', store.id, null, null, { status: store.status });
    writeDb(db);
    return withActiveAds(db, store);
  }

  async submitJoinProof(storeId: string, payload: JoinProofPayload): Promise<JoinPayment> {
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    const payment = db.joinPayments.find((p) => p.store_id === storeId);
    if (!payment) throw new ApiError('Pedido de adesão não encontrado.', 'not_found');
    if (payment.status === 'confirmed') throw new ApiError('O pagamento já está confirmado.', 'already_confirmed');
    payment.reference = payload.reference.trim();
    payment.paid_on = payload.paid_on;
    payment.proof_path = `demo/${payload.proof_name}`;
    payment.bank_account_id = payload.bank_account_id;
    payment.status = 'proof_submitted';
    payment.review_reason = null;
    store.status = 'under_review';
    audit(
      db, user.full_name, 'join_payment.proof_submitted', 'store_join_payments', payment.id,
      payload.reference, { status: 'initiated' }, { status: 'proof_submitted' },
    );
    writeDb(db);
    return hydratePayment(db, payment);
  }

  async storeDashboard(storeId: string): Promise<StoreDashboard> {
    const db = readDb();
    const { store } = requireOwner(db, storeId);
    const ads = db.ads.filter((a) => a.store_id === storeId);
    const sales = db.sales.filter((s) => s.store_id === storeId);
    const payout = db.payoutAccounts.find((p) => p.store_id === storeId) ?? null;
    return {
      store: withActiveAds(db, store),
      ads_active: ads.filter((a) => a.status === 'active').length,
      ads_pending: ads.filter((a) => ['submitted', 'under_review'].includes(a.status)).length,
      sales_confirmed: sales.filter((s) => s.status === 'confirmed').length,
      sales_total: sales.filter((s) => s.status === 'confirmed').reduce((sum, s) => sum + s.amount, 0),
      currency: sales[0]?.currency ?? 'AOA',
      payout_status: payout?.status ?? null,
    };
  }

  async updateStore(storeId: string, patch: { name: string; description: string; country: string }): Promise<Store> {
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    const before = { name: store.name, description: store.description, country: store.country };
    store.name = patch.name.trim();
    store.description = patch.description.trim();
    store.country = patch.country;
    audit(db, user.full_name, 'store.updated', 'stores', storeId, null, before, patch);
    writeDb(db);
    return withActiveAds(db, store);
  }

  async listStoreAds(storeId: string): Promise<Ad[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.ads
      .filter((a) => a.store_id === storeId)
      .map((a) => hydrateAd(db, a))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async createAd(storeId: string, payload: AdPayload): Promise<Ad> {
    const db = readDb();
    const { user, store } = requireOwner(db, storeId);
    if (store.status !== 'active') throw new ApiError('A loja precisa de estar ativa para criar anúncios.', 'store_inactive');
    const ad: Ad = {
      id: uid(),
      store_id: storeId,
      store_name: store.name,
      store_slug: store.slug,
      title: payload.title.trim(),
      description: payload.description.trim(),
      video_url: payload.video_url.trim(),
      category: payload.category,
      price: payload.price,
      currency: payload.currency,
      status: 'draft',
      rejection_reason: null,
      created_at: new Date().toISOString(),
      submitted_at: null,
      approved_at: null,
      metrics: emptyMetrics(),
    };
    db.ads.unshift(ad);
    audit(db, user.full_name, 'ad.created', 'ads', ad.id, null, null, { status: 'draft' });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async updateAd(adId: string, payload: AdPayload): Promise<Ad> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    const { user } = requireOwner(db, ad.store_id);
    if (['submitted', 'under_review', 'active'].includes(ad.status)) {
      throw new ApiError('Pause ou aguarde a revisão antes de editar este anúncio.', 'invalid_state');
    }
    Object.assign(ad, {
      title: payload.title.trim(),
      description: payload.description.trim(),
      video_url: payload.video_url.trim(),
      category: payload.category,
      price: payload.price,
      currency: payload.currency,
      rejection_reason: null,
    });
    audit(db, user.full_name, 'ad.updated', 'ads', adId, null, null, { status: ad.status });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async submitAd(adId: string): Promise<Ad> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    const { user } = requireOwner(db, ad.store_id);
    if (!['draft', 'rejected'].includes(ad.status)) {
      throw new ApiError('Este anúncio não pode ser submetido no estado atual.', 'invalid_state');
    }
    ad.status = 'submitted';
    ad.submitted_at = new Date().toISOString();
    ad.rejection_reason = null;
    audit(db, user.full_name, 'ad.submitted', 'ads', adId, null, null, { status: 'submitted' });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async setAdStatus(adId: string, status: 'paused' | 'active' | 'archived' | 'draft'): Promise<Ad> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    const { user, store } = requireOwner(db, ad.store_id);
    if (status === 'active') {
      if (ad.status !== 'approved' && ad.status !== 'paused') {
        throw new ApiError('Só anúncios aprovados podem ser ativados.', 'invalid_state');
      }
      const active = db.ads.filter((a) => a.store_id === store.id && a.status === 'active').length;
      if (!canActivateAd(active, store.ad_limit)) {
        throw new ApiError(
          `Limite de ${store.ad_limit} anúncios ativos atingido. Pause outro anúncio ou peça aumento ao administrador.`,
          'limit_reached',
        );
      }
      if (store.status !== 'active') throw new ApiError('A loja não está ativa.', 'store_inactive');
    }
    ad.status = status;
    audit(db, user.full_name, `ad.${status}`, 'ads', adId, null, null, { status });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async listSales(storeId: string): Promise<Sale[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.sales.filter((s) => s.store_id === storeId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async createSale(storeId: string, payload: SalePayload): Promise<Sale> {
    const db = readDb();
    const { user } = requireOwner(db, storeId);
    if (!payload.buyer_name.trim()) throw new ApiError('Indique o nome do cliente.', 'invalid_input');
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) throw new ApiError('Indique um valor válido.', 'invalid_input');
    const ad = payload.ad_id ? db.ads.find((a) => a.id === payload.ad_id) : null;
    const sale: Sale = {
      id: uid(),
      store_id: storeId,
      ad_id: ad?.id ?? null,
      ad_title: ad?.title ?? null,
      buyer_name: payload.buyer_name.trim(),
      buyer_contact: payload.buyer_contact.trim(),
      amount: payload.amount,
      currency: payload.currency,
      status: 'created',
      note: payload.note.trim() || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.sales.unshift(sale);
    audit(db, user.full_name, 'sale.created', 'store_sales', sale.id, null, null, { amount: sale.amount });
    writeDb(db);
    return sale;
  }

  async updateSaleStatus(saleId: string, status: Sale['status']): Promise<Sale> {
    const db = readDb();
    const sale = db.sales.find((s) => s.id === saleId);
    if (!sale) throw new ApiError('Venda não encontrada.', 'not_found');
    const { user } = requireOwner(db, sale.store_id);
    if (!canTransitionSale(sale.status, status)) {
      throw new ApiError('Transição de estado inválida para esta venda.', 'invalid_state');
    }
    const before = { status: sale.status };
    sale.status = status;
    sale.updated_at = new Date().toISOString();
    audit(db, user.full_name, 'sale.status_updated', 'store_sales', sale.id, null, before, { status });
    writeDb(db);
    return sale;
  }

  async getPayoutAccount(storeId: string): Promise<PayoutAccount | null> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.payoutAccounts.find((p) => p.store_id === storeId) ?? null;
  }

  async submitPayoutAccount(storeId: string, payload: PayoutPayload): Promise<PayoutAccount> {
    const db = readDb();
    const { user } = requireOwner(db, storeId);
    let account = db.payoutAccounts.find((p) => p.store_id === storeId);
    const before = account ? { status: account.status, account_number: account.account_number } : null;
    if (!account) {
      account = {
        id: uid(),
        store_id: storeId,
        ...payload,
        status: 'submitted',
        review_reason: null,
        updated_at: new Date().toISOString(),
      };
      db.payoutAccounts.push(account);
    } else {
      Object.assign(account, payload, {
        status: 'submitted',
        review_reason: null,
        updated_at: new Date().toISOString(),
      });
    }
    audit(db, user.full_name, 'payout_account.submitted', 'store_payout_accounts', account.id, null, before, {
      status: 'submitted',
    });
    writeDb(db);
    return account;
  }

  async storeMetrics(storeId: string): Promise<StoreMetrics[]> {
    const db = readDb();
    requireOwner(db, storeId);
    return db.ads
      .filter((a) => a.store_id === storeId)
      .map((a) => ({
        ad_id: a.id,
        ad_title: a.title,
        status: a.status,
        impressions: a.metrics.impressions,
        starts: a.metrics.starts,
        completions: a.metrics.completions,
        abandonments: a.metrics.abandonments,
        complaints: a.metrics.complaints,
        avg_watched_seconds: a.metrics.avg_watched_seconds,
      }))
      .sort((a, b) => b.impressions - a.impressions);
  }

  async adminOverview(): Promise<AdminOverview> {
    const db = readDb();
    requireAdmin(db);
    const confirmed = db.joinPayments.filter((p) => p.status === 'confirmed');
    const since = Date.now() - 86_400_000;
    return {
      pending_stores: db.stores.filter((s) => ['payment_pending', 'under_review'].includes(s.status)).length,
      pending_payments: db.joinPayments.filter((p) => ['proof_submitted', 'under_review'].includes(p.status)).length,
      ads_in_review: db.ads.filter((a) => ['submitted', 'under_review'].includes(a.status)).length,
      active_stores: db.stores.filter((s) => s.status === 'active').length,
      active_ads: db.ads.filter((a) => a.status === 'active').length,
      open_complaints: db.ads.reduce((sum, a) => sum + a.metrics.complaints, 0),
      join_confirmed_usd: confirmed.reduce((sum, p) => sum + p.amount_usd, 0),
      distributions_24h: db.distributions.filter((d) => new Date(d.created_at).getTime() > since).length,
    };
  }

  async adminStores(): Promise<Store[]> {
    const db = readDb();
    requireAdmin(db);
    return db.stores.map((s) => withActiveAds(db, s)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async adminJoinPayments(): Promise<JoinPayment[]> {
    const db = readDb();
    requireAdmin(db);
    return db.joinPayments
      .map((p) => hydratePayment(db, p))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async reviewJoinPayment(paymentId: string, decision: 'confirmed' | 'rejected', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const payment = db.joinPayments.find((p) => p.id === paymentId);
    if (!payment) throw new ApiError('Pagamento não encontrado.', 'not_found');
    if (payment.status === 'confirmed') throw new ApiError('Este pagamento já foi confirmado.', 'already_confirmed');
    if (!reason.trim()) throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    const store = db.stores.find((s) => s.id === payment.store_id);
    const before = { payment: payment.status, store: store?.status };
    payment.status = decision;
    payment.review_reason = reason.trim();
    payment.reviewed_by = admin.full_name;
    payment.reviewed_at = new Date().toISOString();
    if (store) store.status = decision === 'confirmed' ? 'active' : 'rejected';
    audit(
      db, admin.full_name, `join_payment.${decision}`, 'store_join_payments', paymentId, reason.trim(), before,
      { payment: decision, store: store?.status },
    );
    writeDb(db);
  }

  async setStoreStatus(storeId: string, status: 'active' | 'suspended' | 'closed', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const store = db.stores.find((s) => s.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo.', 'reason_required');
    const before = { status: store.status };
    store.status = status;
    if (status !== 'active') {
      db.ads.filter((a) => a.store_id === storeId && a.status === 'active').forEach((a) => {
        a.status = 'paused';
      });
    }
    audit(db, admin.full_name, `store.${status}`, 'stores', storeId, reason.trim(), before, { status });
    writeDb(db);
  }

  async setStoreAdLimit(storeId: string, limit: number, reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const store = db.stores.find((s) => s.id === storeId);
    if (!store) throw new ApiError('Loja não encontrada.', 'not_found');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError('Limite inválido (1 a 100).', 'invalid_input');
    if (!reason.trim()) throw new ApiError('Indique o motivo do ajuste.', 'reason_required');
    const before = { ad_limit: store.ad_limit };
    store.ad_limit = limit;
    audit(db, admin.full_name, 'store.limit_updated', 'stores', storeId, reason.trim(), before, { ad_limit: limit });
    writeDb(db);
  }

  async adminBankAccounts(): Promise<PlatformBankAccount[]> {
    const db = readDb();
    requireAdmin(db);
    return [...db.bankAccounts].sort((a, b) => a.country.localeCompare(b.country) || a.currency.localeCompare(b.currency));
  }

  async saveBankAccount(payload: BankAccountPayload): Promise<PlatformBankAccount> {
    const db = readDb();
    const admin = requireAdmin(db);
    let account = payload.id ? db.bankAccounts.find((b) => b.id === payload.id) : undefined;
    if (payload.is_preferred) {
      db.bankAccounts
        .filter((b) => b.country === payload.country && b.currency === payload.currency)
        .forEach((b) => {
          b.is_preferred = false;
        });
    }
    if (!account) {
      account = {
        id: uid(),
        ...payload,
        status: 'active',
        created_at: new Date().toISOString(),
      };
      db.bankAccounts.push(account);
    } else {
      Object.assign(account, payload);
    }
    audit(db, admin.full_name, payload.id ? 'bank_account.updated' : 'bank_account.created', 'platform_bank_accounts', account.id, null, null, {
      bank: account.bank_name,
      currency: account.currency,
    });
    writeDb(db);
    return account;
  }

  async setBankAccountStatus(id: string, status: 'active' | 'inactive'): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const account = db.bankAccounts.find((b) => b.id === id);
    if (!account) throw new ApiError('Conta não encontrada.', 'not_found');
    const before = { status: account.status };
    account.status = status;
    audit(db, admin.full_name, `bank_account.${status}`, 'platform_bank_accounts', id, null, before, { status });
    writeDb(db);
  }

  async adminModerationQueue(): Promise<Ad[]> {
    const db = readDb();
    requireAdmin(db);
    return db.ads
      .filter((a) => ['submitted', 'under_review'].includes(a.status))
      .map((a) => hydrateAd(db, a))
      .sort((a, b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''));
  }

  async reviewAd(adId: string, decision: 'approved' | 'rejected' | 'changes_requested', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo da decisão.', 'reason_required');
    const before = { status: ad.status };
    const nextStatus = decision === 'approved' ? 'approved' : decision === 'rejected' ? 'rejected' : 'draft';
    ad.status = nextStatus;
    ad.rejection_reason = decision === 'approved' ? null : reason.trim();
    if (decision === 'approved') ad.approved_at = new Date().toISOString();
    db.reviews.unshift({
      id: uid(),
      ad_id: ad.id,
      ad_title: ad.title,
      reviewer_name: admin.full_name,
      decision,
      reason: reason.trim(),
      created_at: new Date().toISOString(),
    });
    audit(db, admin.full_name, `ad.${decision}`, 'ads', adId, reason.trim(), before, { status: nextStatus });
    writeDb(db);
  }

  async getDistributionRules(): Promise<DistributionRules> {
    const db = readDb();
    return db.rules;
  }

  async saveDistributionRules(patch: Omit<DistributionRules, 'updated_at'>): Promise<DistributionRules> {
    const db = readDb();
    const admin = requireAdmin(db);
    if (patch.frequency_cap_per_hour < 1 || patch.frequency_cap_per_hour > 20) {
      throw new ApiError('Limite de frequência deve estar entre 1 e 20.', 'invalid_input');
    }
    if (patch.min_quality_score < 0 || patch.min_quality_score > 1) {
      throw new ApiError('Qualidade mínima deve estar entre 0 e 1.', 'invalid_input');
    }
    if (patch.max_share_per_store_pct < 10 || patch.max_share_per_store_pct > 100) {
      throw new ApiError('Quota por loja deve estar entre 10% e 100%.', 'invalid_input');
    }
    const before = { ...db.rules };
    db.rules = { ...patch, updated_at: new Date().toISOString() };
    audit(db, admin.full_name, 'distribution_rules.updated', 'distribution_rules', 'global', null, before, patch);
    writeDb(db);
    return db.rules;
  }

  async adminDistributions(limit = 100): Promise<DistributionEventRow[]> {
    const db = readDb();
    requireAdmin(db);
    return db.distributions.slice(0, limit);
  }

  async adminAudit(): Promise<AuditLog[]> {
    const db = readDb();
    requireAdmin(db);
    return db.audit;
  }

  async adminPayouts(): Promise<PayoutAccount[]> {
    const db = readDb();
    requireAdmin(db);
    return [...db.payoutAccounts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async reviewPayoutAccount(id: string, decision: 'verified' | 'rejected', reason: string): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const account = db.payoutAccounts.find((p) => p.id === id);
    if (!account) throw new ApiError('Conta não encontrada.', 'not_found');
    if (!reason.trim()) throw new ApiError('Indique o motivo.', 'reason_required');
    const before = { status: account.status };
    account.status = decision;
    account.review_reason = decision === 'rejected' ? reason.trim() : null;
    account.updated_at = new Date().toISOString();
    audit(db, admin.full_name, `payout_account.${decision}`, 'store_payout_accounts', id, reason.trim(), before, {
      status: decision,
    });
    writeDb(db);
  }

  async linkViewerRef(ref: string): Promise<void> {
    const db = readDb();
    const user = requireUser(db);
    if (ref.trim().length < 8) return;
    writeViewerLink(user.id, ref.trim());
  }

  async myActivity(limit = 50): Promise<ActivityEvent[]> {
    const db = readDb();
    const user = requireUser(db);
    const ref = readViewerLinks()[user.id];
    if (!ref) return [];
    return db.distributions
      .filter((row) => row.viewer_ref === ref)
      .slice(0, Math.max(1, Math.min(limit, 200)))
      .map((row) => ({
        id: row.id,
        ad_id: row.ad_id,
        ad_title: row.ad_title,
        store_name: row.store_name,
        event: row.event,
        watched_seconds: row.watched_seconds,
        created_at: row.created_at,
      }));
  }

  async adminStaff(): Promise<StaffMember[]> {
    const db = readDb();
    requireAdmin(db);
    return db.profiles
      .filter((profile) => (db.roles[profile.id] ?? []).length > 0)
      .map((profile) => ({ ...profile, roles: [...(db.roles[profile.id] ?? [])] }));
  }

  async grantStaffRole(email: string, role: Role): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    const profile = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!profile) throw new ApiError('Não existe conta com esse email.', 'not_found');
    const roles = db.roles[profile.id] ?? [];
    if (!roles.includes(role)) {
      db.roles[profile.id] = [...roles, role];
      audit(db, admin.full_name, 'staff.role_granted', 'user_roles', profile.id, 'Acesso concedido', null, {
        role,
        email: profile.email,
      });
      writeDb(db);
    }
  }

  async revokeStaffRole(userId: string, role: Role): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    if (userId === admin.id && role === 'admin') {
      throw new ApiError('Não pode remover o seu próprio acesso de administrador.', 'forbidden');
    }
    const roles = db.roles[userId] ?? [];
    db.roles[userId] = roles.filter((item) => item !== role);
    audit(db, admin.full_name, 'staff.role_revoked', 'user_roles', userId, 'Acesso removido', null, { role });
    writeDb(db);
  }

  async adminReports(): Promise<AdminReports> {
    const db = readDb();
    requireAdmin(db);
    const last24h = Date.now() - 24 * 60 * 60 * 1000;
    const last7d = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const since = (row: DistributionEventRow, from: number) => new Date(row.created_at).getTime() > from;
    const events24 = db.distributions.filter((row) => since(row, last24h));
    const count = (event: DistributionEvent, rows = events24) => rows.filter((row) => row.event === event).length;
    const watched = events24.reduce((sum, row) => sum + row.watched_seconds, 0);
    return {
      stores: {
        total: db.stores.length,
        active: db.stores.filter((store) => store.status === 'active').length,
        pending: db.stores.filter((store) => ['draft', 'payment_pending', 'under_review'].includes(store.status)).length,
        suspended: db.stores.filter((store) => store.status === 'suspended').length,
        rejected: db.stores.filter((store) => store.status === 'rejected').length,
      },
      joins: {
        confirmed_count: db.joinPayments.filter((row) => row.status === 'confirmed').length,
        confirmed_usd: db.joinPayments.filter((row) => row.status === 'confirmed').reduce((sum, row) => sum + row.amount_usd, 0),
        pending_count: db.joinPayments.filter((row) => ['initiated', 'proof_submitted', 'under_review'].includes(row.status)).length,
        rejected_count: db.joinPayments.filter((row) => row.status === 'rejected').length,
      },
      ads: {
        in_review: db.ads.filter((ad) => ['submitted', 'under_review'].includes(ad.status)).length,
        approved: db.ads.filter((ad) => ad.status === 'approved').length,
        active: db.ads.filter((ad) => ad.status === 'active').length,
        paused: db.ads.filter((ad) => ad.status === 'paused').length,
        rejected: db.ads.filter((ad) => ad.status === 'rejected').length,
      },
      distribution: {
        starts_24h: count('start'),
        completes_24h: count('complete'),
        abandons_24h: count('abandon'),
        complaints_24h: count('complaint'),
        starts_7d: db.distributions.filter((row) => row.event === 'start' && since(row, last7d)).length,
        avg_watched_seconds_24h: events24.length ? Math.round(watched / events24.length) : 0,
      },
      payouts: {
        verified: db.payoutAccounts.filter((row) => row.status === 'verified').length,
        pending: db.payoutAccounts.filter((row) => ['submitted', 'under_review'].includes(row.status)).length,
      },
    };
  }

  async nextAd(viewerRef: string): Promise<Ad | null> {
    const db = readDb();
    const rules = db.rules;
    const activeStoreIds = new Set(db.stores.filter((s) => s.status === 'active').map((s) => s.id));
    const candidates = db.ads
      .filter((a) => a.status === 'active' && activeStoreIds.has(a.store_id))
      .map((a) => {
        const served = db.distributions.filter((d) => d.ad_id === a.id && d.viewer_ref === viewerRef && d.event === 'start');
        const last = served[0]?.created_at ?? null;
        return {
          ad: hydrateAd(db, a),
          storeImpressions: db.ads
            .filter((x) => x.store_id === a.store_id)
            .reduce((sum, x) => sum + x.metrics.impressions, 0),
          lastServedAt: last ? new Date(last).getTime() : null,
        };
      });
    const servedInLastHour = new Map<string, number[]>();
    for (const row of db.distributions) {
      if (row.viewer_ref !== viewerRef || row.event !== 'start') continue;
      const list = servedInLastHour.get(row.ad_id) ?? [];
      list.push(new Date(row.created_at).getTime());
      servedInLastHour.set(row.ad_id, list);
    }
    const result = selectNextAd(candidates, rules, {
      viewerRef,
      now: Date.now(),
      servedInLastHour,
      totalServedLastHour: 0,
    });
    if (!result.ad) return null;
    const ad = db.ads.find((a) => a.id === result.ad!.id)!;
    ad.metrics.impressions += 1;
    ad.metrics.starts += 1;
    db.distributions.unshift({
      id: uid(),
      ad_id: ad.id,
      ad_title: ad.title,
      store_name: ad.store_name,
      event: 'start',
      watched_seconds: 0,
      viewer_ref: viewerRef,
      created_at: new Date().toISOString(),
    });
    writeDb(db);
    return hydrateAd(db, ad);
  }

  async recordAdEvent(adId: string, event: DistributionEvent, watchedSeconds: number, viewerRef: string): Promise<void> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    if (!ad) throw new ApiError('Anúncio não encontrado.', 'not_found');
    db.distributions.unshift({
      id: uid(),
      ad_id: adId,
      ad_title: ad.title,
      store_name: ad.store_name,
      event,
      watched_seconds: Math.max(0, Math.round(watchedSeconds)),
      viewer_ref: viewerRef,
      created_at: new Date().toISOString(),
    });
    if (event === 'complete') ad.metrics.completions += 1;
    if (event === 'abandon') ad.metrics.abandonments += 1;
    if (event === 'complaint') ad.metrics.complaints += 1;
    const totalWatched =
      ad.metrics.avg_watched_seconds * Math.max(1, ad.metrics.starts - 1) + Math.max(0, watchedSeconds);
    ad.metrics.avg_watched_seconds = Math.round(totalWatched / Math.max(1, ad.metrics.starts));
    writeDb(db);
  }

  async adMetrics(adId: string): Promise<AdMetrics> {
    const db = readDb();
    const ad = db.ads.find((a) => a.id === adId);
    return ad?.metrics ?? emptyMetrics();
  }

  async myReviews(storeId: string): Promise<AdReview[]> {
    const db = readDb();
    requireOwner(db, storeId);
    const adIds = new Set(db.ads.filter((a) => a.store_id === storeId).map((a) => a.id));
    return db.reviews.filter((r) => adIds.has(r.ad_id));
  }
}
