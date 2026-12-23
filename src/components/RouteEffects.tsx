import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { publicUrl } from '../lib/config';

const SITE_URL = publicUrl;

const TITLES: Record<string, string> = {
  '/': 'TikTok CashPay — Publicidade para quem participa',
  '/mercado': 'Marketplace · TikTok CashPay',
  '/planos': 'Planos e preços · TikTok CashPay',
  '/pacotes': 'Pacotes · TikTok CashPay',
  '/tabelas': 'Anúncios à venda, valores e prazos · TikTok CashPay',
  '/transparencia': 'Transparência, pagamentos e AIRTM · TikTok CashPay',
  '/lojas': 'Lojas · TikTok CashPay',
  '/como-funciona': 'Como funciona · TikTok CashPay',
  '/aplicativo': 'Aplicativo · TikTok CashPay',
  '/empresa': 'Empresa e parceiros · TikTok CashPay',
  '/participacao': 'Participação · TikTok CashPay',
  '/termos': 'Termos de utilização · TikTok CashPay',
  '/privacidade': 'Privacidade · TikTok CashPay',
  '/politica-pagamentos': 'Política de pagamentos e levantamentos · TikTok CashPay',
  '/demonstracao-pagamentos': 'Demonstração do fluxo de pagamento · TikTok CashPay',
  '/entrar': 'Entrar · TikTok CashPay',
  '/registar': 'Criar conta · TikTok CashPay',
  '/recuperar-password': 'Recuperar palavra-passe · TikTok CashPay',
  '/redefinir-password': 'Redefinir palavra-passe · TikTok CashPay',
  '/ver': 'Ver anúncios · TikTok CashPay',
  '/app': 'Feed · TikTok CashPay',
  '/app/visao-geral': 'Visão geral · TikTok CashPay',
  '/app/criar-loja': 'Criar loja · TikTok CashPay',
  '/app/assinatura': 'Assinatura · TikTok CashPay',
  '/app/adesao': 'Assinatura · TikTok CashPay',
  '/app/atividade': 'Atividade · TikTok CashPay',
  '/app/compras': 'Compras · TikTok CashPay',
  '/app/participacao': 'Participação · TikTok CashPay',
  '/app/pontos': 'Pontos · TikTok CashPay',
  '/app/carteira': 'Carteira · TikTok CashPay',
  '/app/afiliados': 'Afiliados · TikTok CashPay',
  '/app/perfil': 'Perfil · TikTok CashPay',
  '/app/seguranca': 'Segurança · TikTok CashPay',
  '/app/verificacao': 'Verificação · TikTok CashPay',
  '/app/loja': 'Painel da loja · TikTok CashPay',
  '/app/loja/anuncios': 'Anúncios · TikTok CashPay',
  '/app/loja/vendas': 'Vendas · TikTok CashPay',
  '/app/loja/recebimentos': 'Recebimentos · TikTok CashPay',
  '/app/loja/pagar-utilizadores': 'Pagar utilizadores · TikTok CashPay',
  '/app/loja/pacotes': 'Pacotes · TikTok CashPay',
  '/app/loja/compras': 'Compras de pacotes · TikTok CashPay',
  '/app/loja/relatorios': 'Relatórios · TikTok CashPay',
  '/app/loja/financas': 'Finanças · TikTok CashPay',
  '/app/publicidade-externa': 'Publicidade externa · TikTok CashPay',
  '/admin': 'Resumo · TikTok CashPay',
  '/admin/site': 'Conteúdo do site · TikTok CashPay',
  '/admin/empresa': 'Empresa e parceiros · TikTok CashPay',
  '/admin/videos': 'Catálogo de vídeos · TikTok CashPay',
  '/admin/banco-anuncios': 'Banco de anúncios · TikTok CashPay',
  '/admin/lojas': 'Lojas · TikTok CashPay',
  '/admin/pagamentos': 'Assinaturas · TikTok CashPay',
  '/admin/planos': 'Planos, pacotes e câmbios · TikTok CashPay',
  '/admin/feed-pago': 'Feed pago · TikTok CashPay',
  '/admin/bancos': 'Bancos · TikTok CashPay',
  '/admin/comunidade-cupoes': 'Comunidade e cupões · TikTok CashPay',
  '/admin/participacao': 'Participação · TikTok CashPay',
  '/admin/moderacao': 'Moderação · TikTok CashPay',
  '/admin/distribuicao': 'Distribuição · TikTok CashPay',
  '/admin/qualidade': 'Qualidade · TikTok CashPay',
  '/admin/auditoria': 'Auditoria · TikTok CashPay',
  '/admin/recebimentos': 'Recebimentos · TikTok CashPay',
  '/admin/carteira': 'Carteira e levantamentos · TikTok CashPay',
  '/admin/obrigacoes': 'Obrigações das lojas · TikTok CashPay',
  '/admin/relatorios-financeiros': 'Relatórios financeiros · TikTok CashPay',
  '/admin/relatorios': 'Relatórios · TikTok CashPay',
  '/admin/utilizadores': 'Utilizadores · TikTok CashPay',
  '/admin/kyc': 'KYC · TikTok CashPay',
  '/admin/risco': 'Risco e fraude · TikTok CashPay',
  '/admin/seguranca': 'Segurança · TikTok CashPay',
  '/admin/publicidade-externa': 'Publicidade externa · TikTok CashPay',
};

