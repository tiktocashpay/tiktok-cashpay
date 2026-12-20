import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Eye,
  FileCheck2,
  Globe2,
  Landmark,
  Megaphone,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from 'lucide-react';
import type { CompanyPartner, CompanyProfile, PublicPlatformTerms } from '../types';
import { api } from '../lib/api';
import { formatMoney, formatUsd } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { publicAsset } from '../lib/assets';
import { usePricing } from '../lib/pricing';
import { PublicLayout } from '../components/PublicLayout';
import { Alert, Button } from '../components/ui';

const pt = {
  eyebrow: 'Transparência',
  title: 'Quem participa, como se paga e de onde vem cada valor.',
  subtitle:
    'Esta página explica as regras que estão no sistema. Não é uma promessa de retorno: é o mapa do anúncio, do pagamento, do câmbio e da responsabilidade de cada parte.',
  anchors: [
    { href: '#participante', label: 'Participante' },
    { href: '#pagamentos', label: 'Pagamentos' },
    { href: '#cambio', label: 'Câmbio e receita' },
    { href: '#anuncios', label: 'Anúncios' },
    { href: '#equipa', label: 'Equipa' },
    { href: '#airtm', label: 'AIRTM' },
    { href: '#app', label: 'Site e app' },
    { href: '#faq', label: 'Perguntas' },
  ],
  participant: {
    kicker: 'O centro da plataforma',
    title: 'O utilizador sem loja não é um detalhe. É o participante principal.',
    lead:
      'Não precisa de abrir uma loja para participar. Crie a conta, assista a anúncios aprovados e receba por conclusões validadas na carteira, na moeda da conta. Se quiser participar, também pode comprar uma oferta de revenda de uma loja e acompanhar o acumulado.',
    cards: [
      { title: 'Assista e receba', text: 'Cada conclusão validada gera uma recompensa na carteira. O valor por conclusão é definido pela plataforma e convertido para a moeda da conta.' },
      { title: 'Compre com regras', text: 'Pacotes têm preço, visualizações, duração e limite diário. O pagamento é feito diretamente à loja, com referência e comprovativo.' },
      { title: 'Receba fora da plataforma', text: 'O levantamento é pago para o método indicado no perfil. A TikTok CashPay registra o pedido e a decisão; não custodia o dinheiro.' },
    ],
    note:
      'O modelo paga à audiência por cada conclusão validada. Isso não é um rendimento fixo nem garantido: depende das conclusões, do pacote, da comissão e do câmbio. Comprar um pacote é comprar distribuição, não um investimento com retorno; a recompensa vai para quem assiste. Se o mesmo utilizador também assistir, recebe como participante — são fluxos separados.',
  },
  payments: {
    kicker: 'Pagamento entre utilizadores',
    title: 'O acordo acontece fora da plataforma. O registo fica dentro.',
    lead:
      'Quando um utilizador paga outro — uma loja a um participante, ou um comprador a uma loja — a TikTok CashPay não recebe, não guarda e não adianta esse dinheiro. A plataforma calcula a obrigação, mostra os dados de destino, exige uma referência e registra a confirmação.',
    steps: [
      { title: '1. A obrigação é calculada', text: 'O sistema apura o valor devido a partir das visualizações concluídas, da comissão da loja ou do preço do pacote. O valor aparece no painel de quem paga e no extrato de quem recebe.' },
      { title: '2. Os dados são mostrados', text: 'O beneficiário indica o contacto mobile no perfil. A loja vê o valor, o país e o número; o comprador vê a conta de recebimento verificada da loja.' },
      { title: '3. O pagamento é feito fora', text: 'A transferência é feita por mobile money, carteira local ou AIRTM, conforme o caso. A TikTok CashPay não intermedeia nem garante a transferência.' },
      { title: '4. A confirmação é registada', text: 'Quem pagou introduz a referência e marca como pago. O registo fica auditado com data, valor, referência e responsável. Se não houver pagamento, a obrigação continua pendente.' },
    ],
    warning:
      'Os comprovativos circulam exclusivamente dentro da plataforma. Por prevenção de fraude, são comprimidos, validados manualmente pelos lojistas e eliminados após 3 dias; permanece apenas o histórico. Regra importante: marcar “pago” não cria dinheiro e o registo só deve ser usado depois da transferência real. Divergências podem ser contestadas e ficam no histórico.',
    withdrawalsTitle: 'Levantamentos da carteira',
    withdrawalsText:
      'O participante pede o levantamento apenas na aplicação instalada. O financeiro analisa, aprova e paga para os dados indicados. O prazo e o limite são públicos e aparecem abaixo.',
  },
  exchange: {
    kicker: 'Câmbio e divisão da receita',
    title: 'O câmbio é o resultado do pagamento, não uma taxa escondida.',
    lead:
      'A plataforma publica as taxas de conversão usadas nos preços e nos créditos. O valor em moeda local é calculado a partir do valor de referência em USD e da taxa publicada. A taxa pode mudar entre o momento da compra e o momento do crédito. Nesta página, “plataforma” e “empresa” são a mesma parte: a TikTok CashPay. A loja é independente.',
    formulas: [
      { label: 'Preço do pacote', text: 'Preço de revenda definido pela loja, na moeda da oferta.' },
      { label: 'Loja recebe', text: 'Preço de revenda × comissão da loja (%).' },
      { label: 'Empresa / plataforma recebe', text: 'Preço de revenda − parte da loja.' },
      { label: 'Participante recebe', text: 'Conclusões validadas × recompensa por conclusão (USD) × câmbio da moeda da conta.' },
      { label: 'Loja paga à empresa', text: 'Conclusões validadas × taxa por conclusão (USD) × câmbio, quando aplicável.' },
    ],
    liveTitle: 'Valores publicados agora',
    liveNote: 'Estes valores vêm da configuração pública da plataforma e podem ser atualizados pela administração.',
    reward: 'Recompensa por conclusão',
    storeCharge: 'Taxa da loja por conclusão',
    limit: 'Limite por levantamento',
    fee: 'Taxa de levantamento',
    sla: 'Prazo de levantamento',
    rate: 'Câmbio da sua conta',
    auto: 'Remuneração automática',
    on: 'Ativa',
    off: 'Inativa',
  },
  ads: {
    kicker: 'De onde vêm os anúncios',
    title: 'O anúncio nasce numa loja ou numa empresa. Não aparece por magia.',
    lead:
      'A distribuição só usa inventário aprovado. Lojas ativas adicionam anúncios de empresas por um portal de publicidade com pedido, pagamento e revisão. A plataforma também pode operar anúncios próprios (casa).',
    sources: [
      { title: 'Lojas ativas', text: 'A loja partilha o portal com uma empresa, acompanha o pedido e confirma o recebimento. O anúncio passa por revisão antes de entrar na distribuição.' },
      { title: 'Empresas externas', text: 'O gestor de publicidade partilha um link de portal. A empresa preenche os dados, paga e envia comprovativo; a equipa revê o pedido.' },
      { title: 'Anúncios da casa', text: 'Campanhas internas da TikTok CashPay, sujeitas às mesmas regras de qualidade, frequência e auditoria.' },
    ],
    requirementsTitle: 'O que é necessário para enviar',
    requirements: [
      'Conta ativa. Para anúncios de loja, loja ativa e conta de recebimento verificada.',
      'Título (até 80 caracteres), descrição, categoria e preço na moeda da oferta.',
      'Link de vídeo reproduzível: TikTok (link completo), YouTube ou ficheiro MP4/WebM.',
      'Submissão para revisão. O anúncio só entra na distribuição depois de aprovado e ativo.',
      'Respeito pelas regras de conteúdo, frequência, limite diário e qualidade.',
    ],
    whereTitle: 'Onde os anúncios aparecem',
    where: [
      'No marketplace e nas páginas das lojas.',
      'Na área “Ver anúncios”, onde o participante conclui a visualização.',
      'Na app, com a mesma conta e o mesmo histórico.',
      'Em campanhas externas aprovadas e em destaques editoriais.',
    ],
    rejection: 'Links que não reproduzem, conteúdo enganoso ou campanhas sem condições claras podem ser rejeitados. A revisão é humana e fica registada.',
  },
  team: {
    kicker: 'A empresa e a equipa',
    title: 'Quem carrega o quê, dentro da plataforma.',
    lead:
      'A TikTok CashPay é operada por uma equipa com funções separadas. Nenhum papel concentra tudo: quem aprova conteúdo não decide finanças; quem paga não modera anúncios. As ações ficam auditadas.',
    roles: [
      { title: 'Administração', text: 'Define planos, pacotes, câmbios, permissões e regras de distribuição. Consulta a auditoria e responde pela operação.' },
      { title: 'Financeiro', text: 'Confirma assinaturas e compras, analisa levantamentos, reconcilia obrigações e paga os valores aprovados.' },
      { title: 'Moderação', text: 'Revê anúncios, vídeos e conteúdo. Aprova, rejeita ou pede alterações com motivo registado.' },
      { title: 'Suporte', text: 'Ajuda com conta, compras, comprovativos e estado dos pagamentos. Não aprova dinheiro nem modera anúncios.' },
      { title: 'Operação', text: 'Mantém catálogo, parceiros, lojas e distribuição. Acompanha qualidade, reclamações e prazos.' },
    ],
    contactTitle: 'Contacto da empresa',
    contactEmpty: 'Os contactos oficiais são publicados no rodapé do site quando configurados.',
  },
  airtm: {
    kicker: 'Parceria operacional',
    title: 'AIRTM: liquidação internacional com carteiras locais.',
    lead:
      'A AIRTM é o parceiro operacional para transferências em qualquer lugar do mundo através de carteiras locais e contactos autorizados. É o mecanismo que permite pagar ou receber onde a transferência bancária direta é lenta, cara ou indisponível.',
    points: [
      'A AIRTM executa a transferência; a TikTok CashPay não custodia os fundos.',
      'A disponibilidade depende do país, da carteira e das regras da AIRTM.',
      'O comprovativo e a referência ficam registados na plataforma para auditoria.',
    ],
    note: 'A parceria não elimina o risco de contraparte. Verifique sempre os dados de destino antes de transferir.',
  },
  app: {
    kicker: 'Site e aplicação',
    title: 'O site é a montra. A app é o uso diário.',
    lead:
      'A mesma conta, as mesmas regras e o mesmo histórico. O site serve para descobrir, comparar e perceber; a app serve para assistir, acompanhar a carteira e gerir a loja no dia a dia.',
    site: [
      'Catálogo público, tabelas, planos e transparência.',
      'Registo, compra de pacotes e envio de comprovativos.',
      'Gestão de loja, anúncios, finanças e auditoria.',
    ],
    app: [
      'Ver anúncios e concluir a audiência.',
      'Carteira, ganhos, atividade e levantamentos.',
      'Painel da loja e acompanhamento das campanhas.',
    ],
    note: 'A app não é outro produto: é a mesma plataforma com funções de uso diário. O download só aparece quando existe uma versão publicada.',
  },
  faqTitle: 'Perguntas directas',
  faq: [
    { q: 'Preciso de loja para ganhar?', a: 'Não. Pode criar conta, assistir a anúncios aprovados e receber por conclusões validadas. A loja é necessária para vender pacotes e adicionar anúncios de empresas.' },
    { q: 'A TikTok CashPay guarda o dinheiro do acordo?', a: 'Não. O acordo e a transferência entre utilizadores acontecem fora da plataforma. A plataforma calcula, mostra os dados, exige referência e registra a confirmação.' },
    { q: 'O retorno é garantido?', a: 'Não. O retorno-alvo é 2x, mas depende das conclusões validadas, da receita real, do pacote, da comissão e do câmbio. Não há promessa de duplicar valores.' },
    { q: 'Quando recebo por uma visualização?', a: 'A conclusão é registada pelo player. O crédito aparece na carteira depois do processamento; se o vídeo não concluir, não conta.' },
    { q: 'Como funciona o câmbio?', a: 'Os valores de referência são em USD. A plataforma publica a taxa usada para converter para a moeda da conta ou da oferta. A taxa pode mudar ao longo do tempo.' },
    { q: 'O que é a AIRTM?', a: 'É o parceiro operacional de liquidação internacional, com carteiras locais e contactos autorizados. A AIRTM executa a transferência; a plataforma não custodia os fundos.' },
  ],
  ctaTitle: 'Quer ver as regras aplicadas a um caso concreto?',
  ctaText: 'Compare pacotes, preços, recompensas e prazos antes de decidir.',
  ctaTables: 'Ver tabelas',
  ctaWatch: 'Ver anúncios',
  ctaRegister: 'Criar conta',
};

