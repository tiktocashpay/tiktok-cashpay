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
    'O anunciante paga à empresa antes da campanha. A receita entra em três cofres: imposto, participantes e lucro. O participante entra grátis e recebe do cofre de participantes por tarefas validadas. Isto é o mapa do dinheiro, não uma promessa de retorno.',
  anchors: [
    { href: '#participante', label: 'Participante' },
    { href: '#modelo', label: 'Modelo e cofres' },
    { href: '#pagamentos', label: 'Pagamentos' },
    { href: '#cambio', label: 'Câmbio e receita' },
    { href: '#anuncios', label: 'Anúncios' },
    { href: '#equipa', label: 'Equipa' },
    { href: '#airtm', label: 'AIRTM' },
    { href: '#app', label: 'Site e app' },
    { href: '#faq', label: 'Perguntas' },
  ],
  participant: {
    kicker: 'Entrada gratuita',
    title: 'O participante entra grátis e recebe por tarefas reais.',
    lead:
      'Não precisa de abrir loja nem comprar pacote para começar. Crie a conta, veja, partilhe ou publique anúncios com prova e receba por cada tarefa validada. Se quiser ganhar mais, pode comprar um pacote semanal ou mensal. O valor da tarefa aparece antes de aceitar.',
    cards: [
      { title: 'Tarefas com valor à vista', text: 'Ver, partilhar ou publicar. O valor aparece antes de aceitar; a tarefa só é paga depois de validada.' },
      { title: 'Pacote é opcional', text: 'Sem pacote também ganha. O pacote semanal ou mensal aumenta o limite e o valor das tarefas, com preço e prazo à vista.' },
      { title: 'Pago pelo orçamento da empresa', text: 'A empresa paga primeiro. O pagamento sai do cofre de participantes, nunca de dinheiro que ainda não entrou.' },
    ],
    note:
      'O pagamento é feito a partir do orçamento que a empresa já financiou. Não é retorno de investimento nem rendimento fixo: depende de haver anúncios, tarefas validadas e saldo no cofre de participantes. O valor diário tem limite. Comprar um pacote compra distribuição e limite, não uma promessa de lucro.',
  },
  payments: {
    kicker: 'Do anunciante ao participante',
    title: 'A empresa recebe primeiro. O pagamento ao participante sai do cofre.',
    lead:
      'O anunciante transfere para a conta da empresa antes de a campanha começar. A empresa regista a entrada, divide a receita nos três cofres e paga ao participante a partir do cofre de participantes. A loja parceira recebe a comissão no seu cofre de lucro. Não há pagamento com dinheiro que ainda não entrou.',
    steps: [
      { title: '1. O anunciante paga à empresa', text: 'O valor do pacote entra na conta da empresa com referência e comprovativo. Só depois de confirmado é que a campanha fica ativa.' },
      { title: '2. A receita é dividida', text: 'A empresa separa imposto, participantes e lucro. A comissão da loja parceira sai do lucro e é creditada no cofre de lucro da loja.' },
      { title: '3. O participante conclui a tarefa', text: 'Ver, partilhar ou publicar. Partilha e publicação exigem prova; a equipa valida antes de pagar.' },
      { title: '4. O pagamento é registado', text: 'O valor sai do cofre de participantes para a carteira do participante. O registo fica auditado com tarefa, valor, moeda e responsável.' },
    ],
    warning:
      'O pagamento é pago a partir do orçamento já financiado, não é retorno de investimento. Se o cofre de participantes não tiver saldo, o pagamento não é criado. O valor diário tem limite. Os comprovativos são comprimidos, validados e eliminados após 3 dias; permanece o histórico.',
    withdrawalsTitle: 'Levantamentos da carteira',
    withdrawalsText:
      'O participante pede o levantamento apenas na aplicação instalada. O financeiro analisa, aprova e paga para os dados indicados. O prazo e o limite são públicos e aparecem abaixo.',
  },
  exchange: {
    kicker: 'Câmbio e divisão da receita',
    title: 'O câmbio é o resultado do pagamento, não uma taxa escondida.',
    lead:
      'A plataforma publica as taxas usadas nos preços e nos créditos. O valor em moeda local é calculado a partir do valor de referência em USD e da taxa publicada. A taxa pode mudar entre a compra e o crédito. “Plataforma” e “empresa” são a mesma parte: a TikTok CashPay. A loja é parceira independente.',
    formulas: [
      { label: 'Anunciante paga', text: 'Preço do pacote, pago à empresa antes da campanha.' },
      { label: 'Cofre de imposto', text: 'Percentagem da receita reservada para obrigações fiscais.' },
      { label: 'Cofre de participantes', text: 'Percentagem que paga as tarefas validadas.' },
      { label: 'Cofre de lucro', text: 'Percentagem da empresa; inclui a comissão da loja parceira.' },
      { label: 'Participante recebe', text: 'Valor da tarefa × câmbio da moeda da conta, depois de validada.' },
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
    { q: 'Preciso de pagar para começar?', a: 'Não. A entrada é gratuita: cria conta, vê, partilha ou publica anúncios com prova e recebe por tarefas validadas. O pacote semanal ou mensal é opcional e serve para ganhar mais.' },
    { q: 'Quem paga ao participante?', a: 'A empresa. O anunciante paga primeiro à empresa; a receita é dividida em imposto, participantes e lucro. O pagamento ao participante sai do cofre de participantes.' },
    { q: 'O retorno é garantido?', a: 'O pagamento é pago a partir do orçamento já financiado, não é retorno de investimento. Depende de haver anúncios, tarefas validadas e saldo no cofre de participantes. O valor diário tem limite.' },
    { q: 'Quando recebo por uma tarefa?', a: 'Ver é registado pelo player; partilhar e publicar exigem prova e validação. O crédito aparece na carteira depois da validação. Se a tarefa não for validada, não conta.' },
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
    'The advertiser pays the company before the campaign. Revenue enters three vaults: tax, participants and profit. Participants join free and are paid from the participants vault for validated tasks. This is the money map, not a promise of returns.',
  anchors: [
    { href: '#participante', label: 'Participant' },
    { href: '#modelo', label: 'Model & vaults' },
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
    kicker: 'Free entry',
    title: 'Participants join free and are paid for real tasks.',
    lead:
      'You do not need a store or a package to start. Create an account, watch, share or publish ads with proof and get paid for each validated task. To earn more, you can buy a weekly or monthly package. The task value is shown before you accept.',
    cards: [
      { title: 'Task value up front', text: 'Watch, share or publish. The value is shown before you accept; payment is released after validation.' },
      { title: 'Package is optional', text: 'You earn without a package. A weekly or monthly package raises your limit and task value, with price and term shown up front.' },
      { title: 'Paid from the company budget', text: 'The company pays first. Payment comes from the participants vault, never from money that has not arrived.' },
    ],
    note:
      'Payment comes from the budget the company has already funded. It is not an investment return or fixed income: it depends on ads, validated tasks and the participants vault balance. The daily amount is capped. Buying a package buys distribution and a limit, not a promise of profit.',
  },
  payments: {
    ...pt.payments,
    kicker: 'From advertiser to participant',
    title: 'The company receives first. Participant payment comes from the vault.',
    lead:
      'The advertiser transfers to the company account before the campaign starts. The company records the inflow, splits revenue into three vaults and pays the participant from the participants vault. The partner store receives its commission in its profit vault. No payment is made with money that has not arrived.',
    steps: [
      { title: '1. The advertiser pays the company', text: 'The package amount enters the company account with reference and proof. The campaign only goes live after confirmation.' },
      { title: '2. Revenue is split', text: 'The company separates tax, participants and profit. The partner store commission comes from profit and is credited to the store profit vault.' },
      { title: '3. The participant completes the task', text: 'Watch, share or publish. Shares and publications require proof; the team validates before paying.' },
      { title: '4. Payment is recorded', text: 'The amount leaves the participants vault for the participant wallet. The record is audited with task, amount, currency and user.' },
    ],
    warning:
      'Payment comes from the budget already funded; it is not an investment return. If the participants vault has no balance, no payment is created. The daily amount is capped. Proofs are compressed, validated and deleted after 3 days; the history remains.',
    withdrawalsTitle: 'Wallet withdrawals',
    withdrawalsText:
      'The participant requests a withdrawal only in the installed app. Finance reviews, approves and pays to the details provided. The deadline and limit are public and shown below.',
  },
  exchange: {
    ...pt.exchange,
    kicker: 'FX and revenue split',
    title: 'The exchange rate is the result of the payment, not a hidden fee.',
    lead:
      'The platform publishes the rates used in prices and credits. The local amount is calculated from the USD reference and the published rate. The rate can change between purchase and credit. “Platform” and “company” are the same party: TikTok CashPay. The store is an independent partner.',
    formulas: [
      { label: 'Advertiser pays', text: 'Package price, paid to the company before the campaign.' },
      { label: 'Tax vault', text: 'Share of revenue reserved for tax obligations.' },
      { label: 'Participants vault', text: 'Share that pays validated tasks.' },
      { label: 'Profit vault', text: 'Company share; includes the partner store commission.' },
      { label: 'Participant receives', text: 'Task value × account currency rate, after validation.' },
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
    { q: 'Do I need to pay to start?', a: 'No. Entry is free: create an account, watch, share or publish ads with proof and earn for validated tasks. The weekly or monthly package is optional and meant to earn more.' },
    { q: 'Who pays the participant?', a: 'The company. The advertiser pays the company first; revenue is split into tax, participants and profit. Participant payment comes from the participants vault.' },
    { q: 'Is the return guaranteed?', a: 'Payment comes from the budget already funded; it is not an investment return. It depends on ads, validated tasks and the participants vault balance. The daily amount is capped.' },
    { q: 'When do I get paid for a task?', a: 'Views are recorded by the player; shares and publications require proof and validation. The credit appears in the wallet after validation. If the task is not validated, it does not count.' },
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

      <section id="modelo" className="bg-[#08080c] py-14 text-white sm:py-20">
        <div className="container-wide">
          <Heading light kicker="Modelo e cofres" title="A empresa recebe primeiro. Só depois paga." lead="O valor do anunciante entra na conta da empresa e é dividido em três cofres. O pagamento ao participante sai do cofre de participantes. A loja parceira recebe a comissão no cofre de lucro." />
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Imposto', value: terms?.company_vault_tax_pct ?? 20, text: 'Reservado para obrigações fiscais.' },
              { label: 'Participantes', value: terms?.company_vault_participants_pct ?? 60, text: 'Paga as tarefas validadas.' },
              { label: 'Lucro', value: terms?.company_vault_profit_pct ?? 20, text: 'Inclui a comissão da loja parceira.' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-white/40">{item.label}</p>
                <p className="mt-3 font-display text-4xl leading-none text-white">{item.value}%</p>
                <p className="mt-2 text-[12px] leading-6 text-white/55">{item.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 max-w-4xl text-[12px] leading-6 text-white/50">
            Sem anúncios pagos não há receita, tarefas nem pagamentos. O pacote semanal ou mensal é opcional. A comissão da loja parceira é uma percentagem definida pela administração e aparece no painel da loja.
          </p>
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
