import { formatMoney } from '../lib/format';
import { packageRewardTotal } from '../lib/publicOffers';
import type { AdPackage } from '../types';
import { convertCurrency, usePricing } from '../lib/pricing';

export function PublicCatalogTable({ packages, limit, rewardPerViewUsd }: { packages: AdPackage[]; limit?: number; rewardPerViewUsd?: number }) {
  const { formatIn, rates } = usePricing();
  const rows = typeof limit === 'number' ? packages.slice(0, limit) : packages;

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 bg-[#fffcf7] px-5 py-8 text-sm text-[#52525b]">
        O catálogo de pacotes ainda não tem preços publicados.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-black/10 bg-[#fffcf7]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <caption className="sr-only">Preços base do catálogo de pacotes de anúncios.</caption>
          <thead className="bg-[#08080c] text-white">
            <tr>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">Pacote</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">Preço base (GBP)</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">Visualizações</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">Recompensa / conclusão</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">Recompensa total</th>
              <th scope="col" className="px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50">Prazo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {rows.map((pack) => {
              const priceGbp = convertCurrency(pack.price_amount, pack.currency, 'GBP', rates);
              return (
              <tr key={pack.id} className="align-top transition hover:bg-[#f3eee5]/60">
                <td className="px-4 py-4">
                  <p className="text-[13px] font-semibold text-[#08080c]">{pack.name}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717a]">{pack.code}</p>
                </td>
                <td className="px-4 py-4">
                  <p className="font-display text-lg text-[#08080c]">{formatMoney(priceGbp ?? 0, 'GBP')}</p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-[#71717a]">GBP</p>
                </td>
                <td className="px-4 py-4">
                  <p className="text-[13px] font-semibold text-[#08080c]">{pack.total_views || '—'}</p>
                  <p className="mt-1 text-[10px] text-[#71717a]">{pack.daily_views ? `${pack.daily_views}/dia` : 'sem limite diário'}</p>
                </td>
                <td className="px-4 py-4 text-[13px] font-semibold text-[#08080c]">{formatIn(rewardPerViewUsd ?? pack.reward_per_view_usd, 'GBP')}</td>
                <td className="px-4 py-4 text-[13px] font-semibold text-[#08080c]">
                  {pack.total_views > 0 ? formatIn(packageRewardTotal(pack, rewardPerViewUsd), 'GBP') : '—'}
                </td>
                <td className="px-4 py-4 text-[13px] font-semibold text-[#08080c]">{pack.duration_days} dias</td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-black/10 px-4 py-3 text-[11px] leading-5 text-[#71717a] sm:hidden">
        Deslize a tabela para ver preço, recompensa e prazo.
      </p>
    </div>
  );
}
