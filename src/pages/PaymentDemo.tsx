import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, ShieldCheck, Smartphone, Upload, UserRound, Wallet } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import {
  PaymentAmount,
  PaymentFlowShell,
  PaymentMethodCard,
  PaymentNextButton,
  PaymentPanel,
  PaymentReceipt,
  VerificationList,
} from '../components/PaymentFlow';
import { formatDateTime, formatMoney } from '../lib/format';
import { compressProofFile } from '../lib/imageCompression';

const STEPS = [
  { key: 'payee', label: 'Participante', description: 'Quem recebe' },
  { key: 'amount', label: 'Valor e destino', description: 'Conta mobile' },
  { key: 'pay', label: 'Pagamento', description: 'Fora da plataforma' },
  { key: 'proof', label: 'Comprovativo', description: 'Compressão e registo' },
  { key: 'done', label: 'Confirmação', description: 'Histórico e retenção' },
];

const PAYEES = [
  { id: 'ana', name: 'Ana Domingos', phone: '+244 923 456 789', country: 'Angola', operator: 'Unitel Money', amount: 12500, currency: 'AOA' },
  { id: 'bruno', name: 'Bruno Kiala', phone: '+244 934 112 233', country: 'Angola', operator: 'Afrimoney', amount: 18750, currency: 'AOA' },
  { id: 'carla', name: 'Carla Menezes', phone: '+258 84 555 0123', country: 'Moçambique', operator: 'M-Pesa', amount: 2400, currency: 'MZN' },
];

const DEMO_REFERENCE = 'DEMO-2026-00184';
const BACK_BUTTON =
  'inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white/70 hover:bg-white/5';

type ProofState = { name: string; originalBytes: number; compressedBytes: number };

function bytesLabel(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function reductionLabel(proof: ProofState) {
  if (proof.compressedBytes >= proof.originalBytes) return 'Sem redução adicional';
  return `${Math.round((1 - proof.compressedBytes / proof.originalBytes) * 100)}% menor`;
}

function PayeeCard({ payee, selected, onSelect }: { payee: (typeof PAYEES)[number]; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${
        selected ? 'border-[#25f4ee]/60 bg-[#25f4ee]/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'
      }`}
    >
      <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${selected ? 'bg-[#25f4ee] text-[#061014]' : 'bg-white/10 text-white/60'}`}>
        <UserRound className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{payee.name}</span>
        <span className="mt-0.5 block text-xs text-white/50">{payee.operator} · {payee.country}</span>
        <span className="mt-1 block font-mono text-[11px] text-white/70">{payee.phone}</span>
      </span>
      <span className="text-right">
        <span className="block text-sm font-semibold text-white">{formatMoney(payee.amount, payee.currency)}</span>
        {selected && <span className="mt-1 block text-[10px] font-bold text-[#25f4ee]">SELECIONADO</span>}
      </span>
    </button>
  );
}

