export const MAX_HTML_BYTES = 1_000_000;
export const MAX_REDIRECTS = 5;

export type DnsResolver = (host: string, type: 'A' | 'AAAA') => Promise<string[]>;

const BLOCKED_HOSTS = new Set(['localhost', '0.0.0.0', '::', '::1']);
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home', '.lan', '.test', '.invalid', '.example'];

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function isIpLiteral(value: string): boolean {
  return isIpv4(value) || value.includes(':');
}

function isPrivateIpv4(value: string): boolean {
  const [a, b, c] = value.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function mappedIpv4(value: string): string | null {
  const match = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  return match ? match[1] : null;
}

export function isPrivateIp(value: string): boolean {
  const ip = normalizeHost(value);
  if (isIpv4(ip)) return isPrivateIpv4(ip);
  if (!ip.includes(':')) return false;

  const mapped = mappedIpv4(ip);
  if (mapped) return isPrivateIpv4(mapped);

  const first = ip.split(':')[0];
  return (
    ip === '::' ||
    ip === '::1' ||
    /^f[cd][0-9a-f]{2}$/i.test(first) ||
    /^fe[89ab][0-9a-f]$/i.test(first) ||
    /^ff[0-9a-f]{2}$/i.test(first) ||
    ip.startsWith('2001:db8') ||
    ip.startsWith('2001:10') ||
    ip.startsWith('64:ff9b')
  );
}

function isBlockedHost(host: string): boolean {
  if (BLOCKED_HOSTS.has(host)) return true;
  if (BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (/^\d+$/.test(host)) return true;
  if (/^[0-9.]+$/.test(host)) return true;
  return /^0x[0-9a-f]+$/i.test(host);
}

export function validateSourceUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error('URL inválido.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Use um URL http(s).');
  }
  if (url.username || url.password) {
    throw new Error('O URL não pode conter credenciais.');
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new Error('Porta não permitida.');
  }
  const host = normalizeHost(url.hostname);
  if (!host) throw new Error('URL inválido.');
  if (isBlockedHost(host)) throw new Error('Este endereço não é público.');
  if (isIpLiteral(host) && isPrivateIp(host)) throw new Error('Este endereço não é público.');
  return url;
}

export function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

export function redirectTarget(current: URL, location: string | null): URL {
  if (!location) throw new Error('Redirecionamento sem destino.');
  let next: URL;
  try {
    next = new URL(location, current);
  } catch {
    throw new Error('Redirecionamento inválido.');
  }
  return validateSourceUrl(next.toString());
}

export async function assertPublicHost(url: URL, resolve: DnsResolver): Promise<void> {
  const host = normalizeHost(url.hostname);
  if (isIpLiteral(host)) {
    if (isPrivateIp(host)) throw new Error('Este endereço não é público.');
    return;
  }
  if (isBlockedHost(host)) throw new Error('Este endereço não é público.');

  let addresses: string[];
  try {
    const [ipv4, ipv6] = await Promise.all([resolve(host, 'A'), resolve(host, 'AAAA')]);
    addresses = [...ipv4, ...ipv6];
  } catch {
    throw new Error('Não foi possível validar o domínio.');
  }
  if (addresses.length === 0) throw new Error('Não foi possível resolver o domínio.');
  if (addresses.some((address) => isPrivateIp(address))) {
    throw new Error('O domínio resolve para um endereço não público.');
  }
}
