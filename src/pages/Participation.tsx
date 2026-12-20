import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, CalendarDays, PieChart, ShieldCheck } from 'lucide-react';
import type { ParticipationPlan, PublicPlatformTerms } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatUsd } from '../lib/format';
import { PublicLayout } from '../components/PublicLayout';
import { Reveal } from '../components/Motion';
import { Button } from '../components/ui';

export function Participation() {
  const { user } = useAuth();
  const [plans, setPlans] = useState<ParticipationPlan[] | null>(null);
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.publicParticipationPlans(), api.publicPlatformTerms()])
      .then(([planRows, termRow]) => {
        if (!active) return;
        setPlans(planRows);
        setTerms(termRow);
      })
      .catch(() => {
        if (active) {
          setPlans([]);
          setTerms(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const threshold = terms?.declaration_threshold_pct ?? 420;
  const fee = terms?.declaration_fee_pct ?? 15;
  const bonus = terms?.declaration_bonus_pct ?? 18;
  const periodDays = terms?.declaration_period_days ?? 7;

  return (
    <PublicLayout wide>
      <section className="site-page-hero py-14 sm:py-20">
        <div className="site-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="container-wide relative">
          <p className="site-kicker site-kicker-light">Participação</p>
          <h1 className="mt-4 max-w-3xl font-display text-[2.4rem] font-normal leading-[1.02] tracking-[-0.03em] sm:text-[3.4rem]">
            Entrada gratuita.
            <br />
            <em className="site-gradient-text">Tarefas pagas. Pacote opcional.</em>
          </h1>
          <p className="mt-5 max-w-2xl text-[14px] leading-7 text-white/60">
            Não precisa de comprar plano para começar. Crie conta, veja, partilhe ou publique anúncios com prova e receba por tarefas validadas.
            Se quiser ganhar mais, pode comprar um pacote semanal ou mensal. O pagamento sai do cofre de participantes da empresa, nunca de dinheiro que ainda não entrou.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={user ? '/app/participacao' : '/registar'}>
              <Button className="site-cta rounded-full text-white">
                {user ? 'Abrir a minha participação' : 'Criar conta grátis'} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/termos">
              <Button variant="ghost" className="site-ghost rounded-full text-white">
                Ler termos
              </Button>
            </Link>
          </div>
          <p className="mt-5 max-w-2xl text-[12px] leading-6 text-white/50">
            A declaração só é ativada quando o acumulado atinge {threshold}% do valor do pacote. A taxa começa em {fee}%
            e desce por etapas: {((terms?.declaration_fee_stages ?? [15, 10, 5]).join('% → '))}%. A declaração confirmada
            dá acesso a um selo e a um bónus de {bonus}% em capacidade de anúncios, quando existir loja ativa.
          </p>
        </div>
      </section>

      <Reveal>
        <section className="bg-[#f3eee5] py-12 sm:py-16">
          <div className="container-wide grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: <PieChart className="h-5 w-5" />,
                title: `Limite de ${threshold}%`,
                text: 'O acumulado do pacote é acompanhado na área do participante. Ao chegar ao limite de referência, a obrigação de declarar é ativada.',
              },
              {
                icon: <CalendarDays className="h-5 w-5" />,
                title: `Declaração a cada ${periodDays} dias`,
                text: 'A declaração usa o total de rendimentos aprovados no período. A taxa desce por etapas e é paga por mobile ou transferência, com comprovativo.',
              },
              {
                icon: <BadgeCheck className="h-5 w-5" />,
                title: 'Selo e bónus',
                text: `Depois da confirmação, é emitido um selo verificável. O bónus de ${bonus}% aumenta a capacidade de anúncios da loja ativa durante 10 dias.`,
              },
            ].map((item) => (
              <div key={item.title} className="border-t border-black/10 pt-5">
                <div className="text-[#fe2c55]">{item.icon}</div>
                <p className="mt-3 text-[13px] font-semibold text-[#08080c]">{item.title}</p>
                <p className="mt-1 text-[12px] leading-5 text-[#52525b]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-[#fffcf7] py-12 sm:py-16">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="site-kicker">Pacotes de participação</p>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                  Pacote semanal ou mensal, sem esconder o preço
                </h2>
                <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#52525b]">
                  O preço de referência é em USD e é convertido para a moeda da conta. O pacote aumenta o limite e o valor das tarefas. Não é investimento nem promessa de retorno: o pagamento continua a sair do cofre de participantes.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-[#71717a]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> KYC quando exigido
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="h-3.5 w-3.5" /> Regras publicadas
                </span>
              </div>
            </div>

            {plans === null ? (
              <p className="mt-8 text-sm text-[#71717a]">A carregar planos…</p>
            ) : plans.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-black/10 bg-white p-6 text-sm text-[#52525b]">
                Os planos de participação estão em preparação. Volte em breve ou fale com o suporte.
              </div>
            ) : (
              <div className="mt-8 grid gap-4 lg:grid-cols-2">
                {plans.map((plan) => (
                  <article key={plan.id} className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#fe2c55]">
                          {plan.code}
                        </p>
                        <h3 className="mt-1 font-display text-2xl text-[#08080c]">{plan.name}</h3>
                        <p className="mt-1 text-[12px] leading-5 text-[#52525b]">{plan.description}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-2xl text-[#08080c]">{formatUsd(plan.price_usd)}</p>
                        <p className="text-[11px] text-[#71717a]">valor de referência</p>
                      </div>
                    </div>
                    <dl className="mt-5 grid grid-cols-2 gap-3 text-[12px]">
                      <div className="rounded-xl bg-[#f7f4ef] p-3">
                        <dt className="text-[#71717a]">Limite</dt>
                        <dd className="mt-1 font-semibold text-[#08080c]">{plan.declaration_threshold_pct}%</dd>
                      </div>
                      <div className="rounded-xl bg-[#f7f4ef] p-3">
                        <dt className="text-[#71717a]">Taxa</dt>
                        <dd className="mt-1 font-semibold text-[#08080c]">{plan.declaration_fee_pct}%</dd>
                      </div>
                      <div className="rounded-xl bg-[#f7f4ef] p-3">
                        <dt className="text-[#71717a]">Bónus</dt>
                        <dd className="mt-1 font-semibold text-[#08080c]">{plan.declaration_bonus_pct}%</dd>
                      </div>
                      <div className="rounded-xl bg-[#f7f4ef] p-3">
                        <dt className="text-[#71717a]">Duração</dt>
                        <dd className="mt-1 font-semibold text-[#08080c]">{plan.duration_days} dias</dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/10 pt-4">
                      <p className="text-[11px] leading-5 text-[#71717a]">
                        Capacidade de referência: {plan.ad_limit} anúncios · {plan.daily_start_cap} inícios/dia.
                      </p>
                      <Link to={user ? '/app/participacao' : '/registar'}>
                        <Button className="rounded-full bg-[#08080c] text-white">
                          {user ? 'Participar' : 'Criar conta'}
                        </Button>
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <p className="mt-6 max-w-3xl text-[11px] leading-5 text-[#71717a]">
              O valor a pagar é o equivalente na moeda da conta, calculado com o câmbio publicado pela plataforma.
              O retorno acumulado é registado na carteira e não pode ser confundido com lucro garantido. A taxa de
              declaração é calculada sobre os rendimentos aprovados no período escolhido.
            </p>
          </div>
        </section>
      </Reveal>
    </PublicLayout>
  );
}
