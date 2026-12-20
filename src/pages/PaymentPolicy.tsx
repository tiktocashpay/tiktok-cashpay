import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock3, FileCheck2, Landmark, ShieldCheck, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { formatUsd } from '../lib/format';
import { usePricing } from '../lib/pricing';
import type { PublicPlatformTerms } from '../types';
import { PublicLayout } from '../components/PublicLayout';

const STATES = [
  ['Pendente', 'valor registado, ainda sem validação concluída.'],
  ['Em validação', 'atividade ou operação em análise.'],
  ['Aprovado', 'valor validado e autorizado para levantamento.'],
  ['Em pagamento', 'ordem de pagamento encaminhada para processamento.'],
  ['Pago', 'operação com confirmação de pagamento.'],
  ['Suspenso', 'operação temporariamente retida para verificação adicional.'],
  ['Rejeitado', 'operação não aprovada, com indicação do motivo sempre que possível.'],
];

export function PaymentPolicyPage() {
  const { format } = usePricing();
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);

  useEffect(() => {
    let active = true;
    api.publicPlatformTerms()
      .then((value) => {
        if (active) setTerms(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const slaLabel = terms ? `${terms.withdrawal_sla_hours} horas` : 'a confirmar';
  const maxLimitLabel = terms ? `${format(terms.withdrawal_limit_usd)} (${formatUsd(terms.withdrawal_limit_usd)})` : '—';
  const limits = [
    ['Levantamento mínimo', '£2 (referência)'],
    ['Limite máximo por operação', maxLimitLabel],
    ['Prazo de processamento', slaLabel],
    ['Frequência normal', 'uma solicitação a cada 24 horas'],
  ];

  return (
    <PublicLayout>
      <article className="container-page max-w-3xl py-14">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#fe2c55]">
          Documento operacional · atualizado em dezembro de 2026
        </p>
        <h1 className="mt-3 font-display text-4xl font-normal leading-tight text-[#08080c]">
          Política de Validação, Pagamentos e Levantamentos
        </h1>
        <p className="mt-4 text-sm leading-7 text-[#52525b]">
          Esta política explica como a TikTok CashPay valida atividades, processa pagamentos e disponibiliza
          levantamentos. Os prazos e limites indicados são referências operacionais e podem ser ajustados conforme o
          país, o método de pagamento e as condições dos parceiros envolvidos.
        </p>
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          <strong>Operações apenas na app instalada.</strong> Por segurança, os pedidos de levantamento e o envio de
          comprovativos de pagamento só estão disponíveis na aplicação TikTok CashPay instalada. No site pode consultar
          regras, limites, histórico e estado dos pedidos.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/demonstracao-pagamentos"
            className="inline-flex items-center gap-2 rounded-full bg-[#fe2c55] px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110"
          >
            Ver demonstração interativa das etapas
          </Link>
          <Link
            to="/transparencia"
            className="inline-flex items-center gap-2 rounded-full border border-[#e4e4e7] px-4 py-2 text-xs font-semibold text-[#3f3f46] transition hover:border-[#fe2c55]/40"
          >
            Transparência
          </Link>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-4">
            <Clock3 className="h-5 w-5 text-[#fe2c55]" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#71717a]">Prazo estimado</p>
            <p className="mt-1 text-lg font-semibold text-[#08080c]">{slaLabel}</p>
          </div>
          <div className="rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-4">
            <Wallet className="h-5 w-5 text-[#fe2c55]" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#71717a]">Mínimo</p>
            <p className="mt-1 text-lg font-semibold text-[#08080c]">£2</p>
          </div>
          <div className="rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-4">
            <Landmark className="h-5 w-5 text-[#fe2c55]" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#71717a]">Máximo por operação</p>
            <p className="mt-1 text-lg font-semibold text-[#08080c]">{maxLimitLabel}</p>
          </div>
        </div>

        <div className="mt-9 space-y-8 text-sm leading-7 text-[#3f3f46]">
          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">1. O nosso compromisso com a transparência</h2>
            <p className="mt-2">
              Na TikTok CashPay, a confiança, a integridade das operações e a segurança dos participantes são
              prioridades.
            </p>
            <p className="mt-2">
              Por esse motivo, os pagamentos não são processados imediatamente após a realização de uma atividade. A
              plataforma estabelece um prazo estimado de {slaLabel} para validação, reconciliação e processamento dos
              valores elegíveis.
            </p>
            <p className="mt-2">
              Este procedimento permite verificar os registos de atividade, confirmar as visualizações qualificadas e
              conciliar as operações financeiras relacionadas com as campanhas e os serviços disponibilizados.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">2. Como funciona o ciclo de pagamento?</h2>

            <h3 className="mt-5 text-base font-semibold text-[#08080c]">Primeiros dias — Registo e acompanhamento</h3>
            <p className="mt-2">
              Durante o período inicial, o sistema regista e organiza as atividades realizadas, incluindo
              visualizações, conclusões de anúncios, operações elegíveis e movimentos associados às campanhas.
            </p>

            <h3 className="mt-5 text-base font-semibold text-[#08080c]">Recolha e consolidação de dados</h3>
            <p className="mt-2">
              Através do mecanismo ARTM, o sistema inicia a recolha e consolidação dos dados necessários à validação do
              ciclo.
            </p>
            <p className="mt-2">
              São reunidas informações sobre visualizações, atividades dos participantes e registos financeiros
              disponibilizados pelas entidades e pelos parceiros envolvidos nas operações.
            </p>

            <h3 className="mt-5 text-base font-semibold text-[#08080c]">
              Após a recolha — Validação e reconciliação
            </h3>
            <p className="mt-2">
              Os dados recolhidos passam por verificações destinadas a identificar duplicações, inconsistências,
              atividades não elegíveis e divergências entre os registos de atividade e os movimentos financeiros.
            </p>
            <p className="mt-2">
              Quando aplicável, são considerados os dados de confirmação disponibilizados pelas entidades participantes
              no processamento das transações.
            </p>

            <h3 className="mt-5 text-base font-semibold text-[#08080c]">
              Processamento e disponibilização
            </h3>
            <p className="mt-2">
              Após a conclusão das verificações necessárias, os valores aprovados são encaminhados para processamento.
            </p>
            <p className="mt-2">
              O prazo de {slaLabel} representa uma estimativa operacional, não uma garantia de liquidação numa data
              exata. A disponibilização efetiva também depende dos prazos do método de pagamento e da entidade
              financeira responsável pela operação.
            </p>
            <p className="mt-2">
              Caso seja necessária uma verificação adicional, determinadas operações poderão permanecer pendentes até à
              sua resolução, sendo o utilizador informado sobre o respetivo estado.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">3. Participação de entidades e conformidade</h2>
            <p className="mt-2">
              A TikTok CashPay utiliza uma estrutura de processamento que pode envolver diferentes entidades,
              prestadores de serviços e parceiros financeiros, conforme o país, o método de pagamento e a natureza da
              operação.
            </p>
            <p className="mt-2">
              O mecanismo ARTM permite organizar e consolidar os dados necessários à análise das atividades e à
              reconciliação dos movimentos associados às transações.
            </p>
            <p className="mt-2">
              Os procedimentos são definidos tendo em consideração os requisitos aplicáveis aos serviços utilizados em
              cada mercado, incluindo as obrigações legais e operacionais relevantes.
            </p>
            <p className="mt-2">
              A existência de diferentes entidades envolvidas não significa que todas aprovem individualmente cada
              pagamento. As verificações dependem das responsabilidades e dos serviços efetivamente prestados por cada
              participante.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">4. Limites de levantamento</h2>
            <p className="mt-2">
              Para assegurar uma gestão organizada dos pagamentos e permitir o acompanhamento adequado das operações, a
              TikTok CashPay estabelece os seguintes limites gerais de referência:
            </p>
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#e4e4e7]">
              <table className="w-full border-collapse text-left text-sm">
                <tbody>
                  {limits.map(([label, value], index) => (
                    <tr key={label} className={index % 2 === 0 ? 'bg-[#fafafa]' : 'bg-white'}>
                      <th scope="row" className="border-b border-[#e4e4e7] px-4 py-3 font-medium text-[#52525b]">
                        {label}
                      </th>
                      <td className="border-b border-[#e4e4e7] px-4 py-3 font-semibold text-[#08080c]">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3">
              Os limites podem estar sujeitos a ajustes de acordo com o país, o método de pagamento, as condições
              operacionais dos parceiros e os requisitos de segurança aplicáveis.
            </p>
            <p className="mt-2">
              Operações que ultrapassem os limites estabelecidos poderão exigir análise adicional ou autorização
              específica.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">5. Condições para solicitar um levantamento</h2>
            <p className="mt-2">Para solicitar um levantamento, o utilizador deverá:</p>
            <ul className="mt-3 space-y-2">
              {[
                'Possuir saldo aprovado e disponível.',
                'Ter uma conta de destino válida.',
                'Cumprir os requisitos de identificação aplicáveis.',
                'Respeitar os limites de levantamento.',
                'Não possuir operações pendentes de verificação que impeçam o processamento.',
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <FileCheck2 className="mt-1 h-4 w-4 shrink-0 text-[#fe2c55]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3">Os valores ainda em validação não são considerados disponíveis para levantamento.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">6. Estados dos valores e das operações</h2>
            <p className="mt-2">A TikTok CashPay distingue os seguintes estados:</p>
            <div className="mt-4 space-y-2">
              {STATES.map(([state, description]) => (
                <div key={state} className="rounded-xl border border-[#e4e4e7] bg-white px-4 py-3">
                  <p className="font-semibold text-[#08080c]">{state}</p>
                  <p className="mt-0.5 text-sm text-[#52525b]">{description}</p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">
              7. Verificações adicionais e proteção das operações
            </h2>
            <p className="mt-2">
              A TikTok CashPay reserva-se o direito de submeter determinadas operações a verificações adicionais quando
              forem identificadas divergências, padrões de atividade anormais ou requisitos de conformidade que
              justifiquem uma análise mais aprofundada.
            </p>
            <p className="mt-2">
              Estas verificações destinam-se a proteger os participantes, os anunciantes, os parceiros e a integridade
              financeira da plataforma.
            </p>
            <p className="mt-2">
              Quando uma operação não puder ser concluída dentro do prazo estimado devido a uma verificação adicional
              ou a uma ocorrência externa, o respetivo estado deverá ser atualizado e o utilizador deverá receber
              informação adequada.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">8. Comprovativos, validação e retenção</h2>
            <p className="mt-2">
              Por razões de prevenção de fraude, os comprovativos circulam exclusivamente dentro da plataforma e são
              validados manualmente pelos lojistas ou pela equipa administrativa, conforme a natureza da operação. A validação manual pode incluir a conferência da referência, do
              valor, da data, do país de destino e da titularidade do contacto mobile.
            </p>
            <p className="mt-2">
              Antes do carregamento, as imagens de comprovativos e as fotografias de perfil são comprimidas de forma
              significativa. Esta compressão reduz o consumo de armazenamento, melhora o desempenho e limita a
              circulação de ficheiros desnecessariamente pesados, sem dispensar a conferência dos dados essenciais.
            </p>
            <p className="mt-2">
              Os comprovativos são conservados por um período operacional de 3 dias. Após esse prazo, o ficheiro é
              eliminado do armazenamento e permanece apenas o registo histórico da operação, incluindo referência,
              data, valor, estado e decisão. A eliminação do ficheiro não afeta o histórico financeiro nem os registos
              que a plataforma tenha de conservar por obrigação legal ou regulatória.
            </p>
            <p className="mt-2">
              A validação manual não dispensa verificações adicionais quando existam indícios de fraude, duplicação,
              inconsistência ou apropriação indevida de comprovativos. A plataforma pode solicitar esclarecimentos ou
              suspender a operação até que os factos sejam confirmados.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#08080c]">9. O nosso compromisso</h2>
            <p className="mt-2">
              A TikTok CashPay procura manter um processo de pagamentos estruturado, rastreável e transparente.
            </p>
            <p className="mt-2">
              O período de processamento não representa uma cobrança adicional nem uma redução automática das
              recompensas. É uma etapa operacional destinada a confirmar os valores elegíveis antes da sua
              disponibilização.
            </p>
            <p className="mt-2">
              Na TikTok CashPay, cada pagamento deve ter um registo, cada valor deve ter uma origem identificável e cada
              operação deve seguir critérios claros de validação e processamento.
            </p>
          </section>

          <div className="flex items-start gap-3 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] p-4 text-[#075985]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              Esta página é informativa e operacional. Não substitui os Termos e Condições, a Política de Privacidade
              nem os requisitos legais aplicáveis em cada mercado.
            </p>
          </div>

          <div className="flex flex-wrap gap-4 border-t border-[#e4e4e7] pt-6">
            <Link to="/transparencia" className="font-semibold text-[#fe2c55] underline">
              Transparência e pagamentos
            </Link>
            <Link to="/termos" className="font-semibold text-[#fe2c55] underline">
              Termos e Condições
            </Link>
            <Link to="/app/carteira" className="font-semibold text-[#fe2c55] underline">
              Abrir carteira
            </Link>
          </div>
        </div>
      </article>
    </PublicLayout>
  );
}
