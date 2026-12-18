import { countryOption } from './countries.ts';

interface IbanSpec {
  length: number;
  bban: string;
}

export interface IbanSpecResolved extends IbanSpec {
  code: string;
}

// Comprimentos oficiais do registo IBAN. O BBAN é apenas um exemplo local;
// os dígitos de controlo são calculados para que o exemplo seja válido.
const SPECS: Record<string, IbanSpec> = {
  AD: { length: 24, bban: '00001234567890ABCD' },
  AO: { length: 25, bban: '000000000000000000000' },
  BF: { length: 28, bban: '000000000000000000000000' },
  BJ: { length: 28, bban: '000000000000000000000000' },
  CF: { length: 27, bban: '00000000000000000000000' },
  CG: { length: 27, bban: '00000000000000000000000' },
  CI: { length: 28, bban: '000000000000000000000000' },
  CM: { length: 27, bban: '00000000000000000000000' },
  CV: { length: 25, bban: '000000000000000000000' },
  DJ: { length: 27, bban: '00000000000000000000000' },
  DZ: { length: 26, bban: '0000000000000000000000' },
  GA: { length: 27, bban: '00000000000000000000000' },
  GW: { length: 25, bban: '000000000000000000000' },
  HN: { length: 28, bban: '000000000000000000000000' },
  IR: { length: 26, bban: '0000000000000000000000' },
  KM: { length: 27, bban: '00000000000000000000000' },
  MG: { length: 27, bban: '00000000000000000000000' },
  ML: { length: 28, bban: '000000000000000000000000' },
  MZ: { length: 25, bban: '000000000000000000000' },
  NE: { length: 28, bban: '000000000000000000000000' },
  NI: { length: 28, bban: '000000000000000000000000' },
  RU: { length: 33, bban: '00000000000000000000000000000' },
  SD: { length: 18, bban: '00000000000000' },
  SN: { length: 28, bban: '000000000000000000000000' },
  SO: { length: 23, bban: '0000000000000000000' },
  SY: { length: 22, bban: '000000000000000000' },
  TD: { length: 27, bban: '00000000000000000000000' },
  TG: { length: 28, bban: '000000000000000000000000' },
  YE: { length: 30, bban: '00000000000000000000000000' },
  AE: { length: 23, bban: '0331234567890123456' },
  AL: { length: 28, bban: '212110090000000235698741' },
  AT: { length: 20, bban: '1904300234573201' },
  AZ: { length: 28, bban: 'NABZ00000000137010001944' },
  BA: { length: 20, bban: '1290079401028494' },
  BE: { length: 16, bban: '539007547034' },
  BG: { length: 22, bban: 'BNBG96611020345678' },
  BH: { length: 22, bban: 'BMAG000001234567890123' },
  BR: { length: 29, bban: '00000000000010932840814P2' },
  BY: { length: 28, bban: 'NBRB3600900000002Z00AB00' },
  CH: { length: 21, bban: '00762011623852957' },
  CR: { length: 22, bban: '01520400100600717591' },
  CY: { length: 28, bban: '002001280000001200527600' },
  CZ: { length: 24, bban: '08000000192000145399' },
  DE: { length: 22, bban: '370400440532013000' },
  DK: { length: 18, bban: '00400440116243' },
  DO: { length: 28, bban: 'BAGR00000000000000000000' },
  EE: { length: 20, bban: '220022102014568989' },
  EG: { length: 29, bban: '0019000500000000263180002' },
  ES: { length: 24, bban: '21000418450200051332' },
  FI: { length: 18, bban: '12345600000785' },
  FO: { length: 18, bban: '00400440116243' },
  FR: { length: 27, bban: '30006000011234567890189' },
  GB: { length: 22, bban: 'WEST12345698765432' },
  GE: { length: 22, bban: 'NB0000000101904917' },
  GI: { length: 23, bban: 'NWBK00000000000000000' },
  GL: { length: 18, bban: '00400440116243' },
  GR: { length: 27, bban: '01101250000000012300695' },
  GT: { length: 28, bban: 'TRIO0102000000000000000000' },
  HR: { length: 21, bban: '10010051863000160' },
  HU: { length: 28, bban: '117730161111101800000000' },
  IE: { length: 22, bban: 'AIBK93115212345678' },
  IL: { length: 23, bban: '0108000000099999999' },
  IQ: { length: 23, bban: 'NBIQ00000000000000000' },
  IS: { length: 26, bban: '0159260076545510730305' },
  IT: { length: 27, bban: 'X0542811101000000123456' },
  JO: { length: 30, bban: 'CBJO001000000000000000013100' },
  KW: { length: 30, bban: 'CBKU0000000000001234560101' },
  KZ: { length: 20, bban: '125KZT5004100100' },
  LB: { length: 28, bban: '099900000001001901229114' },
  LC: { length: 32, bban: 'HEMM00010001001500160000000000' },
  LI: { length: 21, bban: '088100002324013AA' },
  LT: { length: 20, bban: '100001010000000000' },
  LU: { length: 20, bban: '0019400644750000' },
  LV: { length: 21, bban: 'BANK0000435195001' },
  MA: { length: 28, bban: '01100000000000000000000000' },
  MC: { length: 27, bban: '112220000101234567890000000' },
  MD: { length: 24, bban: 'AG000225100013104168' },
  ME: { length: 22, bban: '505000012345678910' },
  MK: { length: 19, bban: '250120000058984' },
  MR: { length: 27, bban: '00020001010000123456789' },
  MT: { length: 31, bban: 'MALT011000012345MTLCAST001S' },
  MU: { length: 30, bban: 'BOMM01011010303002000000' },
  NL: { length: 18, bban: 'ABNA0417164300' },
  NO: { length: 15, bban: '86011117947' },
  PK: { length: 24, bban: 'SCBL0000001123456702' },
  PL: { length: 28, bban: '109010140000071219812874' },
  PS: { length: 29, bban: 'PALS000000000400123456702' },
  PT: { length: 25, bban: '000201231234567890154' },
  QA: { length: 29, bban: 'DOHB00001234567890ABCDEFG' },
  RO: { length: 24, bban: 'AAAA1B31007593840000' },
  RS: { length: 22, bban: '260005601001611379' },
  SA: { length: 24, bban: '80000000608010167519' },
  SC: { length: 31, bban: 'SSCB1101000000000000000000000' },
  SE: { length: 24, bban: '50000000058398257466' },
  SI: { length: 19, bban: '263300012039086' },
  SK: { length: 24, bban: '12000000198742637541' },
  SM: { length: 27, bban: 'U0322509800000000270100' },
  ST: { length: 25, bban: '000100010101234567891' },
  SV: { length: 28, bban: 'CENR0000000000000000000000' },
  TL: { length: 23, bban: '008001234567890123456' },
  TN: { length: 24, bban: '10006035183598478831' },
  TR: { length: 26, bban: '0006100519786457841326' },
  UA: { length: 29, bban: '3223130000026007233566001' },
  VA: { length: 22, bban: '00112300001234567890' },
  VG: { length: 24, bban: 'VPVG0000012345678901' },
  XK: { length: 20, bban: '1212012345678906' },
};

