import { useEffect, useState, type FormEvent } from 'react';
import { Download, ShieldCheck, Upload } from 'lucide-react';
import type { OfficialAppSettings } from '../types';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { Alert, Button, Card, Field, Spinner, TextInput } from './ui';

const MAX_APK_BYTES = 100 * 1024 * 1024;

export function AdminOfficialApp() {
  const { push } = useToast();
  const [settings, setSettings] = useState<OfficialAppSettings | null>(null);
  const [form, setForm] = useState({ url: '', version: '1.1.0', enabled: false });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .adminOfficialApp()
      .then((row) => {
        setSettings(row);
        setForm({ url: row.url ?? '', version: row.version || '1.1.0', enabled: row.enabled });
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível carregar o app oficial.'));
  }, []);

  async function upload() {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setError('Selecione um ficheiro .apk.');
      return;
    }
    if (file.size > MAX_APK_BYTES) {
      setError('O APK não pode exceder 100 MB.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const url = await api.uploadOfficialApp(file);
      setForm((value) => ({ ...value, url }));
      push('APK carregado. Guarde a configuração para publicar.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o APK.');
    } finally {
      setUploading(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (form.enabled && !form.url.trim()) {
      setError('Indique o URL do APK antes de ativar o download.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const next = await api.adminSaveOfficialApp({
        url: form.url.trim(),
        version: form.version.trim(),
        enabled: form.enabled,
      });
      setSettings(next);
      setForm({ url: next.url ?? '', version: next.version || '1.1.0', enabled: next.enabled });
      push('App oficial atualizado.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  if (settings === null && !error) return <Spinner />;

  return (
    <Card className="mt-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Download className="h-4 w-4" /> App oficial para download
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
            O botão de download aparece no site quando esta opção está ativa. Saques e pagamentos de utilizadores
            continuam disponíveis apenas dentro da app instalada.
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${settings?.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
          {settings?.enabled ? 'Publicado' : 'Não publicado'}
        </span>
      </div>

      <form className="mt-5 space-y-4" onSubmit={save}>
        {error && <Alert tone="danger">{error}</Alert>}

        <Field label="URL do APK oficial" htmlFor="official-app-url" hint="https://.../tiktok-cashpay.apk ou /downloads/...">
          <TextInput
            id="official-app-url"
            value={form.url}
            onChange={(event) => setForm((value) => ({ ...value, url: event.target.value }))}
            placeholder="https://.../tiktok-cashpay.apk"
            inputMode="url"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Versão" htmlFor="official-app-version">
            <TextInput
              id="official-app-version"
              value={form.version}
              onChange={(event) => setForm((value) => ({ ...value, version: event.target.value }))}
              placeholder="1.1.0"
              maxLength={40}
            />
          </Field>
          <div className="flex items-end">
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) => setForm((value) => ({ ...value, enabled: event.target.checked }))}
                className="h-4 w-4 accent-[#fe2c55]"
              />
              Mostrar download no site
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
          <p className="text-sm font-semibold text-navy-900">Ou carregue o APK para o armazenamento oficial</p>
          <p className="mt-1 text-xs text-slate-500">Ficheiro .apk até 100 MB. O URL é preenchido automaticamente.</p>
          <input
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
          />
          <Button type="button" variant="secondary" className="mt-3" loading={uploading} disabled={!file} onClick={() => void upload()}>
            <Upload className="h-4 w-4" /> Carregar APK
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saving}>
            Guardar app oficial
          </Button>
          {form.url && (
            <a href={form.url} target="_blank" rel="noreferrer noopener" className="text-sm font-semibold text-navy-800 underline">
              Testar link
            </a>
          )}
        </div>
      </form>

      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        Publique apenas APK assinado pela equipa. O site nunca pede dados de pagamento no browser; essas operações
        ficam na app instalada.
      </p>
    </Card>
  );
}
