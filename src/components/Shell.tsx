import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Building2,
  Clapperboard,
  ClipboardCheck,
  CreditCard,
  Flag,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  Package,
  PieChart,
  Receipt,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store as StoreIcon,
  UserRound,
  Users,
  Wallet,
  ReceiptText,
  History,
  ImagePlus,
  X,
} from 'lucide-react';
import type { Store } from '../types';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { JOIN_STATUS, STORE_STATUS } from '../lib/format';
import { useAuth } from '../lib/auth';
import { pickStore } from '../lib/storeSelection';
import {
  canFinance as userCanFinance,
  canViewModeration,
  isAdmin as userIsAdmin,
  isStaff as userIsStaff,
} from '../lib/permissions';
import { Brand } from './Brand';
import { VerificationPrompt } from './VerificationPrompt';
import { PageTransition } from './Motion';
import { useFocusTrap } from '../lib/useFocusTrap';
import { useSafeBack } from '../lib/useSafeBack';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

interface NavGroup {
  section: string;
  links: NavItem[];
}

interface Notice {
  id: string;
  label: string;
  to: string;
}

function NotificationsBell({
  store,
  isStaff,
  canFinance,
  canModerateView,
  userId,
}: {
  store: Store | null;
  isStaff: boolean;
  canFinance: boolean;
  canModerateView: boolean;
  userId: string;
}) {
  const [open, setOpen] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    let active = true;
    async function load() {
      const next: Notice[] = [];
      try {
        const payments = await api.myJoinPayments();
        const pending = payments.find(
          (item) => item.requested_by === userId && ['proof_submitted', 'under_review'].includes(item.status),
        );
        if (pending) {
          next.push({
            id: `join-${pending.id}`,
            label: `Assinatura ${JOIN_STATUS[pending.status].label.toLowerCase()}`,
            to: '/app/assinatura',
          });
        }
      } catch {
        /* sem sessão ou sem dados */
      }
      try {
        const participation = await api.myParticipationSummary();
        const required = participation.purchases.filter((row) => row.declaration_status === 'required');
        if (required.length > 0) {
          next.push({
            id: 'participation-declaration',
            label: `Declaração de rendimentos obrigatória (${required.length})`,
            to: '/app/participacao',
          });
        }
      } catch {
        /* participação indisponível ou desativada */
      }
      if (isStaff) {
        try {
          const overview = await api.adminOverview();
          if (overview.pending_stores > 0) {
            next.push({
              id: 'pending-stores',
              label: `${overview.pending_stores} pedido(s) de loja por rever`,
              to: '/admin/lojas',
            });
          }
          if (canFinance && overview.pending_payments > 0) {
            next.push({
              id: 'pending-payments',
              label: `${overview.pending_payments} assinatura(ões) por verificar`,
              to: '/admin/pagamentos',
            });
          }
          if (canModerateView && overview.ads_in_review > 0) {
            next.push({
              id: 'ads-review',
              label: `${overview.ads_in_review} anúncio(s) em moderação`,
              to: '/admin/moderacao',
            });
          }
          if (overview.open_complaints > 0) {
            next.push({
              id: 'complaints',
              label: `${overview.open_complaints} reclamação(ões) registadas`,
              to: '/admin/qualidade',
            });
          }
        } catch {
          /* perfil sem acesso administrativo */
        }
      }
      if (store) {
        try {
          const dashboard = await api.storeDashboard(store.id);
          if (store.status !== 'active') {
            next.push({
              id: 'store-status',
              label: `Loja ${STORE_STATUS[store.status].label.toLowerCase()}`,
              to: '/app/loja',
            });
          }
          if (!dashboard.subscription_active) {
            next.push({
              id: 'subscription-expired',
              label: 'Assinatura expirada — renove para publicar',
              to: '/app/loja',
            });
          }
          if (dashboard.ads_pending > 0) {
            next.push({
              id: 'ads-pending',
              label: `${dashboard.ads_pending} anúncio(s) em revisão`,
              to: '/app/loja/anuncios',
            });
          }
          if (dashboard.payout_status !== 'verified') {
            next.push({
              id: 'payout',
              label: 'Conta de recepção por verificar',
              to: '/app/loja/recebimentos',
            });
          }
        } catch {
          /* sem acesso à loja */
        }
      }
      if (active) setNotices(next);
    }
    void load();
    return () => {
      active = false;
    };
  }, [canFinance, canModerateView, isStaff, store, userId]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Notificações"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 hover:text-white"
      >
        <Bell className="h-4 w-4" />
        {notices.length > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {notices.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
          <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Notificações</p>
          {notices.length === 0 ? (
            <p className="px-2 py-3 text-sm text-slate-500">Sem notificações neste momento.</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {notices.map((notice) => (
                <li key={notice.id}>
                  <Link
                    to={notice.to}
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {notice.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const userTabs: NavItem[] = [
  { to: '/app', label: 'Início', icon: <Clapperboard className="h-5 w-5" />, end: true },
  { to: '/mercado', label: 'Marketplace', icon: <ShoppingBag className="h-5 w-5" /> },
  { to: '/app/carteira', label: 'Carteira', icon: <Wallet className="h-5 w-5" /> },
  { to: '/app/atividade', label: 'Atividade', icon: <History className="h-5 w-5" /> },
  { to: '/app/perfil', label: 'Perfil', icon: <UserRound className="h-5 w-5" /> },
];

function MobileTabBar({
  dark = false,
  alwaysVisible = false,
  tabs = userTabs,
}: {
  dark?: boolean;
  alwaysVisible?: boolean;
  tabs?: NavItem[];
}) {

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-w-0 flex-1 flex-col items-center gap-1 px-1 py-2 text-[10px] font-semibold transition sm:text-[11px] ${
      isActive
        ? dark
          ? 'text-[#25f4ee]'
          : 'text-navy-900'
        : dark
          ? 'text-white/60 hover:text-white'
          : 'text-slate-500 hover:text-navy-800'
    }`;

  return (
    <nav
      aria-label="Navegação rápida"
      className={`fixed inset-x-0 bottom-0 z-40 border-t ${
        dark
          ? 'border-white/10 bg-[#050507]/85 text-white shadow-[0_-12px_30px_rgba(0,0,0,0.35)]'
          : 'border-line bg-white/95 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]'
      } ${alwaysVisible ? '' : 'lg:hidden'}`}
      style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-2">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={tabClass}>
            {tab.icon}
            <span className="truncate">{tab.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function Shell({
  children,
  immersive = false,
  adminArea,
}: {
  children: ReactNode;
  immersive?: boolean;
  adminArea?: boolean;
}) {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [stores, setStores] = useState<Store[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(menuOpen, drawerRef);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .myStores()
      .then((rows) => {
        if (active) setStores(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const location = useLocation();
  const isAdminArea = adminArea ?? (location.pathname === '/admin' || location.pathname.startsWith('/admin/'));
  const backFallback = location.pathname.startsWith('/admin')
    ? '/admin'
    : location.pathname.startsWith('/app')
      ? '/app'
      : '/';
  const goBack = useSafeBack(backFallback);
  const showBack = location.pathname !== '/' && location.pathname !== '/app' && location.pathname !== '/admin';
  const store = pickStore(stores, searchParams.get('store'));
  const isStaff = Boolean(user && userIsStaff(user.roles));
  const canFinance = Boolean(user && userCanFinance(user.roles));
  const canModerateView = Boolean(user && canViewModeration(user.roles));
  const isAdmin = Boolean(user && userIsAdmin(user.roles));

  const accountGroup: NavGroup = {
    section: 'Conta',
    links: [
      { to: '/app', label: 'Feed', icon: <Clapperboard className="h-4 w-4" />, end: true },
      { to: '/app/visao-geral', label: 'Visão geral', icon: <LayoutDashboard className="h-4 w-4" /> },
      { to: '/app/atividade', label: 'Atividade', icon: <History className="h-4 w-4" /> },
      { to: '/app/compras', label: 'Compras', icon: <Package className="h-4 w-4" /> },
      { to: '/app/participacao', label: 'Participação', icon: <PieChart className="h-4 w-4" /> },
      { to: '/app/pontos', label: 'Pontos', icon: <Sparkles className="h-4 w-4" /> },
      { to: '/app/carteira', label: 'Carteira', icon: <Wallet className="h-4 w-4" /> },
      { to: '/app/afiliados', label: 'Afiliados', icon: <Users className="h-4 w-4" /> },
      ...(store ? [] : [{ to: '/app/criar-loja', label: 'Criar loja', icon: <StoreIcon className="h-4 w-4" /> }]),
      { to: '/app/verificacao', label: 'Verificação', icon: <ShieldCheck className="h-4 w-4" /> },
      { to: '/app/seguranca', label: 'Segurança', icon: <ShieldCheck className="h-4 w-4" /> },
      { to: '/app/perfil', label: 'Perfil', icon: <UserRound className="h-4 w-4" /> },
    ],
  };

  const storeGroup: NavGroup | null = store
    ? {
        section: 'Minha loja',
        links: [
          { to: '/app/loja', label: 'Painel', icon: <StoreIcon className="h-4 w-4" />, end: true },
          { to: '/app/loja/anuncios', label: store.is_house ? 'Anúncios da plataforma' : 'Anúncios de empresas', icon: <Megaphone className="h-4 w-4" /> },
          { to: '/app/loja/vendas', label: 'Vendas', icon: <Receipt className="h-4 w-4" /> },
          { to: '/app/loja/recebimentos', label: 'Recebimentos', icon: <Landmark className="h-4 w-4" /> },
          { to: '/app/loja/pagar-utilizadores', label: 'Pagar utilizadores', icon: <Users className="h-4 w-4" /> },
          { to: '/app/loja/pacotes', label: 'Pacotes', icon: <Package className="h-4 w-4" /> },
          { to: '/app/loja/compras', label: 'Compras', icon: <Receipt className="h-4 w-4" /> },
          { to: '/app/loja/relatorios', label: 'Relatórios', icon: <BarChart3 className="h-4 w-4" /> },
          { to: '/app/loja/financas', label: 'Finanças', icon: <Wallet className="h-4 w-4" /> },
          { to: '/app/publicidade-externa', label: 'Publicidade externa', icon: <Megaphone className="h-4 w-4" /> },
        ],
      }
    : null;

  const adminGroups: NavGroup[] = [];
  if (isStaff) {
    adminGroups.push({
      section: 'Operação',
      links: [
        { to: '/admin', label: 'Resumo', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/admin/lojas', label: 'Lojas', icon: <Building2 className="h-4 w-4" /> },
        ...(isAdmin
          ? [{ to: '/admin/banco-anuncios', label: 'Banco de anúncios', icon: <Clapperboard className="h-4 w-4" /> }]
          : []),
        ...(canModerateView
          ? [{ to: '/admin/moderacao', label: 'Moderação', icon: <ClipboardCheck className="h-4 w-4" /> }]
          : []),
        ...(isAdmin
          ? [{ to: '/admin/distribuicao', label: 'Distribuição', icon: <SlidersHorizontal className="h-4 w-4" /> }]
          : []),
        { to: '/admin/qualidade', label: 'Qualidade', icon: <Flag className="h-4 w-4" /> },
        { to: '/admin/publicidade-externa', label: 'Publicidade externa', icon: <Megaphone className="h-4 w-4" /> },
      ],
    });

    if (canFinance) {
      adminGroups.push({
        section: 'Financeiro',
        links: [
          { to: '/admin/pagamentos', label: 'Assinaturas', icon: <CreditCard className="h-4 w-4" /> },
          { to: '/admin/comunidade-cupoes', label: 'Comunidade e cupões', icon: <Users className="h-4 w-4" /> },
          { to: '/admin/participacao', label: 'Participação', icon: <PieChart className="h-4 w-4" /> },
          { to: '/admin/planos', label: 'Planos, pacotes e câmbios', icon: <Package className="h-4 w-4" /> },
          { to: '/admin/feed-pago', label: 'Feed pago', icon: <Wallet className="h-4 w-4" /> },
          { to: '/admin/bancos', label: 'Bancos', icon: <Landmark className="h-4 w-4" /> },
          { to: '/admin/risco', label: 'Risco e fraude', icon: <ShieldAlert className="h-4 w-4" /> },
          { to: '/admin/kyc', label: 'KYC', icon: <ShieldCheck className="h-4 w-4" /> },
          { to: '/admin/recebimentos', label: 'Recebimentos', icon: <Wallet className="h-4 w-4" /> },
          { to: '/admin/carteira', label: 'Carteira', icon: <Wallet className="h-4 w-4" /> },
          { to: '/admin/obrigacoes', label: 'Obrigações', icon: <ReceiptText className="h-4 w-4" /> },
          { to: '/admin/relatorios-financeiros', label: 'Relatórios', icon: <BarChart3 className="h-4 w-4" /> },
        ],
      });
    }

    if (isAdmin) {
      adminGroups.push({
        section: 'Conteúdo',
        links: [
          { to: '/admin/site', label: 'Site e vídeo', icon: <ImagePlus className="h-4 w-4" /> },
          { to: '/admin/empresa', label: 'Empresa e parceiros', icon: <Building2 className="h-4 w-4" /> },
          { to: '/admin/videos', label: 'Catálogo de vídeos', icon: <Clapperboard className="h-4 w-4" /> },
        ],
      });
    }

    adminGroups.push({
      section: 'Sistema',
      links: [
        { to: '/admin/seguranca', label: 'Segurança', icon: <ShieldCheck className="h-4 w-4" /> },
        { to: '/admin/auditoria', label: 'Auditoria', icon: <ScrollText className="h-4 w-4" /> },
        { to: '/admin/relatorios', label: 'Relatórios', icon: <BarChart3 className="h-4 w-4" /> },
        ...(isAdmin
          ? [{ to: '/admin/utilizadores', label: 'Utilizadores', icon: <Users className="h-4 w-4" /> }]
          : []),
      ],
    });
  }

  const groups: NavGroup[] = isAdminArea
    ? adminGroups
    : [
        accountGroup,
        ...(storeGroup ? [storeGroup] : []),
        ...(isStaff
          ? [
              {
                section: 'Administração',
                links: [{ to: '/admin', label: 'Painel administrativo', icon: <ShieldCheck className="h-4 w-4" /> }],
              },
            ]
          : []),
      ];

  const adminServices: NavItem[] = [
    { to: '/admin', label: 'Resumo', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/admin/lojas', label: 'Lojas', icon: <Building2 className="h-4 w-4" /> },
    ...(canFinance ? [{ to: '/admin/pagamentos', label: 'Pagamentos', icon: <CreditCard className="h-4 w-4" /> }] : []),
    ...(canFinance ? [{ to: '/admin/risco', label: 'Risco', icon: <ShieldAlert className="h-4 w-4" /> }] : []),
    ...(canModerateView
      ? [{ to: '/admin/moderacao', label: 'Moderação', icon: <ClipboardCheck className="h-4 w-4" /> }]
      : []),
    { to: '/admin/seguranca', label: 'Segurança', icon: <ShieldCheck className="h-4 w-4" /> },
    { to: '/admin/auditoria', label: 'Auditoria', icon: <ScrollText className="h-4 w-4" /> },
  ];

  const adminMobileTabs: NavItem[] = [
    { to: '/admin', label: 'Resumo', icon: <LayoutDashboard className="h-5 w-5" />, end: true },
    { to: '/admin/lojas', label: 'Lojas', icon: <Building2 className="h-5 w-5" /> },
    ...(canFinance
      ? [{ to: '/admin/pagamentos', label: 'Pagamentos', icon: <CreditCard className="h-5 w-5" /> }]
      : [{ to: '/admin/qualidade', label: 'Qualidade', icon: <Flag className="h-5 w-5" /> }]),
    ...(canModerateView
      ? [{ to: '/admin/moderacao', label: 'Moderação', icon: <ClipboardCheck className="h-5 w-5" /> }]
      : []),
    { to: '/admin/seguranca', label: 'Segurança', icon: <ShieldCheck className="h-5 w-5" /> },
  ];

  const navLink = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
      isActive ? 'bg-[#fe2c55]/15 text-white ring-1 ring-inset ring-[#fe2c55]/30' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  const renderNav = (onNavigate?: () => void) => (
    <nav className="mt-6 flex-1 space-y-6" aria-label="Navegação da área reservada">
      {groups.map((group) => (
        <div key={group.section}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{group.section}</p>
          <div className="mt-2 space-y-1">
            {group.links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} onClick={onNavigate} className={navLink}>
                {link.icon}
                {link.label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  const signOutButton = (onNavigate?: () => void) => (
    <button
      type="button"
      onClick={() => {
        onNavigate?.();
        void signOut().then(() => navigate('/'));
      }}
      className="mt-3 flex items-center gap-2 text-sm text-slate-300 hover:text-white"
    >
      <LogOut className="h-4 w-4" /> Terminar sessão
    </button>
  );

  const accountFooter = (onNavigate?: () => void) => (
    <div className="mt-6 border-t border-white/10 pt-4">
      <p className="truncate text-sm font-medium text-white">{user?.full_name || user?.email}</p>
      <p className="truncate text-xs text-slate-400">{user?.email}</p>
      {signOutButton(onNavigate)}
    </div>
  );

  const adminFooter = (onNavigate?: () => void) => (
    <div className="mt-6 border-t border-white/10 pt-4">
      <p className="px-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Serviços</p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {adminServices.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            onClick={onNavigate}
            className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-2 text-[11px] font-medium text-slate-300 transition hover:border-[#fe2c55]/40 hover:bg-white/5 hover:text-white"
          >
            {link.icon}
            <span className="truncate">{link.label}</span>
          </NavLink>
        ))}
      </div>
      <Link
        to="/app"
        onClick={onNavigate}
        className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 px-2 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Área do utilizador
      </Link>
      <div className="mt-4 border-t border-white/10 pt-3">
        <p className="truncate text-sm font-medium text-white">{user?.full_name || user?.email}</p>
        <p className="truncate text-xs text-slate-400">{user?.email}</p>
        {signOutButton(onNavigate)}
      </div>
    </div>
  );

  const drawer = menuOpen ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside
            id="mobile-nav"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            tabIndex={-1}
            className="absolute inset-y-0 left-0 flex w-[min(86vw,20rem)] animate-slide-in-left flex-col overflow-y-auto bg-[#050507] px-4 py-5 shadow-pop"
          >
            <div className="flex items-center justify-between">
              <div onClick={() => setMenuOpen(false)}>
                <Brand light to={isAdminArea ? '/admin' : '/'} />
              </div>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMenuOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 pl-10 text-[11px] uppercase tracking-widest text-slate-500">
              {isAdminArea ? 'Administração' : 'Plataforma'}
            </p>
            {renderNav(() => setMenuOpen(false))}
            {isAdminArea ? adminFooter(() => setMenuOpen(false)) : accountFooter(() => setMenuOpen(false))}
          </aside>
        </div>
  ) : null;

  if (immersive) {
    return (
      <div className="min-h-[100dvh] bg-[#050507]">
        <VerificationPrompt />
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy-900 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          {t('nav.skip')}
        </a>
        {drawer}
        <main id="main" tabIndex={-1} className="h-[100dvh] w-full overflow-hidden">
          {children}
        </main>
        <div className="fixed right-3 top-3 z-30 flex items-center gap-1.5">
          <NotificationsBell
            store={store}
            isStaff={Boolean(user && userIsStaff(user.roles))}
            canFinance={Boolean(user && userCanFinance(user.roles))}
            canModerateView={Boolean(user && canViewModeration(user.roles))}
            userId={user?.id ?? ''}
          />
          <button
            type="button"
            aria-label="Abrir menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#050507]/55 text-white backdrop-blur transition hover:bg-white/10"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
        <MobileTabBar dark alwaysVisible tabs={isAdminArea ? adminMobileTabs : userTabs} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      <VerificationPrompt />
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy-900 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('nav.skip')}
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-[#050507] px-4 py-5 lg:flex">
        <Brand light to={isAdminArea ? '/admin' : '/'} />
        <p className="mt-1 pl-10 text-[11px] uppercase tracking-widest text-slate-500">
          {isAdminArea ? 'Administração' : 'Plataforma'}
        </p>
        {renderNav()}
        {isAdminArea ? adminFooter() : accountFooter()}
      </aside>

      {drawer}

      <div className="lg:pl-64">
        <header className="brand-bar sticky top-0 z-20" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="relative z-10 flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-1.5">
              {showBack && (
                <button
                  type="button"
                  aria-label="Voltar à rota anterior"
                  onClick={goBack}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              )}
              <div className="min-w-0 lg:hidden">
                <Brand light to={isAdminArea ? '/admin' : '/'} />
              </div>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <NotificationsBell
                store={isAdminArea ? null : store}
                isStaff={isStaff}
                canFinance={canFinance}
                canModerateView={canModerateView}
                userId={user?.id ?? ''}
              />
              {isAdminArea ? (
                <>
                  <Link
                    to="/"
                    className="hidden rounded-full px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white sm:block"
                  >
                    Ver site
                  </Link>
                  <Link
                    to="/app"
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Área do utilizador
                  </Link>
                </>
              ) : null}
              <button
                type="button"
                aria-label="Abrir menu"
                aria-expanded={menuOpen}
                aria-controls="mobile-nav"
                onClick={() => setMenuOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 hover:text-white lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className={`mx-auto w-full px-4 pb-28 pt-6 sm:px-6 sm:pb-28 sm:pt-8 lg:pb-8 ${
            isAdminArea ? 'max-w-7xl' : 'max-w-6xl'
          }`}
        >
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
      <MobileTabBar tabs={isAdminArea ? adminMobileTabs : userTabs} />
    </div>
  );
}