export type BankIdentifierReason =
  | 'empty'
  | 'format'
  | 'prefix'
  | 'length'
  | 'checksum'
  | 'account-length'
  | 'account-format';

export interface BankIdentifierResult {
  valid: boolean;
  kind: 'iban' | 'account';
  reason?: BankIdentifierReason;
  countryCode?: string;
  expectedLength?: number;
  example?: string;
}

function numericIban(value: string) {
  return value.replace(/[A-Z]/g, (char) => String(char.charCodeAt(0) - 55));
}

function mod97(value: string) {
  let remainder = 0;
  for (const char of value) remainder = (remainder * 10 + Number(char)) % 97;
  return remainder;
}

function checkDigits(code: string, bban: string) {
  const value = `${bban}${code}00`;
  return String(98 - mod97(numericIban(value))).padStart(2, '0');
}

function group(value: string) {
  return value.replace(/(.{4})/g, '$1 ').trim();
}

export function countryCodeFor(countryOrCode?: string | null) {
  return countryOption(countryOrCode ?? '')?.code;
}

export function ibanSpec(countryOrCode?: string | null): IbanSpecResolved | undefined {
  const code = countryCodeFor(countryOrCode);
  if (!code) return undefined;
  const spec = SPECS[code];
  return spec ? { code, ...spec } : undefined;
}

function exampleBban(spec: IbanSpecResolved) {
  const length = spec.length - 4;
  return spec.bban.slice(0, length).padEnd(length, '0');
}

export function ibanExample(countryOrCode?: string | null) {
  const spec = ibanSpec(countryOrCode);
  if (!spec) return '';
  const bban = exampleBban(spec);
  const value = `${spec.code}${checkDigits(spec.code, bban)}${bban}`;
  return group(value);
}

export function ibanCountryCode(value: string) {
  const code = normalizeBankNumber(value).slice(0, 2);
  return SPECS[code] ? code : undefined;
}

export function normalizeBankNumber(value: string) {
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function validateBankIdentifier(value: string, countryOrCode?: string | null): BankIdentifierResult {
  const normalized = normalizeBankNumber(value);
  const spec = ibanSpec(countryOrCode);
  const countryCode = spec?.code;

  if (!normalized) return { valid: false, kind: spec ? 'iban' : 'account', reason: 'empty', countryCode };

  const looksLikeIban = /^[A-Z]{2}/.test(normalized);
  if (spec && looksLikeIban) {
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(normalized)) {
      return { valid: false, kind: 'iban', reason: 'format', countryCode, expectedLength: spec.length };
    }
    if (!normalized.startsWith(spec.code)) {
      return { valid: false, kind: 'iban', reason: 'prefix', countryCode, expectedLength: spec.length };
    }
    if (normalized.length !== spec.length) {
      return { valid: false, kind: 'iban', reason: 'length', countryCode, expectedLength: spec.length };
    }
    if (mod97(numericIban(`${normalized.slice(4)}${normalized.slice(0, 4)}`)) !== 1) {
      return { valid: false, kind: 'iban', reason: 'checksum', countryCode, expectedLength: spec.length };
    }
    return { valid: true, kind: 'iban', countryCode, expectedLength: spec.length };
  }

  if (normalized.length < 8 || normalized.length > 34) {
    return { valid: false, kind: 'account', reason: 'account-length', countryCode };
  }
  if (!/^[A-Z0-9]+$/.test(normalized)) {
    return { valid: false, kind: 'account', reason: 'account-format', countryCode };
  }
  return { valid: true, kind: 'account', countryCode };
}
