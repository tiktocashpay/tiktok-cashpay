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
      <section className="relative overflow-hidden bg-navy-1000 py-14 text-white sm:py-20">
        <div className="pointer-events-none absolute inset-0 luxe-grid opacity-50" />
        <div className="container-wide relative">
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-lime-300">Planos TikTok CashPay</p>
          <h1 className="mt-4 max-w-3xl font-display text-[2.4rem] font-normal leading-[1.02] tracking-[-0.03em] sm:text-[3.4rem]">
            Uma loja. Um plano claro.
            <br />
            <em className="text-lime-300">Preço na moeda do seu país.</em>
          </h1>
          <p className="mt-5 max-w-2xl text-[14px] leading-7 text-white/60">
            Escolha o plano da loja e pague por transferência. O valor é apresentado na moeda definida pelo país
            da sua conta; o preço de referência da plataforma é convertido para a moeda da sua conta.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={user ? '/app/criar-loja' : '/registar'}>
              <Button className="rounded-full bg-lime-400 text-navy-950 hover:bg-lime-300">
                {user ? 'Criar loja' : 'Criar conta'} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/como-funciona">
              <Button variant="ghost" className="rounded-full border border-white/15 text-white hover:bg-white/10">
                Como funciona
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Reveal>
        <section className="bg-ivory py-12 sm:py-16">
          <div className="container-wide">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-slate-500">Assinatura</p>
                <h2 className="mt-3 font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-navy-950 sm:text-[2.5rem]">
                  Planos ativos
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-slate-600">
                  O plano é confirmado depois do comprovativo de transferência. A loja só é ativada após validação.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5" /> País define a moeda</span>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Revisão humana</span>
                <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5" /> Loja verificada</span>
              </div>
            </div>
            <div className="mt-8">
              <PlanCards plans={plans ?? []} loading={plans === null} cta={user ? 'create' : 'login'} />
            </div>
            <p className="mt-5 max-w-3xl text-[11px] leading-5 text-slate-500">
              O valor cobrado é o equivalente na moeda da conta, calculado com o
              câmbio publicado pela plataforma. A transferência é feita para a conta indicada no pedido.
            </p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="bg-white py-12 sm:py-16">
          <div className="container-wide grid gap-4 sm:grid-cols-3">
            {[
              ['1. Escolha o plano', 'Veja o valor na moeda do seu país e a capacidade incluída.'],
              ['2. Pague por transferência', 'Use a conta de destino atribuída ao pedido e envie o comprovativo.'],
              ['3. Receba a ativação', 'A equipa confirma a evidência e a loja fica disponível no marketplace.'],
            ].map(([title, text]) => (
              <div key={title} className="border-t border-navy-900/15 pt-5">
                <p className="text-[13px] font-semibold text-navy-950">{title}</p>
                <p className="mt-1 text-[12px] leading-5 text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>
    </PublicLayout>
  );
}
