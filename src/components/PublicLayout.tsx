import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Brand } from './Brand';
import { InstallButton } from './InstallButton';
import { Button } from './ui';

const NAV = [
  { to: '/mercado', label: 'Marketplace' },
  { to: '/lojas', label: 'Lojas' },
  { to: '/como-funciona', label: 'Como funciona' },
  { to: '/ver', label: 'Ver anúncios' },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-slate-100 text-navy-900' : 'text-slate-600 hover:text-navy-900'
    }`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <InstallButton />
            {user ? (
              <>
                {user.isAdmin && (
                  <Link
                    to="/admin"
                    className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:text-navy-900"
                  >
                    Administração
                  </Link>
                )}
                <Link to="/app">
                  <Button size="sm">Minha área</Button>
                </Link>
                <button
                  type="button"
                  aria-label="Sair"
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
                <Link to="/entrar" className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:text-navy-900">
                  Entrar
                </Link>
                <Link to="/registar">
                  <Button size="sm">Criar conta</Button>
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            className="rounded-md p-2 text-navy-900 md:hidden"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
        {open && (
          <div className="border-t border-slate-200 bg-white px-4 pb-4 pt-2 md:hidden">
            <nav className="flex flex-col" aria-label="Navegação móvel">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} className={linkClass} onClick={() => setOpen(false)}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
              <InstallButton className="justify-center" />
              {user ? (
                <>
                  <Link to="/app" onClick={() => setOpen(false)}>
                    <Button className="w-full">Minha área</Button>
                  </Link>
                  {user.isAdmin && (
                    <Link to="/admin" onClick={() => setOpen(false)}>
                      <Button variant="secondary" className="w-full">
                        Administração
                      </Button>
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/entrar" onClick={() => setOpen(false)}>
                    <Button variant="secondary" className="w-full">
                      Entrar
                    </Button>
                  </Link>
                  <Link to="/registar" onClick={() => setOpen(false)}>
                    <Button className="w-full">Criar conta</Button>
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
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-400">
              Publicidade organizada. Operação transparente. Distribuição com qualidade.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Plataforma</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/mercado">Marketplace</Link></li>
              <li><Link className="hover:text-white" to="/lojas">Lojas</Link></li>
              <li><Link className="hover:text-white" to="/como-funciona">Como funciona</Link></li>
              <li><Link className="hover:text-white" to="/aplicativo">Aplicação móvel</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Lojas</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/registar">Criar conta</Link></li>
              <li><Link className="hover:text-white" to="/app/criar-loja">Aderir com loja</Link></li>
              <li><Link className="hover:text-white" to="/entrar">Entrar</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Transparência</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>Adesão de loja: 25 USD (proposta)</li>
              <li>Vendas pagas diretamente à loja</li>
              <li>Apenas anúncios aprovados são distribuídos</li>
            </ul>
          </div>
        </div>
        <div className="container-page mt-8 border-t border-white/10 pt-6 text-xs text-slate-500">
          © {new Date().getFullYear()} PUBLYX. Mercado inicial previsto: Angola. Documento conceptual em validação.
        </div>
      </footer>
    </div>
  );
}
