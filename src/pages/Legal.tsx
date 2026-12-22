import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { LEGAL_VERSION } from '../lib/config';
import type { CompanyProfile, PublicPlatformTerms } from '../types';
import { PublicLayout } from '../components/PublicLayout';

function useCompany() {
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  useEffect(() => {
    api.companyProfile().then(setCompany).catch(() => setCompany(null));
  }, []);
  return company;
}

function usePlatformTerms() {
  const [terms, setTerms] = useState<PublicPlatformTerms | null>(null);
  useEffect(() => {
    api.publicPlatformTerms().then(setTerms).catch(() => setTerms(null));
  }, []);
  return terms;
}

function Operator({ company }: { company: CompanyProfile | null }) {
  return (
    <div className="rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-4 text-sm text-[#52525b]">
      <p className="font-semibold text-[#08080c]">Entidade responsável</p>
      {company?.legal_name ? (
        <p className="mt-1">
          {company.legal_name}
          {company.tax_id ? ` · NIF ${company.tax_id}` : ''}
          {company.address ? ` · ${company.address}` : ''}
        </p>
      ) : (
        <p className="mt-1">A informação societária completa é publicada antes do lançamento comercial.</p>
      )}
      {company?.company_type && <p className="mt-1">{company.company_type}</p>}
      {company?.registered_office && <p className="mt-1">Sede registada: {company.registered_office}</p>}
      {company?.sic_code && <p className="mt-1">Atividade (SIC): {company.sic_code}</p>}
      {company?.director_name && <p className="mt-1">Diretor: {company.director_name}</p>}
      {company?.email && <p className="mt-1">Contacto: {company.email}</p>}
    </div>
  );
}

export function TermsPage() {
  const company = useCompany();
  const terms = usePlatformTerms();
  return (
    <PublicLayout>
      <article className="container-page max-w-3xl py-14">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#fe2c55]">Documento legal · {LEGAL_VERSION}</p>
        <h1 className="mt-3 font-display text-4xl font-normal text-[#08080c]">Termos e Condições</h1>
        <p className="mt-3 text-sm text-[#52525b]">
          Ao criar conta declara que tem 18 anos ou mais e aceita estes termos. A aceitação fica registada com data,
          versão e endereço de email.
        </p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#3f3f46]">
          <Operator company={company} />
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">1. Serviço</h2>
            <p className="mt-2">
              A TikTok CashPay é um marketplace de publicidade. Lojas independentes publicam anúncios; participantes
              recebem por visualizações validadas segundo regras públicas de distribuição, limites e qualidade. A
              plataforma não garante rendimento, número de visualizações ou aprovação de anúncios.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">2. Conta e identidade</h2>
            <p className="mt-2">
              O registo cria a conta imediatamente. Antes do primeiro levantamento é necessária verificação de
              identidade (KYC) com documento válido e prova de residência quando solicitada. Contas duplicadas,
              identidades falsas ou dispositivos partilhados podem ser suspensos.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">3. Visualizações e recompensas</h2>
            <p className="mt-2">
              Só são remuneradas visualizações concluídas, com tempo mínimo, sessão válida e dentro dos limites por
              utilizador. Automação, bots, múltiplas contas, VPN para contornar país, reprodução em segundo plano sem
              atenção ou manipulação de eventos são proibidos e podem anular saldo e conta.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">4. Levantamentos e pagamentos</h2>
            <p className="mt-2">
              Os levantamentos são pagos na moeda da conta, através dos métodos disponíveis, depois de KYC aprovado e
              confirmação do saldo. Podem ser aplicados limites, prazos e custos de rede/câmbio. O comprovativo de
              pagamento é a referência de liquidação.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">5. Lojas e anunciantes</h2>
            <p className="mt-2">
              O anunciante garante direitos sobre vídeos, imagens, marcas e textos. Conteúdo enganoso, ilegal, adulto,
              violento ou que viole direitos de terceiros é rejeitado. A loja responde pelas obrigações de pagamento
              geradas pelas suas campanhas.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">6. Comunidade e cupões</h2>
            <p className="mt-2">
              {terms?.community_required
                ? `A criação de loja exige uma comunidade de WhatsApp ou Telegram com pelo menos ${terms.community_min_members ?? 100} membros e autorização do responsável.`
                : 'A indicação de uma comunidade de WhatsApp ou Telegram é opcional; quando indicada, está sujeita a verificação.'}{' '}
              A equipa confirma o link e o número de membros antes de ativar a loja. Links inválidos, comunidades sem
              autorização ou números abaixo do mínimo são rejeitados.
            </p>
            <p className="mt-2">
              Cupões de isenção da assinatura são pessoais, limitados ao número de utilizações publicado e podem ser
              anulados em caso de erro, fraude ou uso indevido. Um cupão não gera receita de assinatura nem direito a
              reembolso em dinheiro.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">7. Participação e declaração de rendimentos</h2>
            <p className="mt-2">
              Os planos de participação são um produto separado da assinatura de loja e dos pacotes de anúncios.
              O retorno é variável, depende da receita real do banco de pacotes e não é garantido. O limite de
              referência é de {terms?.declaration_threshold_pct ?? 420}% do valor do plano. Ao atingir esse limite,
              a declaração de rendimentos passa a ser obrigatória.
            </p>
            <p className="mt-2">
              A taxa de declaração é de {terms?.declaration_fee_pct ?? 15}% sobre o total de rendimentos aprovados
              no período de {terms?.declaration_period_days ?? 7} dias. O pagamento é comprovado por transferência.
              Após a confirmação, é emitido um selo verificável e um bónus de {terms?.declaration_bonus_pct ?? 18}%
              em capacidade de anúncios, quando exista loja ativa. O bónus não é dinheiro nem rendimento garantido.
            </p>
            <p className="mt-2">
              A falta de declaração ou o incumprimento das regras pode suspender a participação e os benefícios
              associados, sem prejuízo dos registos legais, fiscais e antifraude.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">8. Suspensão e encerramento</h2>
            <p className="mt-2">
              Podemos suspender contas por suspeita fundamentada de fraude, abuso, incumprimento legal ou risco
              financeiro. Saldos legítimos são tratados após revisão. O utilizador pode encerrar a conta, sem prejuízo
              dos registos legais, fiscais e antifraude.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">9. Lei aplicável e reclamações</h2>
            <p className="mt-2">
              Aplicam-se as leis do país da entidade responsável indicada acima. Reclamações devem ser enviadas pelo
              contacto oficial e respondidas no prazo legal. Estes termos não substituem direitos obrigatórios do
              consumidor.
            </p>
          </section>
          <div className="flex flex-wrap gap-3">
            <Link to="/privacidade" className="font-semibold text-[#fe2c55] underline">
              Política de Privacidade
            </Link>
            <Link to="/registar" className="font-semibold text-[#fe2c55] underline">
              Criar conta
            </Link>
          </div>
        </div>
      </article>
    </PublicLayout>
  );
}

