import { fetchPinned } from './pinned_fetch.ts';
import {
  MAX_HTML_BYTES,
  MAX_REDIRECTS,
  assertPublicHost,
  isRedirectStatus,
  redirectTarget,
  validateSourceUrl,
} from './security.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app-runtime',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_TEXT_CHARS = 14_000;
const READ_TIMEOUT_MS = 5_000;
const OPENROUTER_TIMEOUT_MS = 30_000;
const DEFAULT_MODEL = 'openrouter/free';
const FALLBACK_MODELS = [
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'nvidia/nemotron-3.5-lightning:free',
];

type Extracted = {
  company_name: string;
  company_description: string;
  products_description: string;
  benefits: string[];
  location: string;
  video_url: string | null;
  risk_flags: string[];
};

type Job = {
  id: string;
  created_by: string;
  source_url: string;
  status: string;
};

class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function env(name: string): string {
  return Deno.env.get(name)?.trim() ?? '';
}

function supabaseUrl(): string {
  const value = env('SUPABASE_URL');
  if (!value) throw new Error('SUPABASE_URL não configurado.');
  return value.replace(/\/+$/, '');
}

function serviceHeaders(extra: Record<string, string> = {}) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY não configurado.');
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function rest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    ...init,
    headers: serviceHeaders(init.headers as Record<string, string> | undefined),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Supabase REST ${response.status}: ${detail}`);
  }
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function publicSiteUrl(): string {
  return env('PUBLIC_SITE_URL') || 'https://tiktocashpay.github.io/tiktok-cashpay';
}

async function readLimited(response: Response): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_HTML_BYTES) {
    throw new HttpError('A página excede 1 MB.', 413);
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { done, value } = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new HttpError('A leitura da página demorou demasiado.', 504)),
          READ_TIMEOUT_MS,
        );
      }),
    ]).finally(() => {
      if (timer !== undefined) clearTimeout(timer);
    });
    if (done) break;
    if (!value) continue;
    bytes += value.byteLength;
    if (bytes > MAX_HTML_BYTES) {
      await reader.cancel();
      throw new HttpError('A página excede 1 MB.', 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

async function resolveDns(host: string, type: 'A' | 'AAAA'): Promise<string[]> {
  try {
    return await Deno.resolveDns(host, type);
  } catch {
    return [];
  }
}

async function fetchPage(rawUrl: string): Promise<{ response: Response; finalUrl: string }> {
  let current = validateSourceUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const addresses = await assertPublicHost(current, resolveDns);
    const response = await fetchPinned(
      current,
      addresses,
      `TikTokCashPayBot/1.0 (+${publicSiteUrl()})`,
    );
    if (!isRedirectStatus(response.status)) {
      return { response, finalUrl: current.toString() };
    }
    current = redirectTarget(current, response.headers.get('location'));
  }
  throw new Error('Demasiados redirecionamentos.');
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function cleanUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeExtracted(value: unknown): Extracted {
  const row = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const benefits = Array.isArray(row.benefits)
    ? row.benefits.map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 8)
    : [];
  const riskFlags = Array.isArray(row.risk_flags)
    ? row.risk_flags.map((item) => cleanText(item, 80)).filter(Boolean).slice(0, 8)
    : [];
  return {
    company_name: cleanText(row.company_name, 120),
    company_description: cleanText(row.company_description, 700),
    products_description: cleanText(row.products_description, 700),
    benefits,
    location: cleanText(row.location, 160),
    video_url: cleanUrl(row.video_url),
    risk_flags: riskFlags,
  };
}

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('A IA não devolveu JSON válido.');
  }
}

function hasExtractedData(extracted: Extracted): boolean {
  return Boolean(
    extracted.company_name ||
    extracted.company_description ||
    extracted.products_description ||
    extracted.location ||
    extracted.benefits.length ||
    extracted.risk_flags.length,
  );
}

async function callOpenRouter(model: string, sourceUrl: string, text: string): Promise<Extracted> {
  const apiKey = env('OPENROUTER_API_KEY');
  if (!apiKey) throw new Error('OPENROUTER_API_KEY não configurado.');
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': publicSiteUrl(),
      'X-Title': 'TikTok CashPay AI Ad Importer',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'Extract advertising data from a public web page. Return only a JSON object. ' +
            'Use only facts present in the text; do not invent names, contacts, prices or claims. ' +
            'Keys: company_name (string), company_description (string, max 600 chars), ' +
            'products_description (string, max 600 chars), benefits (array of max 6 short strings), ' +
            'location (string), video_url (string or null), risk_flags (array of short policy flags). ' +
            'Risk flags include alcohol, gambling, adult, weapons, medical_claim, financial_promise, ' +
            'misleading_claim or unknown. Empty string/array when the page does not say it.',
        },
        {
          role: 'user',
          content: `URL: ${sourceUrl}\n\nPAGE TEXT:\n${text}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(OPENROUTER_TIMEOUT_MS),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`OpenRouter ${response.status}: ${detail}`);
  }
  const payload = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error('A IA não devolveu conteúdo.');
  return normalizeExtracted(parseJsonObject(content));
}