const DESCRIPTIONS: Record<string, string> = {
  '/': 'Publicidade para participantes, lojas e empresas: audiência validada, pacotes com regras, pagamentos diretos e câmbio publicado.',
  '/mercado': 'Explore anúncios aprovados de lojas independentes, com preço, categoria, país e ligação direta à loja.',
  '/lojas': 'Conheça as lojas ativas da TikTok CashPay, os seus anúncios e os pacotes de publicidade disponíveis.',
  '/planos': 'Compare planos de loja, limites de anúncios e preços na moeda do seu país.',
  '/pacotes': 'Escolha uma loja e consulte os pacotes de publicidade disponíveis, com preço, duração e condições.',
  '/tabelas': 'Tabelas públicas de anúncios à venda, preço, valor a receber pela loja, recompensa total e prazos de campanha.',
  '/transparencia': 'Quem participa, como um utilizador paga outro, como funciona o câmbio, a divisão da receita, a AIRTM e de onde vêm os anúncios.',
  '/como-funciona': 'Entenda o fluxo completo: conta, loja, anúncio, pagamento, distribuição, venda e recebimento.',
  '/aplicativo': 'Instale a aplicação TikTok CashPay e acompanhe anúncios, campanhas e recebimentos.',
  '/empresa': 'Dados da empresa TikTok CashPay, contactos e instituições parceiras que apoiam pagamentos e liquidação internacional.',
  '/participacao': 'Planos de participação, condições, declarações e regras de pagamento da TikTok CashPay.',
  '/termos': 'Termos de utilização da TikTok CashPay: conta, lojas, anúncios, pagamentos e responsabilidades.',
  '/privacidade': 'Política de privacidade da TikTok CashPay: dados recolhidos, finalidades, conservação e direitos.',
  '/politica-pagamentos':
    'Política de validação, pagamentos e levantamentos da TikTok CashPay: prazos, limites, estados e condições.',
  '/demonstracao-pagamentos':
    'Percorra as etapas do pagamento ao participante: valor, mobile money, comprovativo, validação manual e retenção de 3 dias.',
  '/entrar': 'Entre na sua conta TikTok CashPay para gerir loja, anúncios, compras e recebimentos.',
  '/registar': 'Crie a sua conta TikTok CashPay e candidate a sua loja ao marketplace de publicidade.',
  '/app/assinatura': 'Subscreva o plano da loja, envie o comprovativo e acompanhe a confirmação do pagamento.',
  '/app/pontos': 'Consulte os pontos do feed grátis, o progresso do bónus e o estado dos afiliados.',
  '/app/carteira': 'Consulte o saldo, os movimentos e os levantamentos da sua conta TikTok CashPay.',
  '/admin/pagamentos': 'Reveja assinaturas, comprovativos e confirmações de pagamento das lojas.',
  '/admin/recebimentos': 'Acompanhe recebimentos, levantamentos e obrigações financeiras das lojas.',
};

