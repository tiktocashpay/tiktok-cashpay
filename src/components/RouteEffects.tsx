import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useReducedMotion } from './Motion';

const TITLES: Record<string, string> = {
  '/': 'PUBLYX — Publicidade organizada',
  '/mercado': 'Marketplace · PUBLYX',
  '/lojas': 'Lojas · PUBLYX',
  '/como-funciona': 'Como funciona · PUBLYX',
  '/aplicativo': 'Aplicativo · PUBLYX',
  '/entrar': 'Entrar · PUBLYX',
  '/registar': 'Criar conta · PUBLYX',
  '/ver': 'Ver anúncios · PUBLYX',
  '/app': 'Visão geral · PUBLYX',
  '/app/criar-loja': 'Criar loja · PUBLYX',
  '/app/assinatura': 'Assinatura · PUBLYX',
  '/app/atividade': 'Atividade · PUBLYX',
  '/app/compras': 'Compras · PUBLYX',
  '/app/carteira': 'Carteira · PUBLYX',
  '/app/afiliados': 'Afiliados · PUBLYX',
  '/app/perfil': 'Perfil · PUBLYX',
  '/app/loja': 'Painel da loja · PUBLYX',
  '/app/loja/anuncios': 'Anúncios · PUBLYX',
  '/app/loja/vendas': 'Vendas · PUBLYX',
  '/app/loja/recebimentos': 'Recebimentos · PUBLYX',
  '/app/loja/pagar-utilizadores': 'Pagar utilizadores · PUBLYX',
  '/app/loja/pacotes': 'Pacotes · PUBLYX',
  '/app/loja/compras': 'Compras de pacotes · PUBLYX',
  '/app/loja/relatorios': 'Relatórios · PUBLYX',
  '/app/loja/financas': 'Finanças · PUBLYX',
  '/app/publicidade-externa': 'Publicidade externa · PUBLYX',
  '/admin': 'Resumo · PUBLYX',
  '/admin/site': 'Conteúdo do site · PUBLYX',
  '/admin/empresa': 'Empresa e parceiros · PUBLYX',
  '/admin/videos': 'Catálogo de vídeos · PUBLYX',
  '/admin/lojas': 'Lojas · PUBLYX',
  '/admin/pagamentos': 'Assinaturas · PUBLYX',
  '/admin/planos': 'Planos, pacotes e câmbios · PUBLYX',
  '/admin/bancos': 'Bancos · PUBLYX',
  '/admin/moderacao': 'Moderação · PUBLYX',
  '/admin/distribuicao': 'Distribuição · PUBLYX',
  '/admin/qualidade': 'Qualidade · PUBLYX',
  '/admin/auditoria': 'Auditoria · PUBLYX',
  '/admin/recebimentos': 'Recebimentos · PUBLYX',
  '/admin/carteira': 'Carteira e levantamentos · PUBLYX',
  '/admin/obrigacoes': 'Obrigações das lojas · PUBLYX',
  '/admin/relatorios-financeiros': 'Relatórios financeiros · PUBLYX',
  '/admin/relatorios': 'Relatórios · PUBLYX',
  '/admin/utilizadores': 'Utilizadores · PUBLYX',
  '/admin/publicidade-externa': 'Publicidade externa · PUBLYX',
};

function titleFor(pathname: string) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/loja/')) return 'Loja · PUBLYX';
  if (pathname.startsWith('/publicidade/')) return 'Publicidade externa · PUBLYX';
  if (pathname.startsWith('/anuncio/')) return 'Anúncio · PUBLYX';
  return 'PUBLYX — Publicidade organizada';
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
