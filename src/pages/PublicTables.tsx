import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Clock3, Info, Search, Table2, Wallet } from 'lucide-react';
import type { Ad, AdPackage, PublicPlatformTerms, Store, StorePackageOffer } from '../types';
import { api } from '../lib/api';
import { publicUrl } from '../lib/config';
import { formatDate, formatMoney } from '../lib/format';
import { buildPublicPackageOffers, packageRewardTotal, type PublicPackageOffer } from '../lib/publicOffers';
import { calculatePackagePricing } from '../lib/packagePricing';
import { usePricing } from '../lib/pricing';
import { PublicLayout } from '../components/PublicLayout';
import { PublicPackageTable } from '../components/PublicPackageTable';
import { PublicCatalogTable } from '../components/PublicCatalogTable';
import { JsonLd } from '../components/JsonLd';
import { Select, Spinner, TextInput } from '../components/ui';

const TH = 'px-4 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/50';

const DEADLINES = [
  {
    step: 'Criação e verificação da conta',
    deadline: 'Até 5 minutos',
    detail: 'A conta fica disponível após a verificação interna do registo.',
  },
  {
    step: 'Pedido de loja e assinatura',
    deadline: 'Após validação do comprovativo',
    detail: 'A loja é ativada quando o pagamento da assinatura é confirmado.',
  },
  {
    step: 'Publicação de um anúncio',
    deadline: 'Após revisão central',
    detail: 'O anúncio entra na distribuição depois de aprovado pela moderação.',
  },
  {
    step: 'Campanha ou pacote',
    deadline: 'Duração indicada no pacote',
    detail: 'O prazo começa depois da confirmação do pagamento e do início da campanha.',
  },
  {
    step: 'Recebimento da loja',
    deadline: '48 horas (prazo padrão)',
    detail: 'O prazo aplicável é mostrado no pedido de levantamento e pode ser ajustado pela administração.',
  },
];

const FAQ = [
  {
    question: 'O que está à venda na TikTok CashPay?',
    answer:
      'Estão à venda anúncios individuais publicados por lojas e pacotes de anúncios com um número de visualizações e uma duração definidos. Cada oferta indica o preço, o valor que a loja recebe, a recompensa total e o prazo.',
  },
  {
    question: 'Quanto recebe a loja por uma venda?',
    answer:
      'Nos anúncios individuais, o preço é pago diretamente à loja para a conta de recebimento verificada. Nos pacotes, a loja recebe a comissão indicada na tabela; o restante é liquidado à plataforma conforme o plano e a retenção configurada.',
  },
  {
    question: 'Quanto recebe quem vê os anúncios?',
    answer:
      'Cada pacote tem uma recompensa por conclusão validada. A recompensa total apresentada na tabela é uma estimativa: recompensa por conclusão multiplicada pelo total de visualizações incluídas no pacote.',
  },
  {
    question: 'Qual é o prazo de uma campanha?',
    answer:
      'O prazo está na coluna “Prazo” de cada pacote. A campanha começa depois da confirmação do pagamento e dura o número de dias indicado. Um pacote só pode ser reutilizado após 30 dias, em qualquer loja.',
  },
  {
    question: 'Como é feito o pagamento?',
    answer:
      'O comprador transfere para a conta de recepção da loja indicada na oferta, envia a referência e o comprovativo e aguarda a validação. A loja só deve iniciar a campanha depois da confirmação.',
  },
  {
    question: 'Em que moeda aparecem os valores?',
    answer:
      'Cada oferta mostra a moeda definida pela loja. A recompensa por conclusão validada é definida em USD pela plataforma e convertida para a moeda da oferta com os câmbios públicos. O valor exato aparece no painel e na carteira.',
  },
];

