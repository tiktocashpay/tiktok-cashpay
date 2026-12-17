import { Link } from 'react-router-dom';
import { ArrowRight, Download, ShieldCheck, Smartphone } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Button } from '../components/ui';
import { appDownloadUrl } from '../lib/config';

const STEPS = [
  'Instale a aplicação TikTok CashPay no telemóvel (APK Android ou PWA).',
  'Abra o ícone TikTok CashPay no ecrã inicial.',
  'Entre ou crie a sua conta para gerir loja, anúncios, vendas e moderação.',
];

export function OpenInApp() {
  return (
    <PublicLayout>
      <div className="container-page py-14">
        <div className="mx-auto max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-navy-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wide text-navy-700">
            <Smartphone className="h-4 w-4" /> Operações no aplicativo
          </span>
          <h1 className="mt-4 text-3xl font-bold text-navy-900">Este site é informativo.</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            A entrada, a criação de loja, a gestão de anúncios, as vendas, a audiência e a administração
            são feitas no aplicativo TikTok CashPay. O site apresenta a plataforma e o catálogo público.
          </p>

          <ol className="mt-6 space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            {STEPS.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm text-slate-700">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-lime-400">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/aplicativo">
              <Button>
                Instalar aplicativo <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            {appDownloadUrl ? (
              <a href={appDownloadUrl} download="tiktok-cashpay.apk">
                <Button variant="secondary">
                  <Download className="h-4 w-4" /> Descarregar APK
                </Button>
              </a>
            ) : null}
          </div>

          <p className="mt-5 flex items-start gap-2 text-xs text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            Se já instalou a aplicação, abra o ícone TikTok CashPay no seu telemóvel. Este endereço no browser
            não dá acesso às operações.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