const DYNAMIC_PREFIXES = ['/loja/', '/anuncio/', '/publicidade/', '/pacotes/'];

function isDynamicRoute(pathname: string) {
  return DYNAMIC_PREFIXES.some((prefix) => pathname.startsWith(prefix) && pathname.length > prefix.length);
}

export function isKnownRoute(pathname: string) {
  const normalized = normalizedPath(pathname);
  return normalized === '/' || normalized in TITLES || isDynamicRoute(normalized);
}

function descriptionFor(pathname: string) {
  if (DESCRIPTIONS[pathname]) return DESCRIPTIONS[pathname];
  if (pathname.startsWith('/loja/')) return 'Loja independente na TikTok CashPay: anúncios, pacotes, preços e prazos.';
  if (pathname.startsWith('/anuncio/')) return 'Detalhe de um anúncio aprovado na TikTok CashPay, com preço, loja e informação de compra.';
  if (pathname.startsWith('/pacotes/')) return 'Confirme o pacote de publicidade, o valor, a duração e as condições antes de pagar.';
  if (!isKnownRoute(pathname)) return 'O endereço não existe ou foi movido. Volte ao início ou explore o marketplace.';
  return 'TikTok CashPay — publicidade para participantes, lojas e empresas, com pagamentos e câmbio publicados.';
}

const STATIC_PUBLIC = new Set([
  '/mercado',
  '/lojas',
  '/planos',
  '/tabelas',
  '/transparencia',
  '/como-funciona',
  '/aplicativo',
  '/empresa',
  '/participacao',
  '/termos',
  '/privacidade',
  '/politica-pagamentos',
  '/demonstracao-pagamentos',
]);

const NOINDEX = new Set([
  '/entrar',
  '/registar',
  '/recuperar-password',
  '/redefinir-password',
  '/ver',
]);

function normalizedPath(pathname: string) {
  return pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
}

function canonicalFor(pathname: string) {
  const normalized = normalizedPath(pathname);
  if (normalized === '/') return `${SITE_URL}/`;
  if (STATIC_PUBLIC.has(normalized)) return `${SITE_URL}${normalized}/`;
  return `${SITE_URL}${pathname}`;
}

function robotsFor(pathname: string) {
  const normalized = normalizedPath(pathname);
  if (!isKnownRoute(normalized)) return 'noindex,follow';
  if (NOINDEX.has(normalized)) return 'noindex,follow';
  if (normalized.startsWith('/app') || normalized.startsWith('/admin')) return 'noindex,follow';
  if (normalized.startsWith('/publicidade/') || normalized.startsWith('/pacotes/')) return 'noindex,follow';
  return 'index,follow';
}

function setMeta(attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setCanonical(href: string | null) {
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!href) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}

function titleFor(pathname: string) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/loja/')) return 'Loja · TikTok CashPay';
  if (pathname.startsWith('/publicidade/')) return 'Publicidade externa · TikTok CashPay';
  if (pathname.startsWith('/anuncio/')) return 'Anúncio · TikTok CashPay';
  if (pathname.startsWith('/pacotes/')) return 'Comprar pacote · TikTok CashPay';
  return 'Página não encontrada · TikTok CashPay';
}

export function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    const normalized = normalizedPath(pathname);
    const known = isKnownRoute(normalized);
    const title = titleFor(normalized);
    const description = descriptionFor(normalized);
    const url = known ? canonicalFor(pathname) : null;
    document.title = title;
    setMeta('name', 'description', description);
    setMeta('name', 'robots', robotsFor(pathname));
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', url ?? `${SITE_URL}/`);
    setMeta('property', 'og:locale', 'pt_PT');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    setCanonical(url);
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    } catch {
      window.scrollTo(0, 0);
    }
    const main = document.getElementById('main');
    if (main) main.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}
