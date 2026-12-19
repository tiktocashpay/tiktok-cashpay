import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, Megaphone, ShieldCheck } from 'lucide-react';
import type { ExternalAdRequestCreated, ExternalManagerPublic } from '../types';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { PROOF_ACCEPT, isTikTokShortUrl, parseVideoUrl, resolveVideoUrl, validateProofFile } from '../lib/validation';
import { PublicLayout } from '../components/PublicLayout';
import { VideoEmbed } from '../components/VideoEmbed';
import { Alert, Button, Card, EmptyState, Field, Spinner, TextArea, TextInput } from '../components/ui';

type Step = 'form' | 'payment' | 'done';

const initialForm = {
  company_name: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  video_url: '',
  company_description: '',
  products_description: '',
  benefits: '',
  location: '',
  extra_info: '',
};

export function ExternalAdPortal() {
  const { slug = '' } = useParams();
  const [manager, setManager] = useState<ExternalManagerPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>('form');
  const [form, setForm] = useState(initialForm);
  const [created, setCreated] = useState<ExternalAdRequestCreated | null>(null);
  const [methodId, setMethodId] = useState('');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .publicExternalManager(slug)
      .then((row) => {
        if (!active) return;
        setManager(row);
        setMethodId(row.methods?.[0]?.id ?? '');
      })
      .catch(() => {
        if (active) setManager({ available: false, reason: 'Não foi possível abrir este link.' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const selectedMethod = useMemo(
    () => manager?.methods?.find((row) => row.id === methodId) ?? null,
    [manager, methodId],
  );

  function update(field: keyof typeof initialForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submitForm() {
    setError('');
    if (form.company_name.trim().length < 2) return setError('Indique o nome da empresa.');
    if (form.contact_name.trim().length < 2) return setError('Indique o nome do contacto.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.contact_email.trim())) {
      return setError('Indique um email de contacto válido.');
    }
    const videoUrl = await resolveVideoUrl(form.video_url);
    if (!videoUrl || !parseVideoUrl(videoUrl)) {
      return setError(
        isTikTokShortUrl(form.video_url)
          ? 'Não foi possível resolver o link curto do TikTok. Abra o link e copie o endereço completo com /video/.'
          : 'Use um link YouTube, Vimeo, TikTok (link completo) ou um ficheiro MP4/WebM válido.',
      );
    }
    if (form.company_description.trim().length < 10) return setError('Descreva a empresa.');
    if (form.products_description.trim().length < 10) return setError('Descreva os produtos ou serviços.');
    if (form.benefits.trim().length < 5) return setError('Indique os benefícios.');
    if (form.location.trim().length < 2) return setError('Indique a localização da empresa.');

    setSaving(true);
    try {
      const row = await api.createExternalAdRequest(slug, { ...form, video_url: videoUrl });
      setCreated(row);
      setStep('payment');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o pedido.');
    } finally {
      setSaving(false);
    }
  }

  async function submitPayment() {
    if (!created) return;
    setError('');
    if (!selectedMethod) return setError('Selecione um método de pagamento.');
    if (reference.trim().length < 3) return setError('Indique a referência do pagamento.');
    if (!paidOn) return setError('Indique a data do pagamento.');
    if (!proof) return setError('Anexe o comprovativo.');
    const fileError = validateProofFile(proof);
    if (fileError) return setError(fileError);

    setSaving(true);
    try {
      await api.submitExternalAdPayment(created.request_id, created.public_token, {
        method_id: selectedMethod.id,
        reference,
        paid_on: paidOn,
        proof_name: proof.name,
        proof_file: proof,
      });
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o pagamento.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <PublicLayout>
        <Spinner />
      </PublicLayout>
    );
  }

  if (!manager?.available) {
    return (
      <PublicLayout>
        <div className="container-page py-12">
          <EmptyState
            title="Portal indisponível"
            description={manager?.reason ?? 'Este link não está disponível.'}
            action={
              <Link to="/" className="text-sm font-semibold text-navy-800 underline">
                Voltar ao início
              </Link>
            }
          />
        </div>
      </PublicLayout>
    );
  }

  const settings = manager.settings!;
  const price = created?.amount ?? settings.price_amount;
  const currency = created?.currency ?? settings.currency;

  return (
    <PublicLayout>
      <div className="container-page py-10 sm:py-14">
        <div className="mx-auto max-w-4xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#fe2c55]">Publicidade externa TikTok CashPay</p>
          <h1 className="mt-2 text-3xl font-bold text-navy-900 sm:text-4xl">{settings.headline}</h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">{settings.description}</p>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <Card className="p-4">
              <Megaphone className="h-5 w-5 text-navy-800" />
              <p className="mt-2 text-sm font-semibold text-navy-900">Alcance TikTok CashPay</p>
              <p className="mt-1 text-xs text-slate-600">Site, aplicação e zonas estratégicas da plataforma.</p>
            </Card>
            <Card className="p-4">
              <ShieldCheck className="h-5 w-5 text-navy-800" />
              <p className="mt-2 text-sm font-semibold text-navy-900">Revisão de conteúdo</p>
              <p className="mt-1 text-xs text-slate-600">Todos os anúncios passam por aprovação antes da distribuição.</p>
            </Card>
            <Card className="p-4">
              <FileText className="h-5 w-5 text-navy-800" />
              <p className="mt-2 text-sm font-semibold text-navy-900">Pagamento ao gestor</p>
              <p className="mt-1 text-xs text-slate-600">Escolha o método indicado pelo gestor e envie o comprovativo.</p>
            </Card>
          </div>

          {settings.benefits.length > 0 && (
            <Card className="mt-6 p-5">
              <h2 className="font-semibold text-navy-900">Porque contratar através de {manager.manager?.store_name}?</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {settings.benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2 text-sm text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#25f4ee]" />
                    {benefit}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {error && (
            <div className="mt-6">
              <Alert tone="danger">{error}</Alert>
            </div>
          )}

          {step === 'form' && (
            <Card className="mt-6 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-navy-900">Pedido de publicidade</h2>
                  <p className="text-sm text-slate-600">Preencha os dados da empresa e do anúncio.</p>
                </div>
                <p className="rounded-lg bg-[#050507] px-3 py-1.5 text-sm font-semibold text-white">
                  {formatMoney(settings.price_amount, settings.currency)}
                </p>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Empresa" htmlFor="external-company">
                  <TextInput id="external-company" value={form.company_name} onChange={(event) => update('company_name', event.target.value)} />
                </Field>
                <Field label="Pessoa de contacto" htmlFor="external-contact">
                  <TextInput id="external-contact" value={form.contact_name} onChange={(event) => update('contact_name', event.target.value)} />
                </Field>
                <Field label="Email" htmlFor="external-email">
                  <TextInput id="external-email" type="email" value={form.contact_email} onChange={(event) => update('contact_email', event.target.value)} />
                </Field>
                <Field label="Telefone / WhatsApp" htmlFor="external-phone">
                  <TextInput id="external-phone" value={form.contact_phone} onChange={(event) => update('contact_phone', event.target.value)} />
                </Field>
                <Field label="Link do vídeo ou anúncio" htmlFor="external-video" hint="YouTube, Vimeo, TikTok (link completo ou curto) ou ficheiro MP4/WebM.">
                  <TextInput
                    id="external-video"
                    value={form.video_url}
                    onChange={(event) => update('video_url', event.target.value)}
                    onBlur={() => {
                      void resolveVideoUrl(form.video_url).then((resolved) => {
                        if (resolved && resolved !== form.video_url) update('video_url', resolved);
                      });
                    }}
                  />
                </Field>
                {parseVideoUrl(form.video_url) && (
                  <div className="overflow-hidden rounded-xl border border-line bg-[#050507] sm:col-span-2">
                    <VideoEmbed url={form.video_url} title="Pré-visualização do anúncio" aspect="vertical" />
                  </div>
                )}
                <Field label="Localização da empresa" htmlFor="external-location">
                  <TextInput id="external-location" value={form.location} onChange={(event) => update('location', event.target.value)} />
                </Field>
              </div>
              <div className="mt-4 grid gap-4">
                <Field label="Descrição da empresa" htmlFor="external-company-desc">
                  <TextArea id="external-company-desc" rows={3} value={form.company_description} onChange={(event) => update('company_description', event.target.value)} />
                </Field>
                <Field label="Produtos ou serviços" htmlFor="external-products">
                  <TextArea id="external-products" rows={3} value={form.products_description} onChange={(event) => update('products_description', event.target.value)} />
                </Field>
                <Field label="Benefícios dos produtos ou serviços" htmlFor="external-benefits">
                  <TextArea id="external-benefits" rows={3} value={form.benefits} onChange={(event) => update('benefits', event.target.value)} />
                </Field>
                <Field label="Outras informações" htmlFor="external-extra" hint="Opcional.">
                  <TextArea id="external-extra" rows={2} value={form.extra_info} onChange={(event) => update('extra_info', event.target.value)} />
                </Field>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">O pedido fica identificado com o código do gestor responsável.</p>
                <Button onClick={submitForm} loading={saving}>
                  Continuar para pagamento
                </Button>
              </div>
            </Card>
          )}

          {step === 'payment' && created && (
            <Card className="mt-6 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-navy-900">Pagamento</h2>
                  <p className="text-sm text-slate-600">Pedido {created.code} · {created.manager_name}</p>
                </div>
                <p className="rounded-lg bg-[#050507] px-3 py-1.5 text-sm font-semibold text-white">
                  {formatMoney(price, currency)}
                </p>
              </div>
              {settings.payment_instructions && (
                <div className="mt-4">
                  <Alert tone="info">{settings.payment_instructions}</Alert>
                </div>
              )}
              <div className="mt-5 space-y-3">
                <p className="text-sm font-semibold text-navy-900">Método de pagamento</p>
                {manager.methods?.map((method) => (
                  <label
                    key={method.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                      methodId === method.id ? 'border-[#fe2c55] bg-[#fe2c55]/5' : 'border-line hover:border-navy-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="external-method"
                      className="mt-1"
                      checked={methodId === method.id}
                      onChange={() => setMethodId(method.id)}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-navy-900">{method.label}</span>
                      <span className="block text-sm text-slate-600">
                        {method.account_holder} · {method.account_number}
                        {method.bank_name ? ` · ${method.bank_name}` : ''}
                      </span>
                      <span className="block text-xs text-slate-500">{method.currency}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Referência do pagamento" htmlFor="external-reference">
                  <TextInput id="external-reference" value={reference} onChange={(event) => setReference(event.target.value)} />
                </Field>
                <Field label="Data do pagamento" htmlFor="external-paid-on">
                  <TextInput
                    id="external-paid-on"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={paidOn}
                    onChange={(event) => setPaidOn(event.target.value)}
                  />
                </Field>
              </div>
              <div className="mt-4">
                <Field label="Comprovativo" htmlFor="external-proof" hint="PDF, JPG ou PNG até 5 MB.">
                  <input
                    id="external-proof"
                    type="file"
                    accept={PROOF_ACCEPT}
                    onChange={(event) => setProof(event.target.files?.[0] ?? null)}
                    className="block w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"
                  />
                </Field>
              </div>
              <div className="mt-5 flex flex-wrap justify-between gap-2">
                <Button variant="secondary" onClick={() => setStep('form')}>
                  <ArrowLeft className="h-4 w-4" /> Voltar
                </Button>
                <Button onClick={submitPayment} loading={saving}>
                  Enviar pagamento
                </Button>
              </div>
            </Card>
          )}

          {step === 'done' && created && (
            <Card className="mt-6 p-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#25f4ee]" />
              <h2 className="mt-3 text-xl font-bold text-navy-900">Pedido enviado</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                O pedido <strong>{created.code}</strong> foi registado. O anúncio entra em revisão e o gestor vai
                confirmar o pagamento. Guarde este código para acompanhar o processo.
              </p>
              <Link to="/" className="mt-4 inline-block text-sm font-semibold text-navy-800 underline">
                Voltar à TikTok CashPay
              </Link>
            </Card>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
