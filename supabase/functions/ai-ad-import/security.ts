export const MAX_HTML_BYTES = 1_000_000;
export const MAX_REDIRECTS = 5;

export type DnsResolver = (host: string, type: 'A' | 'AAAA') => Promise<string[]>;

const BLOCKED_HOSTS = new Set(['localhost', '0.0.0.0', '::', '::1']);
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home', '.lan', '.test', '.invalid', '.example'];

function normalizeHost(host: string): string {
  return host
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/%.*$/, '')
    .replace(/\.$/, '');
}

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function parseIpv6(value: string): number[] | null {
  let ip = normalizeHost(value);
  if (!ip.includes(':')) return null;

  const embedded: number[] = [];
  const lastColon = ip.lastIndexOf(':');
  const tail = ip.slice(lastColon + 1);
  if (tail.includes('.')) {
    if (!isIpv4(tail)) return null;
    const parts = tail.split('.').map(Number);
    embedded.push((parts[0] << 8) | parts[1], (parts[2] << 8) | parts[3]);
    ip = `${ip.slice(0, lastColon + 1)}0:0`;
  }

  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tailGroups = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tailGroups.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;

  const groups = [...head, ...Array<string>(missing).fill('0'), ...tailGroups];
  if (groups.length !== 8) return null;
  const numbers = groups.map((group) => (
    /^[0-9a-f]{1,4}$/.test(group) ? Number.parseInt(group, 16) : Number.NaN
  ));
  if (numbers.some((number) => Number.isNaN(number))) return null;
  if (embedded.length === 2) {
    numbers[6] = embedded[0];
    numbers[7] = embedded[1];
  }
  return numbers;
}

function isIpLiteral(value: string): boolean {
  return isIpv4(value) || parseIpv6(value) !== null;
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

function ipv4FromGroups(groups: number[], offset: number): string {
  return `${groups[offset] >> 8}.${groups[offset] & 255}.${groups[offset + 1] >> 8}.${groups[offset + 1] & 255}`;
}

function isPrivateIpv6(groups: number[]): boolean {
  const zero = (count: number) => groups.slice(0, count).every((group) => group === 0);

  if (zero(8)) return true;
  if (zero(7) && groups[7] === 1) return true;
  if (zero(6)) return true;

  if (zero(5) && groups[5] === 0xffff) return isPrivateIpv4(ipv4FromGroups(groups, 6));
  if (zero(4) && groups[4] === 0xffff && groups[5] === 0) {
    return isPrivateIpv4(ipv4FromGroups(groups, 6));
  }

  if (groups[0] === 0x0064 && groups[1] === 0xff9b) return true;
  if (groups[0] === 0x2002) return true;
  if (groups[0] === 0x2001 && groups[1] === 0x0000) return true;
  if (
    groups[0] === 0x2001 &&
    (groups[1] === 0x0db8 || groups[1] === 0x0010 || groups[1] === 0x0020 || groups[1] === 0x0002)
  ) return true;
  if (groups[0] === 0x3fff && (groups[1] & 0xf000) === 0) return true;
  if (groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0) return true;

  if ((groups[0] & 0xfe00) === 0xfc00) return true;
  if ((groups[0] & 0xffc0) === 0xfe80) return true;
  if ((groups[0] & 0xff00) === 0xff00) return true;

  return false;
}

export function isPrivateIp(value: string): boolean {
  const ip = normalizeHost(value);
  if (isIpv4(ip)) return isPrivateIpv4(ip);
  if (!ip.includes(':')) return false;

  const groups = parseIpv6(ip);
  if (!groups) return true;
  return isPrivateIpv6(groups);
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

export async function assertPublicHost(url: URL, resolve: DnsResolver): Promise<string[]> {
  const host = normalizeHost(url.hostname);
  if (isIpLiteral(host)) {
    if (isPrivateIp(host)) throw new Error('Este endereço não é público.');
    return [host];
  }
  if (isBlockedHost(host)) throw new Error('Este endereço não é público.');

  let addresses: string[];
  try {
    const [ipv4, ipv6] = await Promise.all([resolve(host, 'A'), resolve(host, 'AAAA')]);
    addresses = [...new Set([...ipv4, ...ipv6])];
  } catch {
    throw new Error('Não foi possível validar o domínio.');
  }
  if (addresses.length === 0) throw new Error('Não foi possível resolver o domínio.');
  if (addresses.some((address) => isPrivateIp(address))) {
    throw new Error('O domínio resolve para um endereço não público.');
  }
  return addresses;
}