export function PrivacyPage() {
  const company = useCompany();
  return (
    <PublicLayout>
      <article className="container-page max-w-3xl py-14">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#fe2c55]">Privacidade · {LEGAL_VERSION}</p>
        <h1 className="mt-3 font-display text-4xl font-normal text-[#08080c]">Política de Privacidade</h1>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#3f3f46]">
          <Operator company={company} />
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">Dados que tratamos</h2>
            <p className="mt-2">
              Identificação e contacto (nome, email, país, telefone), dados financeiros necessários a pagamentos
              (IBAN, titular, banco), registos de atividade e visualizações, dados técnicos de segurança e, para KYC,
              documento de identidade e data de nascimento.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">Finalidades e bases legais</h2>
            <p className="mt-2">
              Execução do contrato (conta, pagamentos, suporte), cumprimento legal (fiscal, branqueamento, KYC),
              interesse legítimo (prevenção de fraude, segurança, melhoria do serviço) e consentimento quando exigido.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">Partilha e transferências</h2>
            <p className="mt-2">
              Podemos usar fornecedores de alojamento, email, pagamentos e verificação de identidade. Transferências
              internacionais usam garantias contratuais adequadas. Não vendemos dados pessoais.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">Conservação e segurança</h2>
            <p className="mt-2">
              Documentos KYC ficam em armazenamento privado, acessível ao titular e à equipa financeira autorizada.
              Conservamos registos financeiros e antifraude pelo prazo legal aplicável. Acesso administrativo exige
              autenticação multifator.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-[#08080c]">Direitos</h2>
            <p className="mt-2">
              Pode pedir acesso, correção, apagamento, limitação, portabilidade ou oposição, nos termos da lei. Alguns
              registos podem ser conservados por obrigação legal. Reclamações podem ser apresentadas à autoridade de
              proteção de dados competente.
            </p>
          </section>
          <div className="flex items-start gap-2 rounded-2xl border border-[#fecdd3] bg-[#fff1f2] p-4 text-[#9f1239]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Esta política descreve o tratamento atual. Antes de operar comercialmente, a entidade responsável deve
              validar o texto com aconselhamento jurídico e publicar os contactos legais completos.
            </p>
          </div>
          <Link to="/termos" className="font-semibold text-[#fe2c55] underline">
            Termos e Condições
          </Link>
        </div>
      </article>
    </PublicLayout>
  );
}