export function PublicTables() {
  const { formatIn, rates } = usePricing();
  const [stores, setStores] = useState<Store[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [packages, setPackages] = useState<AdPackage[]>([]);
  const [offers, setOffers] = useState<StorePackageOffer[]>([]);
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('');
  const [sort, setSort] = useState('price');

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.listStores(),
      api.listAds(),
      api.packages(),
      api.publicPackageOffers(),
      api.publicPlatformTerms(),
    ])
      .then(([storesResult, adsResult, packagesResult, offersResult, termsResult]) => {
        if (!active) return;
        if (storesResult.status === 'fulfilled') setStores(storesResult.value);
        if (adsResult.status === 'fulfilled') setAds(adsResult.value);
        if (packagesResult.status === 'fulfilled') setPackages(packagesResult.value);
        if (offersResult.status === 'fulfilled') setOffers(offersResult.value);
        if (termsResult.status === 'fulfilled') setTerms(termsResult.value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const storeById = useMemo(() => new Map(stores.map((store) => [store.id, store])), [stores]);
  const packageOffers = useMemo(
    () => buildPublicPackageOffers(stores, packages, offers),
    [stores, packages, offers],
  );

  const countries = useMemo(
    () => Array.from(new Set(stores.map((store) => store.country))).sort(),
    [stores],
  );

  const term = query.trim().toLowerCase();
  const filteredAds = useMemo(() => {
    return ads
      .filter((ad) => !ad.is_external && ad.price > 0)
      .filter((ad) => {
        const adCountry = storeById.get(ad.store_id)?.country ?? '';
        if (country && adCountry !== country) return false;
        if (!term) return true;
        return [ad.title, ad.description, ad.store_name, ad.category, adCountry]
          .some((value) => value.toLowerCase().includes(term));
      })
      .sort((a, b) => a.price - b.price);
  }, [ads, country, storeById, term]);

  const filteredCatalog = useMemo(() => {
    const safePackages = packages.filter((pack) => {
      if (!terms) return false;
      return calculatePackagePricing({
        priceAmount: pack.price_amount,
        unitsPerUsd: rates[pack.currency.toUpperCase()] ?? null,
        totalViews: pack.total_views,
        rewardPerViewUsd: terms.reward_per_complete_usd,
        storeChargePerViewUsd: terms.store_charge_per_complete_usd,
        clientsVaultPct: terms.store_vault_clients_pct ?? 60,
      }).safe;
    });
    if (!term) return safePackages;
    return safePackages.filter((pack) =>
      [pack.name, pack.code, pack.description].some((value) => value.toLowerCase().includes(term)),
    );
  }, [packages, term, terms, rates]);

  const filteredOffers = useMemo(() => {
    const rows = packageOffers.filter(({ pack, store }) => {
      if (country && store.country !== country) return false;
      if (!term) return true;
      return [pack.name, pack.code, pack.description, store.name, store.country]
        .some((value) => value.toLowerCase().includes(term));
    });
    return [...rows].sort((a, b) => {
      if (sort === 'reward') {
        return packageRewardTotal(b.pack, terms?.reward_per_complete_usd)
          - packageRewardTotal(a.pack, terms?.reward_per_complete_usd);
      }
      if (sort === 'duration') return a.pack.duration_days - b.pack.duration_days;
      return a.offer.resale_amount - b.offer.resale_amount;
    });
  }, [country, packageOffers, sort, term, terms?.reward_per_complete_usd]);

  const cheapest = packageOffers.reduce<PublicPackageOffer | null>(
    (best, row) => (!best || row.offer.resale_amount < best.offer.resale_amount ? row : best),
    null,
  );
  const bestReward = packageOffers.reduce<PublicPackageOffer | null>(
    (best, row) => (!best
      || packageRewardTotal(row.pack, terms?.reward_per_complete_usd)
        > packageRewardTotal(best.pack, terms?.reward_per_complete_usd)
      ? row
      : best),
    null,
  );
  const shortest = packageOffers.reduce<PublicPackageOffer | null>(
    (best, row) => (!best || row.pack.duration_days < best.pack.duration_days ? row : best),
    null,
  );

  return (
    <PublicLayout wide>
      <JsonLd
        id="public-tables-faq"
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQ.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
          })),
        }}
      />
      <JsonLd
        id="public-tables-offers"
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Pacotes de anúncios à venda',
          numberOfItems: packageOffers.length,
          itemListElement: packageOffers.map(({ offer, pack, store }, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            item: {
              '@type': 'Product',
              name: `${pack.name} — ${store.name}`,
              description: pack.description,
              url: `${publicUrl}/loja/${store.slug}#pacote-${pack.id}`,
              offers: {
                '@type': 'Offer',
                price: offer.resale_amount,
                priceCurrency: offer.currency,
                availability: 'https://schema.org/InStock',
              },
            },
          })),
        }}
      />

      <section className="site-page-hero">
        <div className="container-wide py-12 sm:py-16">
          <p className="site-kicker site-kicker-light">Tabelas públicas</p>
          <h1 className="mt-4 max-w-4xl font-display text-[2.35rem] font-normal leading-[1.04] tracking-[-0.03em] text-white sm:text-[3.4rem]">
            Anúncios à venda, valores a receber e prazos.
          </h1>
          <p className="mt-4 max-w-2xl text-[14px] leading-6 text-white/60">
            Consulte o inventário público, compare preços e perceba quanto recebe a loja, quanto vale a recompensa
            total e qual é o prazo de cada campanha. Os valores são atualizados a partir das ofertas ativas.
          </p>
          <div className="mt-7 grid gap-3 md:grid-cols-[1.5fr_1fr_1fr]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
              <TextInput
                className="pl-9"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Pesquisar anúncio, pacote, loja ou categoria"
                aria-label="Pesquisar anúncios, pacotes e lojas"
              />
            </div>
            <Select value={country} onChange={(event) => setCountry(event.target.value)} aria-label="Filtrar por país">
              <option value="">Todos os países</option>
              {countries.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </Select>
            <Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Ordenar pacotes">
              <option value="price">Preço mais baixo</option>
              <option value="reward">Maior recompensa</option>
              <option value="duration">Prazo mais curto</option>
            </Select>
          </div>
        </div>
      </section>

      <section className="border-b border-black/10 bg-[#f3eee5] py-10 sm:py-12">
        <div className="container-wide grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard icon={<Table2 className="h-4 w-4" />} label="Pacotes ativos" value={String(packageOffers.length)} detail="ofertas de lojas ativas" />
          <SummaryCard icon={<Wallet className="h-4 w-4" />} label="Preço mais baixo" value={cheapest ? formatMoney(cheapest.offer.resale_amount, cheapest.offer.currency) : '—'} detail={cheapest?.store.name ?? 'sem ofertas'} />
          <SummaryCard icon={<BadgeCheck className="h-4 w-4" />} label="Maior recompensa" value={bestReward ? formatIn(packageRewardTotal(bestReward.pack, terms?.reward_per_complete_usd), bestReward.offer.currency) : '—'} detail={bestReward?.pack.name ?? 'sem ofertas'} />
          <SummaryCard icon={<Clock3 className="h-4 w-4" />} label="Prazo mais curto" value={shortest ? `${shortest.pack.duration_days} dias` : '—'} detail={shortest?.pack.name ?? 'sem ofertas'} />
        </div>
      </section>

      <section className="bg-[#f3eee5] py-12 sm:py-16">
        <div className="container-wide">
          <SectionHeading
            kicker="Anúncios individuais"
            title="Anúncios à venda, com preço e recebimento."
            description="Anúncios aprovados e ativos. O preço é pago diretamente à loja na conta de recebimento verificada."
            count={filteredAds.length}
          />
          {loading ? (
            <div className="mt-7 rounded-2xl border border-black/10 bg-[#fffcf7] py-8"><Spinner label="A carregar anúncios…" /></div>
          ) : filteredAds.length === 0 ? (
            <EmptyTable text="Não há anúncios individuais com estes filtros. Experimente outro país ou limpe a pesquisa." />
          ) : (
            <div className="mt-7 overflow-hidden rounded-2xl border border-black/10 bg-[#fffcf7]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <caption className="sr-only">Anúncios à venda, preço, loja e data de publicação.</caption>
                  <thead className="bg-[#08080c] text-white">
                    <tr>
                      <th scope="col" className={TH}>Anúncio</th>
                      <th scope="col" className={TH}>Loja</th>
                      <th scope="col" className={TH}>Categoria</th>
                      <th scope="col" className={TH}>País</th>
                      <th scope="col" className={TH}>Preço de venda</th>
                      <th scope="col" className={TH}>Loja recebe</th>
                      <th scope="col" className={TH}>Publicado</th>
                      <th scope="col" className={TH}><span className="sr-only">Abrir anúncio</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/10">
                    {filteredAds.map((ad) => {
                      const adCountry = storeById.get(ad.store_id)?.country ?? '—';
                      return (
                        <tr key={ad.id} className="align-top transition hover:bg-[#f3eee5]/60">
                          <td className="px-4 py-4">
                            <Link to={`/anuncio/${ad.id}`} className="text-[13px] font-semibold text-[#08080c] transition hover:text-[#fe2c55]">{ad.title}</Link>
                            <p className="mt-1 line-clamp-1 max-w-[240px] text-[11px] text-[#71717a]">{ad.description}</p>
                          </td>
                          <td className="px-4 py-4">
                            <Link to={`/loja/${ad.store_slug}`} className="text-[13px] font-semibold text-[#08080c] underline decoration-black/15 underline-offset-4 transition hover:text-[#fe2c55]">{ad.store_name}</Link>
                          </td>
                          <td className="px-4 py-4 text-[12px] text-[#52525b]">{ad.category}</td>
                          <td className="px-4 py-4 text-[12px] text-[#52525b]">{adCountry}</td>
                          <td className="px-4 py-4 font-display text-lg text-[#08080c]">{formatMoney(ad.price, ad.currency)}</td>
                          <td className="px-4 py-4">
                            <p className="text-[13px] font-semibold text-[#08080c]">{formatMoney(ad.price, ad.currency)}</p>
                            <p className="mt-1 text-[10px] text-[#71717a]">pagamento direto</p>
                          </td>
                          <td className="px-4 py-4 text-[12px] text-[#52525b]">{formatDate(ad.approved_at ?? ad.created_at)}</td>
                          <td className="px-4 py-4 text-right">
                            <Link to={`/anuncio/${ad.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3.5 py-2 text-[11px] font-semibold text-[#08080c] transition hover:border-[#fe2c55] hover:text-[#fe2c55]">
                              Abrir <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-black/10 px-4 py-3 text-[11px] leading-5 text-[#71717a] sm:hidden">
                Deslize a tabela para ver preço, recebimento e data.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="border-y border-black/10 bg-[#fffcf7] py-12 sm:py-16">
        <div className="container-wide">
          <SectionHeading
            kicker="Pacotes de anúncios"
            title="Preço, recompensa total e prazo."
            description="Cada linha mostra o preço de venda, a parte da loja, a recompensa total estimada e a duração da campanha."
            count={filteredOffers.length}
          />
          <div className="mt-7">
            <PublicPackageTable offers={filteredOffers} loading={loading} rewardPerViewUsd={terms?.reward_per_complete_usd} />
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-black/10 bg-[#f3eee5] px-4 py-3 text-[11px] leading-5 text-[#52525b]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#fe2c55]" />
            <p>
              <strong className="text-[#08080c]">Como ler:</strong> “Loja recebe” é o preço de revenda multiplicado pela
              comissão da loja. “Recompensa total” usa a recompensa por conclusão validada definida pela plataforma,
              multiplicada pelas visualizações incluídas. “Prazo” é a duração da campanha depois da confirmação do
              pagamento.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[#f3eee5] py-12 sm:py-16">
        <div className="container-wide">
          <SectionHeading
            kicker="Catálogo base"
            title="Preços de referência dos pacotes."
            description="Quando uma loja ainda não publicou uma oferta, estes são os preços base e os limites definidos pela plataforma. Só aparecem pacotes cujo preço cobre a recompensa e a cobrança."
            count={filteredCatalog.length}
          />
          <div className="mt-7">
            <PublicCatalogTable packages={filteredCatalog} rewardPerViewUsd={terms?.reward_per_complete_usd} />
          </div>
          <p className="mt-4 text-[11px] leading-5 text-[#71717a]">
            O preço final de revenda e a comissão da loja são definidos em cada oferta. A tabela de pacotes acima mostra
            os valores efetivamente praticados pelas lojas.
          </p>
        </div>
      </section>

      <section className="bg-[#f3eee5] py-12 sm:py-16">
        <div className="container-wide">
          <SectionHeading
            kicker="Prazos"
            title="Quanto tempo leva cada etapa."
            description="Prazos operacionais para planeares a compra, a campanha e o recebimento."
          />
          <div className="mt-7 overflow-hidden rounded-2xl border border-black/10 bg-[#fffcf7]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left">
                <caption className="sr-only">Prazos por etapa na TikTok CashPay.</caption>
                <thead className="bg-[#08080c] text-white">
                  <tr>
                    <th scope="col" className={TH}>Etapa</th>
                    <th scope="col" className={TH}>Prazo</th>
                    <th scope="col" className={TH}>O que acontece</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {DEADLINES.map((row) => (
                    <tr key={row.step} className="align-top">
                      <td className="px-4 py-4 text-[13px] font-semibold text-[#08080c]">{row.step}</td>
                      <td className="px-4 py-4 text-[13px] font-semibold text-[#fe2c55]">{row.deadline}</td>
                      <td className="px-4 py-4 text-[12px] leading-5 text-[#52525b]">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#08080c] py-12 text-white sm:py-16">
        <div className="container-wide grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="site-kicker site-kicker-light">Perguntas frequentes</p>
            <h2 className="mt-4 max-w-md font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] sm:text-[2.6rem]">
              Tudo o que precisa de saber antes de comprar.
            </h2>
            <p className="mt-3 max-w-sm text-[13px] leading-6 text-white/55">
              Transparência sobre preços, recebimentos e prazos. Se ficar alguma dúvida, fale com a equipa.
            </p>
            <Link to="/como-funciona" className="mt-6 inline-flex items-center gap-2 border-b border-[#25f4ee]/50 pb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#25f4ee] transition hover:border-[#25f4ee]">
              Ver o fluxo completo <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-white/10 border-t border-white/10">
            {FAQ.map((item) => (
              <details key={item.question} className="group py-4">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-[13px] font-semibold text-white marker:hidden">
                  {item.question}
                  <span className="mt-0.5 text-[#25f4ee] transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 max-w-2xl text-[12px] leading-6 text-white/55">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#f3eee5] py-12 sm:py-16">
        <div className="container-wide flex flex-col items-start justify-between gap-5 border-t border-black/10 pt-7 sm:flex-row sm:items-center">
          <div>
            <p className="site-kicker">Próximo passo</p>
            <h2 className="mt-3 font-display text-[1.8rem] leading-tight text-[#08080c] sm:text-[2.2rem]">Compare, escolha e comece hoje.</h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/mercado" className="site-cta inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold">
              Explorar anúncios <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/registar" className="inline-flex items-center gap-2 rounded-full border border-black/15 px-5 py-3 text-sm font-semibold text-[#08080c] transition hover:border-[#fe2c55]">
              Criar conta
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

function SummaryCard({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-black/10 bg-[#fffcf7] p-4">
      <p className="flex items-center gap-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#71717a]">
        <span className="text-[#fe2c55]">{icon}</span> {label}
      </p>
      <p className="mt-3 font-display text-[1.45rem] leading-none text-[#08080c]">{value}</p>
      <p className="mt-1 text-[11px] text-[#71717a]">{detail}</p>
    </div>
  );
}

function SectionHeading({ kicker, title, description, count }: { kicker: string; title: string; description: string; count?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="site-kicker">{kicker}</p>
        <h2 className="mt-3 max-w-2xl font-display text-[2rem] font-normal leading-tight tracking-[-0.02em] text-[#08080c] sm:text-[2.5rem]">{title}</h2>
        <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#52525b]">{description}</p>
      </div>
      {typeof count === 'number' && (
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#71717a]">{count} resultado(s)</p>
      )}
    </div>
  );
}

function EmptyTable({ text }: { text: string }) {
  return <p className="mt-7 rounded-2xl border border-dashed border-black/15 bg-[#fffcf7] px-5 py-8 text-sm text-[#52525b]">{text}</p>;
}
