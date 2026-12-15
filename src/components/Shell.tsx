import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  CreditCard,
  Flag,
  Landmark,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Receipt,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Store as StoreIcon,
  UserRound,
  Users,
  Wallet,
  History,
} from 'lucide-react';
import type { Store } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Brand } from './Brand';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [stores, setStores] = useState<Store[]>([]);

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

  const store = stores[0] ?? null;

  const groups: { section: string; links: NavItem[] }[] = [
    {
      section: 'Conta',
      links: [
        { to: '/app', label: 'Visão geral', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/app/atividade', label: 'Atividade', icon: <History className="h-4 w-4" /> },
        ...(store ? [] : [{ to: '/app/criar-loja', label: 'Criar loja', icon: <StoreIcon className="h-4 w-4" /> }]),
        { to: '/app/perfil', label: 'Perfil', icon: <UserRound className="h-4 w-4" /> },
      ],
    },
  ];

  if (store) {
    groups.push({
      section: 'Minha loja',
      links: [
        { to: '/app/loja', label: 'Painel', icon: <StoreIcon className="h-4 w-4" />, end: true },
        { to: '/app/loja/anuncios', label: 'Anúncios', icon: <Megaphone className="h-4 w-4" /> },
        { to: '/app/loja/vendas', label: 'Vendas', icon: <Receipt className="h-4 w-4" /> },
        { to: '/app/loja/recebimentos', label: 'Recebimentos', icon: <Landmark className="h-4 w-4" /> },
        { to: '/app/loja/relatorios', label: 'Relatórios', icon: <BarChart3 className="h-4 w-4" /> },
      ],
    });
  }

  if (user?.isAdmin) {
    groups.push({
      section: 'Administração',
      links: [
        { to: '/admin', label: 'Resumo', icon: <ShieldCheck className="h-4 w-4" />, end: true },
        { to: '/admin/lojas', label: 'Lojas', icon: <Building2 className="h-4 w-4" /> },
        { to: '/admin/pagamentos', label: 'Adesões', icon: <CreditCard className="h-4 w-4" /> },
        { to: '/admin/bancos', label: 'Bancos', icon: <Landmark className="h-4 w-4" /> },
        { to: '/admin/moderacao', label: 'Moderação', icon: <ClipboardCheck className="h-4 w-4" /> },
        { to: '/admin/distribuicao', label: 'Distribuição', icon: <SlidersHorizontal className="h-4 w-4" /> },
        { to: '/admin/qualidade', label: 'Qualidade', icon: <Flag className="h-4 w-4" /> },
        { to: '/admin/auditoria', label: 'Auditoria', icon: <ScrollText className="h-4 w-4" /> },
        { to: '/admin/recebimentos', label: 'Recebimentos', icon: <Wallet className="h-4 w-4" /> },
        { to: '/admin/relatorios', label: 'Relatórios', icon: <BarChart3 className="h-4 w-4" /> },
        ...(user.roles.includes('admin')
          ? [{ to: '/admin/utilizadores', label: 'Utilizadores', icon: <Users className="h-4 w-4" /> }]
          : []),
      ],
    });
  }

  const flatLinks = groups.flatMap((g) => g.links);

  const navLink = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-navy-950 px-4 py-5 lg:flex">
        <Brand light to="/" />
        <p className="mt-1 pl-10 text-[11px] uppercase tracking-widest text-slate-500">Plataforma</p>
        <nav className="mt-6 flex-1 space-y-6" aria-label="Navegação da área reservada">
          {groups.map((group) => (
            <div key={group.section}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{group.section}</p>
              <div className="mt-2 space-y-1">
                {group.links.map((link) => (
                  <NavLink key={link.to} to={link.to} end={link.end} className={navLink}>
                    {link.icon}
                    {link.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-6 border-t border-white/10 pt-4">
          <p className="truncate text-sm font-medium text-white">{user?.full_name || user?.email}</p>
          <p className="truncate text-xs text-slate-400">{user?.email}</p>
          <button
            type="button"
            onClick={() => {
              void signOut().then(() => navigate('/'));
            }}
            className="mt-3 flex items-center gap-2 text-sm text-slate-300 hover:text-white"
          >
            <LogOut className="h-4 w-4" /> Terminar sessão
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="lg:hidden">
              <Brand to="/" />
            </div>
            <p className="hidden text-sm text-slate-500 lg:block">
              Área reservada · {user?.isAdmin ? 'Administração' : 'Utilizador'}
            </p>
            <div className="flex items-center gap-2">
              <Link
                to="/mercado"
                className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Ver marketplace
              </Link>
              <button
                type="button"
                aria-label="Terminar sessão"
                onClick={() => {
                  void signOut().then(() => navigate('/'));
                }}
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 lg:hidden">
            {flatLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ${
                    isActive ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
