export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('44') && digits.length >= 11) {
    const local = digits.slice(2, 13);
    return ['+44', local.slice(0, 4), local.slice(4, 7), local.slice(7, 11)].filter(Boolean).join(' ');
  }
  if (digits.startsWith('0') && digits.length === 11) {
    const local = digits.slice(1);
    return ['+44', local.slice(0, 4), local.slice(4, 7), local.slice(7, 11)].filter(Boolean).join(' ');
  }

  const country = digits.length > 9 ? `+${digits.slice(0, digits.length - 9)}` : '';
  const local = digits.length > 9 ? digits.slice(-9) : digits;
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
