import { MAX_HTML_BYTES, isRedirectStatus } from './security.ts';

const FETCH_TIMEOUT_MS = 12_000;
const MAX_HEADER_BYTES = 64 * 1024;
const CRLF = new Uint8Array([13, 10]);
const HEADER_END = new Uint8Array([13, 10, 13, 10]);

class ConnectError extends Error {}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

function indexOf(haystack: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function withTimeout<T>(promise: Promise<T>, deadline: number, message: string): Promise<T> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return Promise.reject(new Error(message));
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), remaining);
    }),
  ]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

async function writeAll(conn: Deno.Conn, data: Uint8Array): Promise<void> {
  let offset = 0;
  while (offset < data.length) {
    offset += await conn.write(data.subarray(offset));
  }
}

async function readChunk(conn: Deno.Conn, buffer: Uint8Array, deadline: number): Promise<number | null> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('A página demorou demasiado a responder.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      conn.read(buffer),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('A página demorou demasiado a responder.')), remaining);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function parseHead(bytes: Uint8Array): { status: number; headers: Headers } {
  const lines = new TextDecoder().decode(bytes).split('\r\n');
  const match = lines[0]?.match(/^HTTP\/\d(?:\.\d)?\s+(\d{3})/);
  if (!match) throw new Error('Resposta HTTP inválida.');
  const headers = new Headers();
  for (const line of lines.slice(1)) {
    const separator = line.indexOf(':');
    if (separator <= 0) continue;
    headers.append(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
  }
  return { status: Number(match[1]), headers };
}

function chunkSize(body: Uint8Array, offset: number): { size: number; next: number } | null {
  const lineEnd = indexOf(body, CRLF, offset);
  if (lineEnd < 0) return null;
  const line = new TextDecoder().decode(body.subarray(offset, lineEnd)).split(';')[0].trim();
  if (!/^[0-9a-f]+$/i.test(line)) return null;
  return { size: Number.parseInt(line, 16), next: lineEnd + 2 };
}

function chunkedComplete(body: Uint8Array): boolean {
  let offset = 0;
  while (offset < body.length) {
    const chunk = chunkSize(body, offset);
    if (!chunk) return false;
    offset = chunk.next;
    if (chunk.size === 0) return true;
    offset += chunk.size + 2;
    if (offset > body.length) return false;
  }
  return false;
}

function decodeChunked(body: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let offset = 0;
  while (true) {
    const chunk = chunkSize(body, offset);
    if (!chunk) throw new Error('Resposta chunked inválida.');
    offset = chunk.next;
    if (chunk.size === 0) break;
    if (offset + chunk.size > body.length) throw new Error('Resposta chunked incompleta.');
    parts.push(body.subarray(offset, offset + chunk.size));
    offset += chunk.size + 2;
  }
  return concat(parts);
}

function bodyComplete(headers: Headers, body: Uint8Array): boolean {
  const encoding = headers.get('transfer-encoding')?.toLowerCase() ?? '';
  if (encoding.includes('chunked')) return chunkedComplete(body);
  const declared = Number(headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared >= 0) return body.length >= declared;
  return false;
}

function decodeBody(headers: Headers, body: Uint8Array): string {
  const contentEncoding = headers.get('content-encoding')?.trim().toLowerCase() ?? '';
  if (contentEncoding && contentEncoding !== 'identity') {
    throw new Error('A página usa uma codificação de resposta não suportada.');
  }
  const encoding = headers.get('transfer-encoding')?.toLowerCase() ?? '';
  let bytes: Uint8Array;
  if (encoding.includes('chunked')) {
    bytes = decodeChunked(body);
  } else {
    const declared = Number(headers.get('content-length') ?? '');
    bytes = Number.isFinite(declared) && declared >= 0 ? body.subarray(0, declared) : body;
  }
  if (bytes.length > MAX_HTML_BYTES) throw new Error('A página excede 1 MB.');
  return new TextDecoder().decode(bytes);
}

async function fetchFromAddress(url: URL, address: string, userAgent: string, deadline: number): Promise<Response> {
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  const hostname = address.includes(':') ? `[${address}]` : address;
  const controller = new AbortController();
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('A página demorou demasiado a responder.');
  const connectTimer = setTimeout(() => controller.abort(), remaining);

  let tcp: Deno.TcpConn;
  try {
    tcp = await Deno.connect({ hostname, port, signal: controller.signal });
  } catch {
    throw new ConnectError('Não foi possível ligar ao destino.');
  } finally {
    clearTimeout(connectTimer);
  }

  let conn: Deno.Conn = tcp;
  try {
    if (url.protocol === 'https:') {
      conn = await withTimeout(
        Deno.startTls(tcp, { hostname: url.hostname.replace(/^\[|\]$/g, '') }),
        deadline,
        'A ligação TLS demorou demasiado.',
      );
    }

    const path = `${url.pathname || '/'}${url.search}`;
    const request = [
      `GET ${path} HTTP/1.1`,
      `Host: ${url.host}`,
      `User-Agent: ${userAgent}`,
      'Accept: text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
      'Accept-Encoding: identity',
      'Connection: close',
      '',
      '',
    ].join('\r\n');
    await writeAll(conn, new TextEncoder().encode(request));

    const chunks: Uint8Array[] = [];
    let total = 0;
    let headerEnd = -1;
    let status = 0;
    let headers = new Headers();
    let bodyStart = 0;

    while (true) {
      const buffer = new Uint8Array(16 * 1024);
      const read = await readChunk(conn, buffer, deadline);
      if (read === null) break;
      chunks.push(buffer.subarray(0, read));
      total += read;
      if (total > MAX_HTML_BYTES + MAX_HEADER_BYTES) throw new Error('A página excede 1 MB.');

      const data = concat(chunks);
      if (headerEnd < 0) {
        headerEnd = indexOf(data, HEADER_END);
        if (headerEnd >= 0) {
          const parsed = parseHead(data.subarray(0, headerEnd));
          status = parsed.status;
          headers = parsed.headers;
          bodyStart = headerEnd + HEADER_END.length;
          const declared = Number(headers.get('content-length') ?? '');
          if (Number.isFinite(declared) && declared > MAX_HTML_BYTES) {
            throw new Error('A página excede 1 MB.');
          }
          if (isRedirectStatus(status)) break;
        }
      }
      if (headerEnd >= 0 && bodyComplete(headers, data.subarray(bodyStart))) break;
    }

    if (headerEnd < 0) throw new Error('Resposta HTTP inválida.');
    const data = concat(chunks);
    const body = data.subarray(bodyStart);
    const nullBody = isRedirectStatus(status) || status === 204 || status === 205 || status === 304;
    return new Response(nullBody ? null : decodeBody(headers, body), { status, headers });
  } finally {
    try {
      conn.close();
    } catch {
      // Ligação já fechada.
    }
  }
}

export async function fetchPinned(url: URL, addresses: string[], userAgent: string): Promise<Response> {
  const deadline = Date.now() + FETCH_TIMEOUT_MS;
  let lastError: unknown;
  for (const address of addresses) {
    try {
      return await fetchFromAddress(url, address, userAgent, deadline);
    } catch (error) {
      if (!(error instanceof ConnectError)) throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Não foi possível ligar ao destino.');
}
