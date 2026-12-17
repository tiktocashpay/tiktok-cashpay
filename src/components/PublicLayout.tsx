import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { CreditCard, LogOut, Menu, ShoppingBag, Store, UserRound, X } from 'lucide-react';
import type { CompanyProfile } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { isAppRuntime } from '../lib/runtime';
import { Brand } from './Brand';
import { InstallButton } from './InstallButton';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PageTransition } from './Motion';
import { Button } from './ui';

const NAV_SITE = [
  { to: '/mercado', key: 'nav.marketplace' },
  { to: '/lojas', key: 'nav.stores' },
  { to: '/planos', key: 'nav.plans' },
  { to: '/participacao', key: 'nav.participation' },
  { to: '/tabelas', key: 'nav.tables' },
  { to: '/como-funciona', key: 'nav.how' },
  { to: '/transparencia', key: 'nav.transparency' },
  { to: '/aplicativo', key: 'nav.app' },
];

const NAV_APP = [
  { to: '/mercado', key: 'nav.marketplace' },
  { to: '/lojas', key: 'nav.stores' },
  { to: '/planos', key: 'nav.plans' },
  { to: '/participacao', key: 'nav.participation' },
  { to: '/tabelas', key: 'nav.tables' },
  { to: '/como-funciona', key: 'nav.how' },
  { to: '/transparencia', key: 'nav.transparency' },
  { to: '/ver', key: 'nav.viewAds' },
];

export function PublicLayout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const nav = isAppRuntime ? NAV_APP : NAV_SITE;
  const container = wide ? 'container-wide' : 'container-page';

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `site-nav-link flex w-full items-center rounded-full px-3.5 py-2 text-sm font-medium transition md:w-auto ${
      isActive ? 'site-nav-link-active' : ''
    }`;

  useEffect(() => {
    let active = true;
    api.companyProfile()
      .then((row) => {
        if (active) setCompany(row);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setOpen(false);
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

  return (
    <div className="site-theme flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy-900 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar para o conteúdo
      </a>
      <header ref={headerRef} className="site-header sticky top-0 z-40">
        <div className={`${container} relative z-10 flex h-16 items-center justify-between gap-3 sm:h-20`}>
          <Brand light accent="tiktok" />
          <nav className="hidden flex-1 items-center justify-center gap-1 md:flex" aria-label="Navegação principal">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {t(item.key)}
              </NavLink>
            ))}
          </nav>
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <LanguageSwitcher dark />
            {!isAppRuntime && <InstallButton dark />}
            {user ? (
              <>
                {user.isStaff && (
                  <Link
                    to="/admin"
                    className="rounded-full px-3.5 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
                  >
                    {t('nav.admin')}
                  </Link>
                )}
                <Link to="/app">
                  <Button size="sm" className="site-cta rounded-full text-white">
                    {t('nav.myArea')}
                  </Button>
                </Link>
                <button
                  type="button"
                  aria-label={t('nav.logout')}
                  onClick={() => {
                    void signOut().then(() => navigate('/'));
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/entrar"
                  className="rounded-full px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
                >
                  {t('nav.login')}
                </Link>
                <Link to="/registar">
                  <Button size="sm" className="site-cta rounded-full text-white">
                    {t('nav.register')}
                  </Button>
                </Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 md:hidden">
            <LanguageSwitcher dark />
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/10"
              aria-label={open ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {open && (
          <div className="relative z-10 animate-fade-up border-t border-white/10 bg-[#050507]/95 px-4 pb-5 pt-3 backdrop-blur-xl md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Navegação móvel">
              {nav.map((item) => (
                <NavLink key={item.to} to={item.to} className={linkClass} onClick={() => setOpen(false)}>
                  {t(item.key)}
                </NavLink>
              ))}
            </nav>
            <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-4">
              {!isAppRuntime && <InstallButton dark className="justify-center" />}
              {user ? (
                <>
                  <Link to="/app" onClick={() => setOpen(false)}>
                    <Button className="site-cta w-full text-white">{t('nav.myArea')}</Button>
                  </Link>
                  {user.isStaff && (
                    <Link to="/admin" onClick={() => setOpen(false)}>
                      <Button variant="secondary" className="w-full">
                        {t('nav.admin')}
                      </Button>
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/entrar" onClick={() => setOpen(false)}>
                    <Button variant="secondary" className="w-full">
                      {t('nav.login')}
                    </Button>
                  </Link>
                  <Link to="/registar" onClick={() => setOpen(false)}>
                    <Button className="site-cta w-full text-white">{t('nav.register')}</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      <main id="main" tabIndex={-1} className={`flex-1 ${isAppRuntime ? 'pb-24' : ''}`}>
        <PageTransition>{children}</PageTransition>
      </main>
      {isAppRuntime && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-navy-900/10 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_35px_-24px_rgba(8,17,31,0.45)] backdrop-blur md:hidden"
          aria-label="Navegação da aplicação"
        >
          <div className="grid grid-cols-4">
            {[
              { to: '/mercado', label: 'Mercado', icon: <ShoppingBag className="h-5 w-5" /> },
              { to: '/lojas', label: 'Lojas', icon: <Store className="h-5 w-5" /> },
              { to: '/planos', label: 'Planos', icon: <CreditCard className="h-5 w-5" /> },
              { to: user ? '/app' : '/entrar', label: user ? 'Conta' : 'Entrar', icon: <UserRound className="h-5 w-5" /> },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                    isActive ? 'text-navy-900' : 'text-slate-500'
                  }`
                }
              >
                {item.icon}
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      {!isAppRuntime && (
        <footer className="site-footer mt-16 py-12 text-slate-300">
          <div className={`${container} grid gap-8 sm:grid-cols-2 lg:grid-cols-4`}>
            <div>
              <Brand light accent="tiktok" />
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-400">{t('footer.tagline')}</p>
              {company?.legal_name && <p className="mt-3 text-xs text-slate-500">{company.legal_name}</p>}
              {company?.email && (
                <a href={`mailto:${company.email}`} className="mt-1 block text-xs text-slate-400 hover:text-white">
                  {company.email}
                </a>
              )}
              {company?.phone && <p className="mt-1 text-xs text-slate-500">{company.phone}</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{t('footer.platform')}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link className="transition hover:text-[#25f4ee]" to="/mercado">{t('footer.marketplace')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/lojas">{t('footer.stores')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/planos">{t('nav.plans')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/tabelas">{t('footer.tables')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/como-funciona">{t('footer.how')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/transparencia">{t('footer.transparencyPage')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/aplicativo">{t('footer.mobile')}</Link></li>
              </ul>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{t('footer.storesTitle')}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link className="transition hover:text-[#25f4ee]" to="/registar">{t('nav.register')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/app/criar-loja">{t('footer.join')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/entrar">{t('nav.login')}</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/mercado">{t('footer.viewStores')}</Link></li>
              </ul>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{t('footer.transparency')}</p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li>{t('footer.subscription')}</li>
                <li>{t('footer.direct')}</li>
                <li>{t('footer.approved')}</li>
                <li>{t('footer.airtm')}</li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/termos">Termos</Link></li>
                <li><Link className="transition hover:text-[#25f4ee]" to="/privacidade">Privacidade</Link></li>
              </ul>
            </div>
          </div>
          <div className={`${container} mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500`}>
            <span>© {new Date().getFullYear()} {company?.display_name || 'TikTok CashPay'}. {t('footer.rights')}</span>
            <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/30">
              <span className="h-1.5 w-1.5 rounded-full bg-[#25f4ee]" />
              Advertising, curated.
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
