import { Link } from 'react-router-dom';
import { CheckCircle2, CircleDollarSign, Eye, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { isAppRuntime } from '../lib/runtime';
import { Button } from '../components/ui';

const FLOW = [
  {
    title: '1. Assinatura da loja',
    text: 'O utilizador cria a loja, recebe a conta de destino atribuída ao pedido e envia o comprovativo. A loja só é ativada depois de o administrador confirmar o pagamento e aprovar o pedido.',
  },
  {
    title: '2. Gestão da oferta',
    text: 'A loja cria anúncios com link de vídeo, título, descrição, categoria e preço. Cada anúncio passa por revisão central antes de poder ser ativado.',
  },
  {
    title: '3. Distribuição',
    text: 'O motor de distribuição seleciona apenas anúncios aprovados, ativos e elegíveis, com limite por loja, controlo de frequência e equilíbrio entre lojas.',
  },
  {
    title: '4. Venda e recebimento',
    text: 'O cliente paga diretamente à loja, na conta de recepção verificada. A PUBLYX registra a venda para auditoria, sem declarar que recebeu os fundos.',
  },
];

const RULES = [
  'Uma loja não pode consultar ou alterar dados privados de outra loja.',
  'Nenhuma loja é ativada sem pagamento confirmado e aprovação.',
  'O limite de anúncios ativos é aplicado no servidor.',
  'Apenas anúncios aprovados e elegíveis entram na distribuição.',
  'Links que não suportam incorporação são identificados como não reproduzíveis.',
  'Ações administrativas ficam auditadas, com motivo e antes/depois.',
];

export function HowItWorks() {
  return (
    <PublicLayout>
      <div className="border-b border-slate-200 bg-white">
        <div className="container-page py-10">
          <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">Como funciona a PUBLYX</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            Um marketplace de publicidade composto por lojas independentes e uma plataforma central de distribuição.
            Receita da plataforma e receita das lojas são contabilizadas separadamente.
          </p>
        </div>
      </div>

      <div className="container-page py-10">
        <div className="grid gap-4 sm:grid-cols-2">
          {FLOW.map((step) => (
            <div key={step.title} className="card p-5">
              <h2 className="font-bold text-navy-900">{step.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <div className="card p-5">
            <CircleDollarSign className="h-5 w-5 text-navy-800" />
            <h3 className="mt-3 font-semibold text-navy-900">Assinatura semestral de 25 USD</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Assinatura semestral de 25 USD, paga por transferência para a conta indicada pela plataforma. Comprovativo enviado não
              equivale a pagamento confirmado.
            </p>
          </div>
          <div className="card p-5">
            <Eye className="h-5 w-5 text-navy-800" />
            <h3 className="mt-3 font-semibold text-navy-900">Métricas observáveis</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Inícios, conclusões, abandono e reclamações. Não exibimos métricas fictícias nem prometemos retorno
              garantido.
            </p>
          </div>
          <div className="card p-5">
            <ShieldCheck className="h-5 w-5 text-navy-800" />
            <h3 className="mt-3 font-semibold text-navy-900">Regras iguais para todos</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              A plataforma define limites e critérios de elegibilidade. A gestão diária da loja permanece com o
              proprietário.
            </p>
          </div>
        </div>

        <div className="mt-10 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-navy-900">Princípios de confiança</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {RULES.map((rule) => (
              <li key={rule} className="flex items-start gap-2 text-sm text-slate-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {rule}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-navy-950 px-6 py-8 text-white">
          <div>
            <h2 className="text-xl font-bold">Pronto para abrir a sua loja?</h2>
            <p className="mt-1 text-sm text-slate-300">
              {isAppRuntime
                ? 'Crie a conta, submeta o pedido e acompanhe a verificação do pagamento na sua área.'
                : 'Instale o aplicativo para criar a conta, submeter o pedido e acompanhar a verificação.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Link to={isAppRuntime ? '/registar' : '/aplicativo'}>
              <Button>{isAppRuntime ? 'Criar conta' : 'Instalar aplicativo'}</Button>
            </Link>
            <Link to="/mercado">
              <Button variant="secondary" className="border-white/30 bg-transparent text-white hover:bg-white/10">
                Ver marketplace
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
