import { Link, Navigate } from 'react-router-dom';
import { CheckCircle2, Download, Smartphone, ShieldCheck, QrCode, MonitorDown } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { InstallButton } from '../components/InstallButton';
import { Button } from '../components/ui';
import { appDownloadUrl, isDemoMode } from '../lib/config';
import { isAppRuntime } from '../lib/runtime';

const STEPS_ANDROID = [
  'Abra este site no Chrome do telemóvel.',
  'Toque em “Instalar app” no topo da página ou no menu do Chrome e escolha “Instalar aplicação”.',
  'O ícone PUBLYX fica no ecrã inicial, como qualquer aplicação.',
];

const STEPS_IOS = [
  'Abra este site no Safari do iPhone.',
  'Toque no botão Partilhar (quadrado com seta).',
  'Escolha “Adicionar ao ecrã principal” e confirme.',
];

export function AppPage() {
  if (isAppRuntime) return <Navigate to="/app" replace />;

  return (
    <PublicLayout>
      <div className="border-b border-slate-200 bg-white">
        <div className="container-page py-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Aplicação móvel</p>
          <h1 className="mt-2 text-2xl font-bold text-navy-900 sm:text-3xl">O aplicativo é para operar</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            O site apresenta a plataforma e o catálogo público. Entrar, criar loja, gerir anúncios, acompanhar
            vendas, ver anúncios e administrar são operações do aplicativo PUBLYX.
          </p>
          <div className="mt-4 rounded-lg border border-lime-300 bg-lime-50 px-4 py-3 text-sm text-navy-900">
            Instale a aplicação no telemóvel. Depois de abrir o ícone PUBLYX, todas as operações ficam disponíveis.
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <InstallButton />
            {appDownloadUrl ? (
              <a href={appDownloadUrl} download>
                <Button variant="secondary">
                  <Download className="h-4 w-4" /> Descarregar APK (Android)
                </Button>
              </a>
            ) : null}
            <Link to="/mercado">
              <Button variant="ghost">Explorar marketplace</Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="container-page py-10">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card p-5">
            <Smartphone className="h-5 w-5 text-navy-800" />
            <h2 className="mt-3 font-semibold text-navy-900">Instalação rápida (PWA)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Instale a versão web no telemóvel. Depois de aberta como aplicação, o acesso às operações é ativado.
            </p>
            <ol className="mt-3 space-y-2 text-sm text-slate-600">
              {STEPS_ANDROID.map((step) => (
                <li key={step} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <QrCode className="h-5 w-5 text-navy-800" />
            <h2 className="mt-3 font-semibold text-navy-900">iPhone e iPad</h2>
            <p className="mt-1 text-sm text-slate-600">A instalação no iOS é feita pelo Safari, sem ficheiros adicionais.</p>
            <ol className="mt-3 space-y-2 text-sm text-slate-600">
              {STEPS_IOS.map((step) => (
                <li key={step} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <MonitorDown className="h-5 w-5 text-navy-800" />
            <h2 className="mt-3 font-semibold text-navy-900">Ficheiro APK (Android)</h2>
            {appDownloadUrl ? (
              <>
                <p className="mt-1 text-sm text-slate-600">
                  Para telemóveis Android sem Chrome atualizado. Depois de descarregar, abra o ficheiro e autorize a
                  instalação a partir desta origem.
                </p>
                <a
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-navy-900 underline decoration-lime-500 decoration-2 underline-offset-4"
                  href={appDownloadUrl}
                  download
                >
                  <Download className="h-4 w-4" /> publyx.apk
                </a>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-600">
                O ficheiro APK é publicado assim que a aplicação estiver configurada para este domínio.
              </p>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              Instale apenas ficheiros obtidos neste endereço oficial.
            </p>
          </div>
        </div>

        {isDemoMode && (
          <p className="mt-6 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            Modo local ativo: os dados ficam apenas neste navegador. Não é uma instalação ligada à plataforma.
          </p>
        )}
      </div>
    </PublicLayout>
  );
}
