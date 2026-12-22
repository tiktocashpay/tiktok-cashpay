import { useEffect, useState } from 'react';
import { ArrowUpRight, Building2, Globe2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type { CompanyPartner, CompanyProfile } from '../types';
import { api } from '../lib/api';
import { publicAsset } from '../lib/assets';
import { PublicLayout } from '../components/PublicLayout';

export function CompanyPage() {
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [partners, setPartners] = useState<CompanyPartner[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.companyProfile(), api.companyPartners()])
      .then(([companyResult, partnersResult]) => {
        if (!active) return;
        if (companyResult.status === 'fulfilled') setCompany(companyResult.value);
        if (partnersResult.status === 'fulfilled') setPartners(partnersResult.value.filter((row) => row.is_active));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicLayout wide>
      <div className="site-page-hero">
        <div className="container-wide py-14 sm:py-20">
          <p className="site-kicker site-kicker-light">A empresa</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-normal leading-tight text-white sm:text-5xl">
            {company?.display_name || 'TikTok CashPay'}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/65">
            {company?.description ||
              'Plataforma de publicidade que liga participantes, lojas e empresas com regras claras, verificação e distribuição auditada.'}
          </p>
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#25f4ee]/30 bg-[#25f4ee]/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#25f4ee]">
            <ShieldCheck className="h-3.5 w-3.5" /> Operação verificada
          </div>
        </div>
      </div>

      <div className="container-wide py-12 sm:py-16">
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-2xl border border-black/10 bg-[#fffcf7] p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-4">
              {company?.logo_url ? (
                <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-black/10 bg-white p-2">
                  <img src={publicAsset(company.logo_url)} alt={company.display_name} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                </span>
              ) : (
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#08080c] text-white">
                  <Building2 className="h-7 w-7" />
                </span>
              )}
              <div>
                <h2 className="text-xl font-semibold text-[#08080c]">{company?.display_name || 'TikTok CashPay'}</h2>
                <p className="mt-1 text-sm text-[#52525b]">{company?.legal_name || 'Dados institucionais em atualização.'}</p>
              </div>
            </div>
            {company?.tax_id && <p className="mt-5 text-xs text-[#71717a]">Identificação fiscal: {company.tax_id}</p>}
            {company?.company_type && <p className="mt-1 text-xs text-[#71717a]">{company.company_type}</p>}
            {company?.sic_code && <p className="mt-1 text-xs text-[#71717a]">Atividade (SIC): {company.sic_code}</p>}
            {company?.director_name && <p className="mt-1 text-xs text-[#71717a]">Diretor: {company.director_name}</p>}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {company?.email && (
                <a className="flex items-center gap-2 text-sm text-[#52525b] hover:text-[#fe2c55]" href={`mailto:${company.email}`}>
                  <Mail className="h-4 w-4" /> {company.email}
                </a>
              )}
              {company?.phone && (
                <a className="flex items-center gap-2 text-sm text-[#52525b] hover:text-[#fe2c55]" href={`tel:${company.phone}`}>
                  <Phone className="h-4 w-4" /> {company.phone}
                </a>
              )}
              {company?.address && (
                <p className="flex items-start gap-2 text-sm text-[#52525b]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {company.address}
                </p>
              )}
              {company?.website && (
                <a className="flex items-center gap-2 text-sm text-[#52525b] hover:text-[#fe2c55]" href={company.website} target="_blank" rel="noreferrer noopener">
                  <Globe2 className="h-4 w-4" /> Website <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-black/10 bg-[#f3eee5] p-6 sm:p-8">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#71717a]">Como operamos</p>
            <div className="mt-4 space-y-4 text-sm leading-6 text-[#52525b]">
              <p>Publicidade só entra na distribuição depois de aprovada. Lojas e anunciantes têm regras e prazos publicados.</p>
              <p>Pagamentos e transações internacionais usam AIRTM e instituições parceiras, com confirmação da conta de recebimento.</p>
              <p>O KYC é obrigatório para recompensas e levantamentos. Documentos ficam em armazenamento privado.</p>
            </div>
          </section>
        </div>

        <section className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#71717a]">Rede</p>
              <h2 className="mt-2 font-display text-2xl text-[#08080c]">Empresas parceiras</h2>
            </div>
            <p className="max-w-md text-xs leading-5 text-[#71717a]">
              Instituições que apoiam pagamentos, liquidação e operação internacional.
            </p>
          </div>
          {loading ? (
            <p className="mt-6 text-sm text-[#71717a]">A carregar parceiros…</p>
          ) : partners.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-black/15 bg-[#fffcf7] px-5 py-8 text-sm text-[#52525b]">
              Os parceiros serão publicados aqui quando forem configurados pela administração.
            </p>
          ) : (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {partners.map((partner) => (
                <article key={partner.id} className="rounded-2xl border border-black/10 bg-[#fffcf7] p-5">
                  <div className="flex items-center gap-3">
                    {partner.logo_url ? (
                      <span className="flex h-12 w-20 items-center justify-center rounded-lg border border-black/10 bg-white p-1.5">
                        <img src={publicAsset(partner.logo_url)} alt={partner.name} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                      </span>
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#08080c] text-sm font-bold text-white">
                        {partner.name.slice(0, 1)}
                      </span>
                    )}
                    <div>
                      <h3 className="text-sm font-semibold text-[#08080c]">{partner.name}</h3>
                      <p className="text-[10px] uppercase tracking-[0.12em] text-[#71717a]">{partner.partnership_type}</p>
                    </div>
                  </div>
                  {partner.description && <p className="mt-3 text-xs leading-5 text-[#52525b]">{partner.description}</p>}
                  {partner.website && (
                    <a className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#fe2c55] underline" href={partner.website} target="_blank" rel="noreferrer noopener">
                      Visitar <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