const en = {
  ...pt,
  eyebrow: 'Transparency',
  title: 'Who takes part, how payment works and where every amount comes from.',
  subtitle:
    'This page explains the rules already in the system. It is not a promise of returns: it is the map of the ad, the payment, the exchange rate and each party’s responsibility.',
  anchors: [
    { href: '#participante', label: 'Participant' },
    { href: '#pagamentos', label: 'Payments' },
    { href: '#cambio', label: 'FX & revenue' },
    { href: '#anuncios', label: 'Ads' },
    { href: '#equipa', label: 'Team' },
    { href: '#airtm', label: 'AIRTM' },
    { href: '#app', label: 'Site & app' },
    { href: '#faq', label: 'FAQ' },
  ],
  participant: {
    ...pt.participant,
    kicker: 'The centre of the platform',
    title: 'The user without a store is not a detail. They are the main participant.',
    lead:
      'You do not need a store to take part. Create an account, watch approved ads and earn for validated completions in your wallet, in your account currency. If you want to advertise, you can also buy a store package and follow the campaign.',
    cards: [
      { title: 'Watch and earn', text: 'Each validated completion creates a wallet reward. The amount per completion is set by the platform and converted to your account currency.' },
      { title: 'Buy with rules', text: 'Packages have a price, views, duration and daily limit. Payment goes directly to the store, with a reference and proof.' },
      { title: 'Get paid outside', text: 'Withdrawals are paid to the method in your profile. TikTok CashPay records the request and decision; it does not hold the money.' },
    ],
    note:
      'The model pays the audience for each validated completion. This is not fixed or guaranteed income: it depends on completions, the package, commission and the exchange rate. Buying a package buys distribution, not an investment with a return; the reward goes to the viewer. If the same user also watches, they earn as a participant — these are separate flows.',
  },
  payments: {
    ...pt.payments,
    kicker: 'User-to-user payment',
    title: 'The agreement happens outside the platform. The record stays inside.',
    lead:
      'When one user pays another — a store paying a participant, or a buyer paying a store — TikTok CashPay does not receive, hold or advance that money. The platform calculates the obligation, shows the destination details, requires a reference and records confirmation.',
    steps: [
      { title: '1. The obligation is calculated', text: 'The system works out the amount from completed views, store commission or package price. It appears in the payer’s panel and the recipient’s statement.' },
      { title: '2. Destination details are shown', text: 'The recipient enters a mobile contact in the profile. The store sees the amount, country and number; the buyer sees the store’s verified receiving account.' },
      { title: '3. Payment is made outside', text: 'The transfer is made by mobile money, local wallet or AIRTM, as applicable. TikTok CashPay does not intermediate or guarantee the transfer.' },
      { title: '4. Confirmation is recorded', text: 'The payer enters the reference and marks it paid. The record is audited with date, amount, reference and user. If no payment is made, the obligation remains pending.' },
    ],
    warning:
      'Proofs circulate only inside the platform. For fraud prevention, they are compressed, manually validated by stores and deleted after 3 days; only the history remains. Important: marking “paid” does not create money and must only be used after the real transfer. Disputes can be raised and remain in the history.',
    withdrawalsTitle: 'Wallet withdrawals',
    withdrawalsText:
      'The participant requests a withdrawal only in the installed app. Finance reviews, approves and pays to the details provided. The deadline and limit are public and shown below.',
  },
  exchange: {
    ...pt.exchange,
    kicker: 'FX and revenue split',
    title: 'The exchange rate is the result of the payment, not a hidden fee.',
    lead:
      'The platform publishes the conversion rates used in prices and credits. The local amount is calculated from the USD reference and the published rate. The rate can change between purchase and credit. On this page, “platform” and “company” are the same party: TikTok CashPay. The store is independent.',
    formulas: [
      { label: 'Package price', text: 'Resale price set by the store, in the offer currency.' },
      { label: 'Store receives', text: 'Resale price × store commission (%).' },
      { label: 'Company / platform receives', text: 'Resale price − store share.' },
      { label: 'Participant receives', text: 'Validated completions × reward per completion (USD) × account currency rate.' },
      { label: 'Store pays company', text: 'Validated completions × per-completion fee (USD) × rate, where applicable.' },
    ],
    liveTitle: 'Values published now',
    liveNote: 'These values come from the platform’s public configuration and can be updated by administration.',
    reward: 'Reward per completion',
    storeCharge: 'Store fee per completion',
    limit: 'Withdrawal limit',
    fee: 'Withdrawal fee',
    sla: 'Withdrawal deadline',
    rate: 'Your account rate',
    auto: 'Automatic rewards',
    on: 'On',
    off: 'Off',
  },
  ads: {
    ...pt.ads,
    kicker: 'Where ads come from',
    title: 'An ad starts in a store or a company. It does not appear by magic.',
    lead:
      'Distribution only uses approved inventory. Active stores create ads in their panel; external companies enter through an advertising portal with request, payment and review. The platform may also run its own house ads.',
    sources: [
      { title: 'Active stores', text: 'The store chooses a package, sets a price and publishes the ad with a video link. The ad goes through review before distribution.' },
      { title: 'External companies', text: 'The ad manager shares a portal link. The company fills in the details, pays and submits proof; the team reviews the request.' },
      { title: 'House ads', text: 'Internal TikTok CashPay campaigns, subject to the same quality, frequency and audit rules.' },
    ],
    requirementsTitle: 'What is needed to submit',
    requirements: [
      'Active account. For store ads, an active store and verified receiving account.',
      'Title (up to 80 characters), description, category and price in the offer currency.',
      'Playable video link: TikTok (full link), YouTube or MP4/WebM file.',
      'Submission for review. The ad only enters distribution after approval and activation.',
      'Compliance with content, frequency, daily limit and quality rules.',
    ],
    whereTitle: 'Where ads appear',
    where: [
      'In the marketplace and on store pages.',
      'In “Watch ads”, where the participant completes the view.',
      'In the app, with the same account and history.',
      'In approved external campaigns and editorial highlights.',
    ],
    rejection: 'Unplayable links, misleading content or campaigns without clear terms can be rejected. Review is human and recorded.',
  },
  team: {
    ...pt.team,
    kicker: 'The company and the team',
    title: 'Who handles what inside the platform.',
    lead:
      'TikTok CashPay is run by a team with separate duties. No role concentrates everything: content approvers do not decide finance; payers do not moderate ads. Actions are audited.',
    roles: [
      { title: 'Administration', text: 'Sets plans, packages, exchange rates, permissions and distribution rules. Reviews audit and owns the operation.' },
      { title: 'Finance', text: 'Confirms subscriptions and purchases, reviews withdrawals, reconciles obligations and pays approved amounts.' },
      { title: 'Moderation', text: 'Reviews ads, videos and content. Approves, rejects or requests changes with a recorded reason.' },
      { title: 'Support', text: 'Helps with accounts, purchases, proof and payment status. Does not approve money or moderate ads.' },
      { title: 'Operations', text: 'Maintains catalog, partners, stores and distribution. Tracks quality, complaints and deadlines.' },
    ],
    contactTitle: 'Company contact',
    contactEmpty: 'Official contacts are published in the site footer when configured.',
  },
  airtm: {
    ...pt.airtm,
    kicker: 'Operational partnership',
    title: 'AIRTM: international settlement with local wallets.',
    lead:
      'AIRTM is the operational partner for transfers anywhere in the world through local wallets and authorised contacts. It is the mechanism that allows paying or receiving where direct bank transfer is slow, expensive or unavailable.',
    points: [
      'AIRTM executes the transfer; TikTok CashPay does not hold the funds.',
      'Availability depends on the country, wallet and AIRTM rules.',
      'Proof and reference are recorded on the platform for audit.',
    ],
    note: 'The partnership does not remove counterparty risk. Always check destination details before transferring.',
  },
  app: {
    ...pt.app,
    kicker: 'Site and app',
    title: 'The site is the shop window. The app is daily use.',
    lead:
      'Same account, same rules and same history. The site is for discovering, comparing and understanding; the app is for watching, tracking the wallet and managing the store day to day.',
    site: [
      'Public catalog, tables, plans and transparency.',
      'Registration, package purchase and proof submission.',
      'Store management, ads, finance and audit.',
    ],
    app: [
      'Watch ads and complete the audience.',
      'Wallet, earnings, activity and withdrawals.',
      'Store panel and campaign tracking.',
    ],
    note: 'The app is not a different product: it is the same platform with daily-use functions. The download only appears when a version is published.',
  },
  faqTitle: 'Straight answers',
  faq: [
    { q: 'Do I need a store to earn?', a: 'No. You can create an account, watch approved ads and earn for validated completions. A store is needed to sell packages and publish your own ads.' },
    { q: 'Does TikTok CashPay hold the agreement money?', a: 'No. The agreement and transfer between users happen outside the platform. The platform calculates, shows details, requires a reference and records confirmation.' },
    { q: 'Is the return guaranteed?', a: 'No. The reward depends on validated completions, the package, commission and exchange rate. There is no promise of doubling money.' },
    { q: 'When do I get paid for a view?', a: 'The player records the completion. The credit appears in the wallet after processing; if the video does not complete, it does not count.' },
    { q: 'How does FX work?', a: 'Reference values are in USD. The platform publishes the rate used to convert to the account or offer currency. The rate can change over time.' },
    { q: 'What is AIRTM?', a: 'It is the operational international settlement partner, with local wallets and authorised contacts. AIRTM executes the transfer; the platform does not hold the funds.' },
  ],
  ctaTitle: 'Want to see the rules applied to a real case?',
  ctaText: 'Compare packages, prices, rewards and deadlines before deciding.',
  ctaTables: 'See tables',
  ctaWatch: 'Watch ads',
  ctaRegister: 'Create account',
};

