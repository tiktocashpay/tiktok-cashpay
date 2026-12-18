import { Link } from 'react-router-dom';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { Brand } from './Brand';

const columns = [
  {
    title: 'Plataforma',
    links: [
      { to: '/mercado', label: 'Marketplace' },
      { to: '/lojas', label: 'Lojas' },
      { to: '/planos', label: 'Planos' },
      { to: '/como-funciona', label: 'Como funciona' },
    ],
  },
  {
    title: 'A minha conta',
    links: [
      { to: '/app/visao-geral', label: 'Visão geral' },
      { to: '/app/carteira', label: 'Carteira' },
      { to: '/app/atividade', label: 'Atividade' },
      { to: '/app/seguranca', label: 'Segurança e privacidade' },
    ],
  },
  {
    title: 'Informação',
    links: [
      { to: '/empresa', label: 'Empresa' },
      { to: '/transparencia', label: 'Transparência' },
      { to: '/termos', label: 'Termos' },
      { to: '/privacidade', label: 'Privacidade' },
      { to: '/aplicativo', label: 'Aplicação móvel' },
    ],
  },
];

export function AccountFooter() {
  return (
    <footer className="mt-10 border-t border-white/10 bg-[#050507] px-4 pb-24 pt-8 text-slate-300 sm:px-6 lg:pb-8" aria-label="Rodapé da área autenticada">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-xs">
            <Brand light accent="tiktok" />
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Área autenticada TikTok CashPay. Os seus dados, pagamentos e atividade ficam protegidos nesta sessão.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#25f4ee]/25 bg-[#25f4ee]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#25f4ee]">
                <ShieldCheck className="h-3.5 w-3.5" /> Sessão protegida
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <LockKeyhole className="h-3.5 w-3.5" /> Acesso reservado
              </span>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-3 lg:max-w-2xl">
            {columns.map((column) => (
              <div key={column.title}>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">{column.title}</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {column.links.map((link) => (
                    <li key={link.to}>
                      <Link className="transition hover:text-[#25f4ee]" to={link.to}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-slate-500">
          <span>© {new Date().getFullYear()} TikTok CashPay. Todos os direitos reservados.</span>
          <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/30">
            <span className="h-1.5 w-1.5 rounded-full bg-[#fe2c55]" />
            Conta segura · Ambiente autenticado
          </span>
        </div>
      </div>
    </footer>
  );
}
