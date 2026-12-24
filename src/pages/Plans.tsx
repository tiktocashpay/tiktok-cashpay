import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Globe2, ShieldCheck } from 'lucide-react';
import type { SubscriptionPlan } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { PublicLayout } from '../components/PublicLayout';
import { PlanCards } from '../components/PlanCards';
import { Reveal } from '../components/Motion';
import { Button } from '../components/ui';

export function Plans() {
  const { user } = useAuth();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);

  useEffect(() => {
    let active = true;
    api
      .plans()
      .then((rows) => {
        if (active) setPlans(rows);
      })
      .catch(() => {
        if (active) setPlans([]);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicLayout wide>
      <section className="site-page-hero py-14 sm:py-20">
        <div className="site-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="container-wide relative">
          <p className="site-kicker site-kicker-light">Parceiros TikTok CashPay</p>
          <h1 className="mt-4 max-w-3xl font-display text-[2.4rem] font-normal leading-[1.02] tracking-[-0.03em] sm:text-[3.4rem]">
            Uma loja parceira.
            <br />
            <em className="site-gradient-text">Comissão clara. Preço na moeda do seu país.</em>
          </h1>
          <p className="mt-5 max-w-2xl text-[14px] leading-7 text-white/60">
            A loja não paga para receber. Traz anunciantes, acompanha a campanha e recebe uma comissão sobre a venda,
            creditada no cofre de lucro da loja. O anunciante paga à empresa; a empresa divide a receita e paga ao participante.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={user ? '/app/criar-loja' : '/registar'}>
              <Button className="site-cta rounded-full text-white">
                {user ? 'Criar loja' : 'Criar conta grátis'} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/como-funciona">
              <Button variant="ghost" className="site-ghost rounded-full text-white">
                Como funciona
              </Button>
            </Link>
          </div>
          <p className="mt-5 max-w-xl text-[12px] leading-6 text-white/50">
            Para participar sem loja, crie conta e{' '}
            <Link to="/ver" className="font-semibold text-[#25f4ee] underline decoration-[#25f4ee]/40 underline-offset-4">
              veja anúncios para receber
            </Link>
            . As regras dos cofres e do câmbio estão na{' '}
            <Link to="/transparencia" className="font-semibold text-[#25f4ee] underline decoration-[#25f4ee]/40 underline-offset-4">
              página de transparência
            </Link>
            .
          </p>
        </div>
      </section>

      <Reveal>
        <section className="bg-[#f3eee5] py-12 sm:py-16">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="site-kicker">Ativação de parceiro</p>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">
                  Planos de parceiro ativos
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-[#52525b]">
                  O plano é confirmado depois do comprovativo de transferência. A loja só é ativada após validação.
                  A comissão de parceiro é definida pela administração e aparece no painel da loja.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-[#71717a]">
                <span className="inline-flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5" /> País define a moeda</span>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Revisão humana</span>
                <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5" /> Loja verificada</span>
              </div>
            </div>
            <div className="mt-8">
              <PlanCards plans={plans ?? []} loading={plans === null} cta={user ? 'create' : 'login'} theme="site" />
            </div>
            <p className="mt-5 max-w-3xl text-[11px] leading-5 text-[#71717a]">
              O valor cobrado é o equivalente na moeda da conta, calculado com o
              câmbio publicado pela plataforma. A transferência é feita para a conta indicada no pedido.
            </p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-[#08080c] py-12 text-white sm:py-16">
          <div className="container-wide flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="site-kicker site-kicker-light">Pacotes de participação</p>
              <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.5rem]">
                Entrada grátis. Pacote só se quiser ganhar mais.
              </h2>
              <p className="mt-3 text-[13px] leading-6 text-white/60">
                Ver anúncios não custa nada. O pacote semanal ou mensal aumenta o limite e o valor das tarefas.
                A declaração começa nos 420% do valor do pacote, com taxa decrescente por etapas (15% → 10% → 5%).
                O pagamento sai do cofre de participantes, não é retorno de investimento.
              </p>
            </div>
            <Link to="/participacao">
              <Button className="site-cta rounded-full text-white">
                Ver pacotes de participação <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-[#fffcf7] py-12 sm:py-16">
          <div className="container-wide grid gap-4 sm:grid-cols-3">
            {[
              ['1. Escolha o plano', 'Veja o valor na moeda do seu país e a capacidade incluída.'],
              ['2. Pague por transferência', 'Use a conta de destino da plataforma atribuída ao pedido e envie o comprovativo.'],
              ['3. Receba a ativação', 'A equipa confirma a evidência e a loja fica disponível no marketplace.'],
            ].map(([title, text]) => (
              <div key={title} className="border-t border-black/10 pt-5">
                <p className="text-[13px] font-semibold text-[#08080c]">{title}</p>
                <p className="mt-1 text-[12px] leading-5 text-[#52525b]">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>
    </PublicLayout>
  );
}