export function PaymentDemoPage() {
  const [step, setStep] = useState(0);
  const [payeeId, setPayeeId] = useState(PAYEES[0].id);
  const [proof, setProof] = useState<ProofState | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString());
  const payee = PAYEES.find((item) => item.id === payeeId) ?? PAYEES[0];

  async function handleProof(file: File | null) {
    setError(null);
    setProof(null);
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await compressProofFile(file);
      setProof({ name: compressed.name, originalBytes: file.size, compressedBytes: compressed.size });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível comprimir a imagem.');
    } finally {
      setCompressing(false);
    }
  }

  function useExampleProof() {
    setError(null);
    setProof({ name: 'comprovativo-demo.jpg', originalBytes: 5 * 1024 * 1024, compressedBytes: 420 * 1024 });
  }

  function reset() {
    setStep(0);
    setProof(null);
    setError(null);
    setPaidAt(new Date().toISOString());
  }

  const aside = (
    <div className="space-y-3">
      <PaymentPanel>
        <p className="flex items-center gap-2 text-xs font-semibold text-white/80">
          <ShieldCheck className="h-4 w-4 text-[#25f4ee]" /> Demonstração pública
        </p>
        <p className="mt-1.5 text-[11px] leading-5 text-white/45">
          Nomes, números e valores são fictícios. Nenhum pagamento é efetuado e nenhum ficheiro é enviado. A compressão de imagem é real e acontece no browser.
        </p>
        <Link to="/politica-pagamentos" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#25f4ee] hover:underline">
          Consultar a política de pagamentos
        </Link>
      </PaymentPanel>

      <PaymentPanel>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Resumo</p>
        <dl className="mt-2 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-3"><dt className="text-white/45">Beneficiário</dt><dd className="text-right font-medium text-white/85">{payee.name}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-white/45">Destino</dt><dd className="text-right font-medium text-white/85">{payee.operator} · {payee.country}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-white/45">Valor</dt><dd className="text-right font-medium text-white/85">{formatMoney(payee.amount, payee.currency)}</dd></div>
          <div className="flex items-center justify-between gap-3"><dt className="text-white/45">Referência</dt><dd className="font-mono text-right text-white/85">{DEMO_REFERENCE}</dd></div>
        </dl>
      </PaymentPanel>

      <PaymentPanel>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Privacidade e retenção</p>
        <p className="mt-1.5 text-[11px] leading-5 text-white/50">
          Os comprovativos circulam apenas dentro da plataforma, são validados manualmente pelo lojista e eliminados após 3 dias. Permanece o histórico com referência, data, valor e estado.
        </p>
      </PaymentPanel>
    </div>
  );

  return (
    <PublicLayout>
      <div className="container-page max-w-6xl py-8 sm:py-10">
        <Link to="/politica-pagamentos" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#fe2c55]">
          <ArrowLeft className="h-3.5 w-3.5" /> Política de pagamentos
        </Link>

        <PaymentFlowShell
          eyebrow="Demonstração pública · sem dados reais"
          title="Etapas do pagamento ao participante"
          description="Percorra o mesmo fluxo usado pela loja: escolha do participante, confirmação do valor, pagamento mobile, comprovativo e registo final."
          steps={STEPS}
          current={step}
          aside={aside}
        >
          {step === 0 && (
            <PaymentPanel>
              <p className="flex items-center gap-2 text-sm font-semibold text-white/85"><UserRound className="h-4 w-4 text-[#25f4ee]" /> 1. Escolha o participante</p>
              <p className="mt-1 text-xs leading-5 text-white/45">O pagamento é feito a utilizadores do mesmo país, por mobile money. Selecione um beneficiário fictício.</p>
              <div className="mt-4 space-y-2">
                {PAYEES.map((item) => <PayeeCard key={item.id} payee={item} selected={item.id === payeeId} onSelect={() => setPayeeId(item.id)} />)}
              </div>
              <div className="mt-4"><PaymentNextButton onClick={() => setStep(1)}>Continuar para o valor</PaymentNextButton></div>
            </PaymentPanel>
          )}

          {step === 1 && (
            <PaymentPanel>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold text-white/85"><Wallet className="h-4 w-4 text-[#25f4ee]" /> 2. Confirme o valor e o destino</p>
                  <p className="mt-1 max-w-md text-xs leading-5 text-white/45">A loja paga diretamente ao participante. A plataforma apenas calcula a obrigação e registra o histórico.</p>
                </div>
                <PaymentAmount label="Valor a pagar" amount={payee.amount} currency={payee.currency} />
              </div>
              <dl className="mt-4 grid gap-2 rounded-2xl border border-white/10 bg-black/20 p-4 text-xs sm:grid-cols-2">
                <div><dt className="text-white/40">Beneficiário</dt><dd className="mt-0.5 font-medium text-white/85">{payee.name}</dd></div>
                <div><dt className="text-white/40">Contacto mobile</dt><dd className="mt-0.5 font-mono font-medium text-white/85">{payee.phone}</dd></div>
                <div><dt className="text-white/40">Operador</dt><dd className="mt-0.5 font-medium text-white/85">{payee.operator}</dd></div>
                <div><dt className="text-white/40">País</dt><dd className="mt-0.5 font-medium text-white/85">{payee.country}</dd></div>
              </dl>
              <div className="mt-4">
                <PaymentMethodCard title="Mobile money" subtitle="Transferência direta para o número indicado. O comprovativo é anexado depois." meta={`${payee.operator} · ${payee.country}`} selected onSelect={() => undefined} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => setStep(0)} className={BACK_BUTTON}><ArrowLeft className="h-4 w-4" /> Voltar</button>
                <PaymentNextButton onClick={() => setStep(2)}>Ir para o pagamento</PaymentNextButton>
              </div>
            </PaymentPanel>
          )}

          {step === 2 && (
            <PaymentPanel>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold text-white/85"><Smartphone className="h-4 w-4 text-[#25f4ee]" /> 3. Efetue o pagamento mobile</p>
                  <p className="mt-1 max-w-md text-xs leading-5 text-white/45">Abra a aplicação do operador e envie o valor para o número abaixo. Use a referência para identificar a operação.</p>
                </div>
                <PaymentAmount label="Valor a enviar" amount={payee.amount} currency={payee.currency} />
              </div>
              <div className="mt-4 rounded-2xl border border-[#25f4ee]/20 bg-[#25f4ee]/[0.06] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#25f4ee]">Destino</p>
                <p className="mt-1 font-mono text-lg font-bold text-white">{payee.phone}</p>
                <p className="mt-0.5 text-xs text-white/50">{payee.name} · {payee.operator} · {payee.country}</p>
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Referência</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white">{DEMO_REFERENCE}</p>
              </div>
              <ol className="mt-4 space-y-2 text-xs leading-5 text-white/55">
                <li>1. Confirme o nome e o número antes de enviar.</li>
                <li>2. Envie exatamente o valor indicado.</li>
                <li>3. Guarde o comprovativo emitido pelo operador.</li>
              </ol>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => setStep(1)} className={BACK_BUTTON}><ArrowLeft className="h-4 w-4" /> Voltar</button>
                <PaymentNextButton onClick={() => setStep(3)}>Já paguei — registar comprovativo</PaymentNextButton>
              </div>
            </PaymentPanel>
          )}

          {step === 3 && (
            <PaymentPanel>
              <p className="flex items-center gap-2 text-sm font-semibold text-white/85"><FileText className="h-4 w-4 text-[#25f4ee]" /> 4. Registe o comprovativo</p>
              <p className="mt-1 text-xs leading-5 text-white/45">Carregue uma imagem para ver a compressão real no browser. Nesta demonstração, o ficheiro não é enviado. Depois de validado, o comprovativo fica disponível durante 3 dias.</p>
              <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.03] px-4 py-6 text-center hover:border-[#25f4ee]/50">
                <Upload className="h-5 w-5 text-[#25f4ee]" />
                <span className="mt-2 text-sm font-semibold text-white">Escolher imagem</span>
                <span className="mt-0.5 text-[11px] text-white/40">JPG, PNG ou WebP · até 5 MB</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { void handleProof(event.target.files?.[0] ?? null); event.currentTarget.value = ''; }} />
              </label>
              <button type="button" onClick={useExampleProof} className="mt-3 inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-[#25f4ee] hover:underline">
                <CheckCircle2 className="h-4 w-4" /> Usar comprovativo de exemplo (5 MB)
              </button>
              {compressing && <p className="mt-3 flex items-center gap-2 text-xs text-white/60"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> A comprimir imagem…</p>}
              {proof && (
                <div className="mt-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-4 text-xs">
                  <p className="font-semibold text-emerald-300">{proof.name}</p>
                  <p className="mt-1 text-white/60">{bytesLabel(proof.originalBytes)} → <strong className="text-white">{bytesLabel(proof.compressedBytes)}</strong> · {reductionLabel(proof)}</p>
                  <p className="mt-1 text-[11px] text-white/40">Máximo permitido: 5 MB. A compressão reduz dimensões e qualidade antes do envio.</p>
                </div>
              )}
              {error && <p className="mt-3 text-xs font-medium text-rose-300">{error}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => setStep(2)} className={BACK_BUTTON}><ArrowLeft className="h-4 w-4" /> Voltar</button>
                <PaymentNextButton disabled={!proof || compressing} onClick={() => setStep(4)}>Registar comprovativo</PaymentNextButton>
              </div>
            </PaymentPanel>
          )}

          {step === 4 && (
            <PaymentPanel>
              <PaymentReceipt amount={payee.amount} currency={payee.currency} reference={DEMO_REFERENCE} paidAt={paidAt} recipient={payee.name} method={`Mobile money · ${payee.operator}`} status="Pagamento registado" />
              <div className="mt-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Depois do registo</p>
                <div className="mt-2">
                  <VerificationList
                    items={[
                      { label: 'Comprovativo recebido e comprimido', detail: proof ? `${proof.name} · ${bytesLabel(proof.originalBytes)} → ${bytesLabel(proof.compressedBytes)}` : 'Comprovativo de demonstração.', status: 'done' },
                      { label: 'Validação manual pelo lojista', detail: 'A loja confere referência, valor, data e contacto de destino.', status: 'active' },
                      { label: 'Eliminação do ficheiro após 3 dias', detail: 'O ficheiro sai do Storage; referência, data, valor e estado permanecem no histórico.', status: 'pending' },
                    ]}
                  />
                </div>
              </div>
              <p className="mt-4 text-[11px] leading-5 text-white/40">Registo criado em {formatDateTime(paidAt)}. Esta demonstração não cria obrigações nem movimenta dinheiro.</p>
              <div className="mt-4"><PaymentNextButton onClick={reset}>Recomeçar demonstração</PaymentNextButton></div>
            </PaymentPanel>
          )}

          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {[
              ['Compressão real', 'A imagem é processada no browser antes do envio.'],
              ['Validação manual', 'O lojista confere referência, valor, data e destino.'],
              ['Retenção de 3 dias', 'O ficheiro sai do Storage; o histórico permanece.'],
            ].map(([title, text]) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[11px] font-semibold text-white/80">{title}</p>
                <p className="mt-1 text-[11px] leading-4 text-white/40">{text}</p>
              </div>
            ))}
          </div>
        </PaymentFlowShell>
      </div>
    </PublicLayout>
  );
}
