import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { isAppRuntime } from '../lib/runtime';
import { Brand } from './Brand';
import { LanguageSwitcher } from './LanguageSwitcher';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site-theme flex min-h-screen flex-col bg-[#f3eee5]">
      <header className="site-header">
        <div className="container-page flex h-16 items-center justify-between gap-3 sm:h-20">
          <Brand light accent="tiktok" />
          <div className="flex items-center gap-2">
            <LanguageSwitcher dark />
            <Link
              to={isAppRuntime ? '/app' : '/'}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> {isAppRuntime ? 'Aplicação' : 'Site'}
            </Link>
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-14">{children}</main>
    </div>
  );
}
