import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { isAppRuntime } from '../lib/runtime';
import { Brand } from './Brand';
import { InstallButton } from './InstallButton';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Button } from './ui';

const NAV_SITE = [
  { to: '/mercado', key: 'nav.marketplace' },
  { to: '/lojas', key: 'nav.stores' },
  { to: '/como-funciona', key: 'nav.how' },
  { to: '/aplicativo', key: 'nav.app' },
];

const NAV_APP = [
  { to: '/mercado', key: 'nav.marketplace' },
  { to: '/lojas', key: 'nav.stores' },
  { to: '/como-funciona', key: 'nav.how' },
  { to: '/ver', key: 'nav.viewAds' },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const nav = isAppRuntime ? NAV_APP : NAV_SITE;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-slate-100 text-navy-900' : 'text-slate-600 hover:text-navy-900'
    }`;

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
    <div className="flex min-h-screen flex-col">
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Brand />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {t(item.key)}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <LanguageSwitcher />
            {!isAppRuntime && <InstallButton />}
            {user ? (
              <>
                {user.isAdmin && (
                  <Link
                    to="/admin"
                    className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:text-navy-900"
                  >
                    {t('nav.admin')}
                  </Link>
                )}
                <Link to="/app">
                  <Button size="sm">{t('nav.myArea')}</Button>
                </Link>
                <button
                  type="button"
                  aria-label={t('nav.logout')}
                  onClick={() => {
                    void signOut().then(() => navigate('/'));
                  }}
                  className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/entrar"
                  className="rounded-md px-3 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-100"
                >
                  {t('nav.login')}
                </Link>
                <Link to="/registar">
                  <Button size="sm">{t('nav.register')}</Button>
                </Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 md:hidden">
            <LanguageSwitcher />
            <button
              type="button"
              className="rounded-md p-2 text-navy-900"
              aria-label={open ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {open && (
          <div className="border-t border-slate-200 bg-white px-4 pb-4 pt-2 md:hidden">
            <nav className="flex flex-col" aria-label="Navegação móvel">
              {nav.map((item) => (
                <NavLink key={item.to} to={item.to} className={linkClass} onClick={() => setOpen(false)}>
                  {t(item.key)}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
              {!isAppRuntime && <InstallButton className="justify-center" />}
              {user ? (
                <>
                  <Link to="/app" onClick={() => setOpen(false)}>
                    <Button className="w-full">{t('nav.myArea')}</Button>
                  </Link>
                  {user.isAdmin && (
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
                    <Button className="w-full">{t('nav.register')}</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="mt-16 border-t border-slate-200 bg-navy-950 py-10 text-slate-300">
        <div className="container-page grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Brand light />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-400">{t('footer.tagline')}</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">{t('footer.platform')}</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/mercado">{t('footer.marketplace')}</Link></li>
              <li><Link className="hover:text-white" to="/lojas">{t('footer.stores')}</Link></li>
              <li><Link className="hover:text-white" to="/como-funciona">{t('footer.how')}</Link></li>
              <li><Link className="hover:text-white" to="/aplicativo">{t('footer.mobile')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">{t('footer.storesTitle')}</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/registar">{t('nav.register')}</Link></li>
              <li><Link className="hover:text-white" to="/app/criar-loja">{t('footer.join')}</Link></li>
              <li><Link className="hover:text-white" to="/entrar">{t('nav.login')}</Link></li>
              <li><Link className="hover:text-white" to="/mercado">{t('footer.viewStores')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">{t('footer.transparency')}</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>{t('footer.subscription')}</li>
              <li>{t('footer.direct')}</li>
              <li>{t('footer.approved')}</li>
            </ul>
          </div>
        </div>
        <div className="container-page mt-8 border-t border-white/10 pt-6 text-xs text-slate-500">
          © {new Date().getFullYear()} PUBLYX. {t('footer.rights')}
        </div>
      </footer>
    </div>
  );
}
