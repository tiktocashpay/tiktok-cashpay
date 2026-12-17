import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useReducedMotion } from './Motion';

const TITLES: Record<string, string> = {
  '/': 'TikTok CashPay — Publicidade organizada',
  '/mercado': 'Marketplace · TikTok CashPay',
  '/lojas': 'Lojas · TikTok CashPay',
  '/como-funciona': 'Como funciona · TikTok CashPay',
  '/aplicativo': 'Aplicativo · TikTok CashPay',
  '/entrar': 'Entrar · TikTok CashPay',
  '/registar': 'Criar conta · TikTok CashPay',
  '/ver': 'Ver anúncios · TikTok CashPay',
  '/app': 'Feed · TikTok CashPay',
  '/app/visao-geral': 'Visão geral · TikTok CashPay',
  '/app/criar-loja': 'Criar loja · TikTok CashPay',
  '/app/assinatura': 'Assinatura · TikTok CashPay',
  '/app/atividade': 'Atividade · TikTok CashPay',
  '/app/compras': 'Compras · TikTok CashPay',
  '/app/carteira': 'Carteira · TikTok CashPay',
  '/app/afiliados': 'Afiliados · TikTok CashPay',
  '/app/perfil': 'Perfil · TikTok CashPay',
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
  '/admin/lojas': 'Lojas · TikTok CashPay',
  '/admin/pagamentos': 'Assinaturas · TikTok CashPay',
  '/admin/planos': 'Planos, pacotes e câmbios · TikTok CashPay',
  '/admin/bancos': 'Bancos · TikTok CashPay',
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
  '/admin/publicidade-externa': 'Publicidade externa · TikTok CashPay',
};

function titleFor(pathname: string) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/loja/')) return 'Loja · TikTok CashPay';
  if (pathname.startsWith('/publicidade/')) return 'Publicidade externa · TikTok CashPay';
  if (pathname.startsWith('/anuncio/')) return 'Anúncio · TikTok CashPay';
  return 'TikTok CashPay — Publicidade organizada';
}

export function RouteEffects() {
  const { pathname } = useLocation();
  const reduced = useReducedMotion();

  useEffect(() => {
    document.title = titleFor(pathname);
    try {
      window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
    const main = document.getElementById('main');
    if (main) main.focus({ preventScroll: true });
  }, [pathname, reduced]);

  return null;
}