async function extractWithOpenRouter(sourceUrl: string, text: string): Promise<{ extracted: Extracted; model: string }> {
  const primary = env('OPENROUTER_MODEL') || DEFAULT_MODEL;
  const models = [...new Set([primary, ...FALLBACK_MODELS])];
  let best: { extracted: Extracted; model: string } | null = null;
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const extracted = await callOpenRouter(model, sourceUrl, text);
      if (hasExtractedData(extracted)) return { extracted, model };
      best ??= { extracted, model };
    } catch (error) {
      lastError = error;
    }
  }

  if (best) return best;
  throw lastError instanceof Error ? lastError : new Error('A IA não conseguiu extrair dados.');
}

async function authenticate(req: Request): Promise<{ id: string }> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) throw new Error('Sessão necessária.');
  const anonKey = env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY');
  if (!anonKey) throw new Error('SUPABASE_ANON_KEY não configurado.');
  const response = await fetch(`${supabaseUrl()}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: anonKey },
  });
  if (!response.ok) throw new Error('Sessão inválida.');
  const user = await response.json() as { id?: string };
  if (!user.id) throw new Error('Sessão inválida.');
  return { id: user.id };
}

async function rpc<T>(name: string, payload: Record<string, unknown>, accessToken: string): Promise<T> {
  const anonKey = env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY');
  if (!anonKey) throw new Error('SUPABASE_ANON_KEY não configurado.');
  const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: accessToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const detail = await response.text();
    let message = detail.slice(0, 500);
    try {
      const parsed = JSON.parse(detail) as { message?: string };
      if (parsed.message) message = parsed.message;
    } catch {
      // Mantém o corpo original quando não é JSON.
    }
    throw new HttpError(message, response.status);
  }
  return await response.json() as T;
}

async function createJob(sourceUrl: string, accessToken: string): Promise<Job> {
  return rpc<Job>('create_ad_import_job', { p_source_url: sourceUrl }, accessToken);
}

async function claimJob(jobId: string, accessToken: string): Promise<Job & { processing_token: string }> {
  return rpc<Job & { processing_token: string }>('claim_ad_import_job', { p_job_id: jobId }, accessToken);
}

async function finishJob(jobId: string, token: string, patch: Record<string, unknown>) {
  const updated = await rest(
    `ad_import_jobs?id=eq.${encodeURIComponent(jobId)}&processing_token=eq.${encodeURIComponent(token)}&status=eq.processing`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(patch),
    },
  );
  if (!Array.isArray(updated) || updated.length === 0) {
    throw new HttpError('A reivindicação da importação expirou.', 409);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  let job: (Job & { processing_token: string }) | null = null;
  try {
    await authenticate(req);
    const accessToken = req.headers.get('Authorization') ?? '';
    const body = await req.json() as { source_url?: string; job_id?: string };
    const requestedId = cleanText(body.job_id, 64);
    const created = requestedId
      ? { id: requestedId }
      : await createJob(cleanText(body.source_url, 2000), accessToken);
    job = await claimJob(created.id, accessToken);

    const sourceUrl = validateSourceUrl(job.source_url).toString();
    const { response: page, finalUrl } = await fetchPage(sourceUrl);
    if (!page.ok) throw new Error(`A página respondeu ${page.status}.`);
    const contentType = page.headers.get('content-type') ?? '';
    if (
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      throw new Error('A página não é HTML/texto.');
    }
    const text = htmlToText(await readLimited(page));
    if (text.length < 80) throw new Error('A página não tem texto suficiente.');

    const result = await extractWithOpenRouter(finalUrl, text);
    await finishJob(job.id, job.processing_token, {
      status: 'completed',
      provider: 'openrouter',
      model: result.model,
      extracted: result.extracted,
      error: null,
    });
    return json({ job_id: job.id, status: 'completed', model: result.model, extracted: result.extracted });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha na importação.';
    if (job) {
      try {
        await finishJob(job.id, job.processing_token, { status: 'failed', error: message.slice(0, 500) });
      } catch {
        // A resposta original continua a ser o erro relevante.
      }
    }
    return json({ error: message }, error instanceof HttpError ? error.status : 400);
  }
});