function Heading({ kicker, title, lead, light = false }: { kicker: string; title: string; lead: string; light?: boolean }) {
  return (
    <div className="max-w-3xl">
      <p className={`site-kicker ${light ? 'site-kicker-light' : ''}`}>{kicker}</p>
      <h2 className={`mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.7rem] ${light ? 'text-white' : 'text-[#08080c]'}`}>{title}</h2>
      <p className={`mt-4 text-[14px] leading-7 ${light ? 'text-white/60' : 'text-[#52525b]'}`}>{lead}</p>
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-white/40">{label}</p>
      <p className="mt-2 font-display text-2xl text-white">{value}</p>
      {detail && <p className="mt-1 text-[11px] leading-5 text-white/45">{detail}</p>}
    </div>
  );
}

export function Transparency() {
  const { lang } = useI18n();
  const { format, rates, currency } = usePricing();
  const copy = lang === 'pt' ? pt : en;
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [partners, setPartners] = useState<CompanyPartner[]>([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.publicPlatformTerms(), api.companyProfile(), api.companyPartners()])
      .then(([termsResult, companyResult, partnersResult]) => {
        if (!active) return;
        if (termsResult.status === 'fulfilled') setTerms(termsResult.value);
        if (companyResult.status === 'fulfilled') setCompany(companyResult.value);
        if (partnersResult.status === 'fulfilled') setPartners(partnersResult.value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const airtm = partners.find((partner) => /airtm/i.test(partner.name));
  const rate = rates[currency] ?? 1;

  return (
    <PublicLayout wide>
      <section className="site-page-hero">
        <div className="container-wide py-14 sm:py-20">
          <p className="site-kicker site-kicker-light">{copy.eyebrow}</p>
          <h1 className="mt-4 max-w-5xl font-display text-3xl font-normal tracking-[-0.03em] text-white sm:text-5xl">{copy.title}</h1>
          <p className="mt-5 max-w-3xl text-base leading-relaxed text-white/60">{copy.subtitle}</p>
          <nav className="mt-8 flex flex-wrap gap-2" aria-label={copy.eyebrow}>
            {copy.anchors.map((item) => (
              <a key={item.href} href={item.href} className="rounded-full border border-white/15 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/70 transition hover:border-[#25f4ee] hover:text-[#25f4ee]">
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <section id="participante" className="bg-[#f3eee5] py-14 sm:py-20">
        <div className="container-wide">
          <Heading kicker={copy.participant.kicker} title={copy.participant.title} lead={copy.participant.lead} />
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {copy.participant.cards.map((card, index) => (
              <div key={card.title} className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#08080c] text-[#25f4ee]">
                  {index === 0 ? <Eye className="h-4 w-4" /> : index === 1 ? <Wallet className="h-4 w-4" /> : <Banknote className="h-4 w-4" />}
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-[#08080c]">{card.title}</h3>
                <p className="mt-2 text-[13px] leading-6 text-[#52525b]">{card.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 max-w-4xl border-l-2 border-[#fe2c55] pl-4 text-[13px] leading-6 text-[#52525b]">{copy.participant.note}</p>
        </div>
      </section>

      <section id="pagamentos" className="bg-[#fffcf7] py-14 sm:py-20">
        <div className="container-wide grid gap-10 lg:grid-cols-[0.4fr_0.6fr]">
          <Heading kicker={copy.payments.kicker} title={copy.payments.title} lead={copy.payments.lead} />
          <div>
            <ol className="border-t border-black/15">
              {copy.payments.steps.map((step) => (
                <li key={step.title} className="border-b border-black/10 py-5">
                  <p className="text-[14px] font-semibold text-[#08080c]">{step.title}</p>
                  <p className="mt-2 text-[13px] leading-6 text-[#52525b]">{step.text}</p>
                </li>
              ))}
            </ol>
            <Alert tone="warning" className="mt-5">{copy.payments.warning}</Alert>
            <div className="mt-4 rounded-2xl border border-black/10 bg-[#f3eee5] p-4">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-[#08080c]"><Landmark className="h-4 w-4 text-[#fe2c55]" /> {copy.payments.withdrawalsTitle}</p>
              <p className="mt-2 text-[12px] leading-6 text-[#52525b]">{copy.payments.withdrawalsText}</p>
              <Link to="/politica-pagamentos" className="mt-3 inline-flex border-b border-[#fe2c55]/40 pb-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#fe2c55]">
                Ver política completa
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="cambio" className="bg-[#08080c] py-14 text-white sm:py-20">
        <div className="container-wide">
          <Heading kicker={copy.exchange.kicker} title={copy.exchange.title} lead={copy.exchange.lead} light />
          <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="grid gap-3 sm:grid-cols-2">
              {copy.exchange.formulas.map((item) => (
                <div key={item.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#25f4ee]">{item.label}</p>
                  <p className="mt-2 text-[12px] leading-6 text-white/65">{item.text}</p>
                </div>
              ))}
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-white/70">{copy.exchange.liveTitle}</h3>
                <span className="h-2 w-2 rounded-full bg-[#25f4ee]" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Metric label={copy.exchange.reward} value={terms ? formatUsd(terms.reward_per_complete_usd) : '—'} detail={terms ? format(terms.reward_per_complete_usd) : undefined} />
                <Metric label={copy.exchange.storeCharge} value={terms ? formatUsd(terms.store_charge_per_complete_usd) : '—'} detail={terms ? format(terms.store_charge_per_complete_usd) : undefined} />
                <Metric label={copy.exchange.limit} value={terms ? format(terms.withdrawal_limit_usd) : '—'} detail="USD → local" />
                <Metric label={copy.exchange.fee} value={terms ? `${terms.withdrawal_fee_pct}%` : '—'} detail={copy.exchange.fee} />
                <Metric label={copy.exchange.sla} value={terms ? `${terms.withdrawal_sla_hours}h` : '—'} detail={copy.exchange.sla} />
                <Metric label={copy.exchange.rate} value={`1 USD = ${formatMoney(rate, currency)}`} detail={currency} />
              </div>
              <p className="mt-3 text-[11px] leading-5 text-white/40">
                {terms ? `${copy.exchange.auto}: ${terms.auto_reward_enabled ? copy.exchange.on : copy.exchange.off}. ` : ''}
                {copy.exchange.liveNote}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="anuncios" className="bg-[#f3eee5] py-14 sm:py-20">
        <div className="container-wide">
          <Heading kicker={copy.ads.kicker} title={copy.ads.title} lead={copy.ads.lead} />
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {copy.ads.sources.map((source, index) => (
              <div key={source.title} className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
                <span className="text-[#fe2c55]">{index === 0 ? <Building2 className="h-5 w-5" /> : index === 1 ? <Globe2 className="h-5 w-5" /> : <Megaphone className="h-5 w-5" />}</span>
                <h3 className="mt-4 text-[15px] font-semibold text-[#08080c]">{source.title}</h3>
                <p className="mt-2 text-[13px] leading-6 text-[#52525b]">{source.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#08080c]"><FileCheck2 className="h-4 w-4 text-[#fe2c55]" /> {copy.ads.requirementsTitle}</h3>
              <ul className="mt-4 space-y-3">
                {copy.ads.requirements.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12px] leading-6 text-[#52525b]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" /> {item}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#08080c]"><Eye className="h-4 w-4 text-[#fe2c55]" /> {copy.ads.whereTitle}</h3>
              <ul className="mt-4 space-y-3">
                {copy.ads.where.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12px] leading-6 text-[#52525b]"><ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fe2c55]" /> {item}</li>
                ))}
              </ul>
              <p className="mt-4 border-t border-black/10 pt-4 text-[11px] leading-5 text-[#71717a]">{copy.ads.rejection}</p>
            </div>
          </div>
        </div>
      </section>

      <section id="equipa" className="bg-[#fffcf7] py-14 sm:py-20">
        <div className="container-wide">
          <Heading kicker={copy.team.kicker} title={copy.team.title} lead={copy.team.lead} />
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {copy.team.roles.map((role) => (
              <div key={role.title} className="border-t border-black/15 pt-4">
                <Users className="h-4 w-4 text-[#fe2c55]" />
                <h3 className="mt-3 text-[13px] font-semibold text-[#08080c]">{role.title}</h3>
                <p className="mt-2 text-[12px] leading-6 text-[#52525b]">{role.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-black/10 bg-[#f3eee5] p-5">
            <p className="text-[13px] font-semibold text-[#08080c]">{copy.team.contactTitle}</p>
            {company?.email || company?.phone || company?.address ? (
              <div className="mt-2 space-y-1 text-[12px] text-[#52525b]">
                {company?.legal_name && <p>{company.legal_name}</p>}
                {company?.email && <p>{company.email}</p>}
                {company?.phone && <p>{company.phone}</p>}
                {company?.address && <p>{company.address}</p>}
              </div>
            ) : (
              <p className="mt-2 text-[12px] leading-6 text-[#52525b]">{copy.team.contactEmpty}</p>
            )}
          </div>
        </div>
      </section>

      <section id="airtm" className="bg-[#08080c] py-14 text-white sm:py-20">
        <div className="container-wide grid gap-8 lg:grid-cols-[0.42fr_0.58fr]">
          <Heading kicker={copy.airtm.kicker} title={copy.airtm.title} lead={copy.airtm.lead} light />
          <div>
            <div className="rounded-2xl border border-[#25f4ee]/25 bg-[#25f4ee]/[0.06] p-5">
              <div className="flex items-center gap-3">
                {airtm?.logo_url ? (
                  <span className="flex h-12 w-24 items-center justify-center rounded-lg bg-white p-2">
                    <img src={publicAsset(airtm.logo_url)} alt={airtm.name} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                  </span>
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#25f4ee] font-display text-sm text-[#08080c]">A</span>
                )}
                <div>
                  <p className={airtm?.logo_url ? 'sr-only' : 'text-sm font-semibold text-white'}>{airtm?.name ?? 'AIRTM'}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-[#25f4ee]">{airtm?.partnership_type ?? copy.airtm.kicker}</p>
                </div>
              </div>
              {airtm?.description && <p className="mt-4 text-[12px] leading-6 text-white/60">{airtm.description}</p>}
            </div>
            <ul className="mt-5 space-y-3">
              {copy.airtm.points.map((point) => (
                <li key={point} className="flex items-start gap-2 text-[12px] leading-6 text-white/60"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" /> {point}</li>
              ))}
            </ul>
            <p className="mt-4 border-t border-white/10 pt-4 text-[11px] leading-5 text-white/40">{copy.airtm.note}</p>
          </div>
        </div>
      </section>

      <section id="app" className="bg-[#f3eee5] py-14 sm:py-20">
        <div className="container-wide">
          <Heading kicker={copy.app.kicker} title={copy.app.title} lead={copy.app.lead} />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-[#08080c]"><Globe2 className="h-4 w-4 text-[#fe2c55]" /> Site</p>
              <ul className="mt-4 space-y-2">
                {copy.app.site.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12px] leading-6 text-[#52525b]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" />{item}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-[#08080c]"><Smartphone className="h-4 w-4 text-[#fe2c55]" /> App</p>
              <ul className="mt-4 space-y-2">
                {copy.app.app.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12px] leading-6 text-[#52525b]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" />{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-5 text-[#71717a]">{copy.app.note}</p>
        </div>
      </section>

      <section id="faq" className="bg-[#fffcf7] py-14 sm:py-20">
        <div className="container-wide grid gap-8 lg:grid-cols-[0.35fr_0.65fr]">
          <div>
            <p className="site-kicker">FAQ</p>
            <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">{copy.faqTitle}</h2>
          </div>
          <div className="divide-y divide-black/10 border-y border-black/10">
            {copy.faq.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-[14px] font-semibold text-[#08080c]">
                  {item.q}
                  <span className="text-[#fe2c55] transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 max-w-3xl text-[12px] leading-6 text-[#52525b]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#08080c] py-14 text-white sm:py-16">
        <div className="container-wide flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="site-kicker site-kicker-light">TikTok CashPay</p>
            <h2 className="mt-3 font-display text-[1.8rem] font-normal tracking-[-0.02em] sm:text-[2.4rem]">{copy.ctaTitle}</h2>
            <p className="mt-2 text-[13px] text-white/60">{copy.ctaText}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/tabelas"><Button className="site-cta text-white">{copy.ctaTables} <ArrowRight className="h-4 w-4" /></Button></Link>
            <Link to="/ver"><Button variant="secondary" className="border-white/15 bg-white/5 text-white hover:bg-white/10">{copy.ctaWatch}</Button></Link>
            <Link to="/registar"><Button variant="ghost" className="text-white/70 hover:text-white">{copy.ctaRegister}</Button></Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
