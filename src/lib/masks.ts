export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const local = digits.startsWith('244') ? digits.slice(3, 12) : digits.slice(0, 9);
  const country = digits.startsWith('244') ? '+244' : '';
  const groups = [local.slice(0, 3), local.slice(3, 6), local.slice(6, 9)].filter(Boolean);
  return [country, ...groups].filter(Boolean).join(' ');
}

export function formatAccountNumber(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 34);
  return cleaned.replace(/(.{4})/g, '$1 ').trim();
}

export function compactAccountNumber(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function formatMoneyInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
