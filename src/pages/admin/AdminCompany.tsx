import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Plus, Trash2 } from 'lucide-react';
import type { CompanyPartner, CompanyProfile } from '../../types';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { Shell } from '../../components/Shell';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Spinner,
  TextArea,
  TextInput,
} from '../../components/ui';

const EMPTY_COMPANY: Omit<CompanyProfile, 'id' | 'updated_at'> = {
  display_name: 'TikTok CashPay',
  legal_name: '',
  tax_id: '',
  email: '',
  phone: '',
  address: '',
  company_type: '',
  registered_office: '',
  sic_code: '',
  director_name: '',
  website: '',
  description: '',
  logo_url: '',
};

const EMPTY_PARTNER: Omit<CompanyPartner, 'id' | 'created_at' | 'updated_at'> & { id?: string } = {
  name: '',
  partnership_type: '',
  description: '',
  website: '',
  logo_url: '',
  sort_order: 0,
  is_active: true,
};

export function AdminCompany() {
  const { push } = useToast();
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [partners, setPartners] = useState<CompanyPartner[] | null>(null);
  const [form, setForm] = useState(EMPTY_COMPANY);
  const [partnerForm, setPartnerForm] = useState(EMPTY_PARTNER);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function reload() {
    const [profile, rows] = await Promise.all([api.adminCompanyProfile(), api.adminCompanyPartners()]);
    setCompany(profile);
    setForm({
      display_name: profile.display_name,
      legal_name: profile.legal_name,
      tax_id: profile.tax_id,
      email: profile.email,
      phone: profile.phone,
      address: profile.address,
      company_type: profile.company_type,
      registered_office: profile.registered_office,
      sic_code: profile.sic_code,
      director_name: profile.director_name,
      website: profile.website,
      description: profile.description,
      logo_url: profile.logo_url,
    });
    setPartners(rows);
  }

  useEffect(() => {
    reload().catch(() => {
      setCompany(null);
      setPartners([]);
    });
  }, []);

  async function saveCompany(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (form.display_name.trim().length < 2) {
      setError('Indique o nome público da empresa.');
      return;
    }
    if (!form.legal_name.trim() || !form.tax_id.trim() || !form.email.trim() || !form.phone.trim() || !form.address.trim()) {
      setError('Para lançamento comercial, preencha razão social, NIF, email, telefone e endereço legal.');
      return;
    }
    setSaving(true);
    try {
      const row = await api.adminSaveCompanyProfile(form);
      setCompany(row);
      push('Dados da empresa guardados.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  function startPartner(row?: CompanyPartner) {
    setPartnerForm(
      row
        ? {
            id: row.id,
            name: row.name,
            partnership_type: row.partnership_type,
            description: row.description,
            website: row.website,
            logo_url: row.logo_url,
            sort_order: row.sort_order,
            is_active: row.is_active,
          }
        : { ...EMPTY_PARTNER },
    );
    setOpen(true);
  }

  async function savePartner(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (partnerForm.name.trim().length < 2) {
      setError('Indique o nome da empresa parceira.');
      return;
    }
    setSaving(true);
    try {
      await api.adminSaveCompanyPartner(partnerForm);
      setOpen(false);
      push('Empresa parceira guardada.', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  async function removePartner(id: string) {
    if (!window.confirm('Remover esta empresa parceira?')) return;
    try {
      await api.adminDeleteCompanyPartner(id);
      push('Empresa parceira removida.', 'success');
      await reload();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível remover.', 'error');
    }
  }

  if (company === null || partners === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Administração"
        title="Empresa e parceiros"
        description="Dados institucionais apresentados no site e empresas parceiras da TikTok CashPay."
        actions={
          <Button onClick={() => startPartner()}>
            <Plus className="h-4 w-4" /> Nova empresa parceira
          </Button>
        }
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <Building2 className="h-4 w-4" /> Dados da empresa
          </h2>
          <form className="mt-4 space-y-4" onSubmit={saveCompany}>
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome público" htmlFor="company-display">
                <TextInput
                  id="company-display"
                  value={form.display_name}
                  maxLength={80}
                  onChange={(event) => setForm({ ...form, display_name: event.target.value })}
                />
              </Field>
              <Field label="Razão social" htmlFor="company-legal">
                <TextInput
                  id="company-legal"
                  value={form.legal_name}
                  maxLength={120}
                  onChange={(event) => setForm({ ...form, legal_name: event.target.value })}
                />
              </Field>
              <Field label="NIF / identificação fiscal" htmlFor="company-tax">
                <TextInput
                  id="company-tax"
                  value={form.tax_id}
                  maxLength={40}
                  onChange={(event) => setForm({ ...form, tax_id: event.target.value })}
                />
              </Field>
              <Field label="Tipo de sociedade" htmlFor="company-type">
                <TextInput
                  id="company-type"
                  value={form.company_type}
                  maxLength={80}
                  onChange={(event) => setForm({ ...form, company_type: event.target.value })}
                />
              </Field>
              <Field label="SIC / atividade" htmlFor="company-sic">
                <TextInput
                  id="company-sic"
                  value={form.sic_code}
                  maxLength={40}
                  onChange={(event) => setForm({ ...form, sic_code: event.target.value })}
                />
              </Field>
              <Field label="Email" htmlFor="company-email">
                <TextInput
                  id="company-email"
                  type="email"
                  value={form.email}
                  maxLength={120}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
              </Field>
              <Field label="Telefone" htmlFor="company-phone">
                <TextInput
                  id="company-phone"
                  value={form.phone}
                  maxLength={40}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </Field>
              <Field label="Website" htmlFor="company-website">
                <TextInput
                  id="company-website"
                  value={form.website}
                  maxLength={160}
                  onChange={(event) => setForm({ ...form, website: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Endereço" htmlFor="company-address">
              <TextInput
                id="company-address"
                value={form.address}
                maxLength={160}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Sede registada" htmlFor="company-registered-office">
                <TextInput
                  id="company-registered-office"
                  value={form.registered_office}
                  maxLength={160}
                  onChange={(event) => setForm({ ...form, registered_office: event.target.value })}
                />
              </Field>
              <Field label="Diretor" htmlFor="company-director">
                <TextInput
                  id="company-director"
                  value={form.director_name}
                  maxLength={120}
                  onChange={(event) => setForm({ ...form, director_name: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Logótipo (URL)" htmlFor="company-logo">
              <TextInput
                id="company-logo"
                value={form.logo_url}
                maxLength={300}
                onChange={(event) => setForm({ ...form, logo_url: event.target.value })}
              />
            </Field>
            <Field label="Descrição" htmlFor="company-description">
              <TextArea
                id="company-description"
                value={form.description}
                maxLength={500}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <Button type="submit" loading={saving}>
              Guardar dados da empresa
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Pré-visualização</p>
            <p className="mt-2 text-lg font-extrabold text-navy-900">{form.display_name || 'TikTok CashPay'}</p>
            <p className="mt-1 text-xs text-slate-500">{form.legal_name || 'Razão social'}</p>
            <p className="mt-2 text-sm text-slate-600">{form.description || 'Descrição institucional.'}</p>
            <p className="mt-2 text-xs text-slate-500">{form.email || 'email@empresa.com'}</p>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Empresas parceiras</p>
            {partners.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="Sem parceiros"
                  description="Adicione empresas parceiras para mostrar no site."
                  action={<Button onClick={() => startPartner()}>Adicionar parceiro</Button>}
                />
              </div>
            ) : (
              <ul className="mt-3 space-y-3">
                {partners.map((row) => (
                  <li key={row.id} className="rounded-lg border border-line p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-navy-900">{row.name}</p>
                        <p className="text-xs text-slate-500">{row.partnership_type || 'Parceiro'}</p>
                      </div>
                      <Badge label={row.is_active ? 'Ativo' : 'Inativo'} tone={row.is_active ? 'success' : 'neutral'} />
                    </div>
                    {row.description && <p className="mt-1 text-xs text-slate-600">{row.description}</p>}
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => startPartner(row)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void removePartner(row.id)}>
                        <Trash2 className="h-3.5 w-3.5" /> Remover
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={partnerForm.id ? 'Editar empresa parceira' : 'Nova empresa parceira'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="partner-form" loading={saving}>
              Guardar
            </Button>
          </>
        }
      >
        <form id="partner-form" className="space-y-4" onSubmit={savePartner}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Nome" htmlFor="partner-name">
            <TextInput
              id="partner-name"
              value={partnerForm.name}
              maxLength={80}
              onChange={(event) => setPartnerForm({ ...partnerForm, name: event.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo de parceria" htmlFor="partner-type">
              <TextInput
                id="partner-type"
                value={partnerForm.partnership_type}
                maxLength={60}
                onChange={(event) => setPartnerForm({ ...partnerForm, partnership_type: event.target.value })}
              />
            </Field>
            <Field label="Ordem" htmlFor="partner-order">
              <TextInput
                id="partner-order"
                type="number"
                value={String(partnerForm.sort_order)}
                onChange={(event) => setPartnerForm({ ...partnerForm, sort_order: Number(event.target.value) || 0 })}
              />
            </Field>
          </div>
          <Field label="Website" htmlFor="partner-website">
            <TextInput
              id="partner-website"
              value={partnerForm.website}
              maxLength={160}
              onChange={(event) => setPartnerForm({ ...partnerForm, website: event.target.value })}
            />
          </Field>
          <Field label="Logótipo (URL)" htmlFor="partner-logo">
            <TextInput
              id="partner-logo"
              value={partnerForm.logo_url}
              maxLength={300}
              onChange={(event) => setPartnerForm({ ...partnerForm, logo_url: event.target.value })}
            />
          </Field>
          <Field label="Descrição" htmlFor="partner-description">
            <TextArea
              id="partner-description"
              value={partnerForm.description}
              maxLength={300}
              onChange={(event) => setPartnerForm({ ...partnerForm, description: event.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={partnerForm.is_active}
              onChange={(event) => setPartnerForm({ ...partnerForm, is_active: event.target.checked })}
              className="h-4 w-4 rounded border-slate-300"
            />
            Visível no site
          </label>
        </form>
      </Modal>
    </Shell>
  );
}
