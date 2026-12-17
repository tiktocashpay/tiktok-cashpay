const ISO_CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT
MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG
UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/);

const COUNTRY_CURRENCY: Record<string, string> = {
  AO: 'AOA', MZ: 'MZN', PT: 'EUR', BR: 'BRL', CV: 'CVE',
  US: 'USD', GB: 'GBP', CN: 'CNY', JP: 'JPY', DE: 'EUR', FR: 'EUR', ES: 'EUR',
  IT: 'EUR', NL: 'EUR', BE: 'EUR', IE: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR',
  LU: 'EUR', CY: 'EUR', MT: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR', SK: 'EUR',
  SI: 'EUR', HR: 'EUR', CA: 'CAD', AU: 'AUD', CH: 'CHF', ZA: 'ZAR', NG: 'NGN',
  KE: 'KES', GH: 'GHS', IN: 'INR', AE: 'AED', SA: 'SAR', TR: 'TRY', MX: 'MXN',
  AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', EG: 'EGP', MA: 'MAD', RU: 'RUB',
  KR: 'KRW', SG: 'SGD', HK: 'HKD', NZ: 'NZD', SE: 'SEK', NO: 'NOK', DK: 'DKK',
  PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', IL: 'ILS', PK: 'PKR',
  BD: 'BDT', LK: 'LKR', TH: 'THB', VN: 'VND', ID: 'IDR', MY: 'MYR', PH: 'PHP',
  TW: 'TWD', KZ: 'KZT', UA: 'UAH',
};

const regionNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames(['pt'], { type: 'region' })
    : null;

function flagFor(code: string) {
  return code
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
  currency: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = ISO_CODES
  .map((code) => ({
    code,
    name: regionNames?.of(code) ?? code,
    flag: flagFor(code),
    currency: COUNTRY_CURRENCY[code] ?? 'USD',
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
export const COUNTRIES = COUNTRY_OPTIONS.map((row) => row.name);

const BY_NAME = new Map(COUNTRY_OPTIONS.map((row) => [row.name.toLocaleLowerCase('pt'), row]));
const BY_CODE = new Map(COUNTRY_OPTIONS.map((row) => [row.code, row]));

export function countryOption(countryOrCode: string): CountryOption | undefined {
  return BY_CODE.get(countryOrCode.toUpperCase()) ?? BY_NAME.get(countryOrCode.toLocaleLowerCase('pt'));
}

const displayNames = new Map<string, Intl.DisplayNames>();

export function countryName(countryOrCode: string, lang = 'pt'): string {
  const option = countryOption(countryOrCode);
  if (!option) return countryOrCode;
  try {
    let names = displayNames.get(lang);
    if (!names) {
      names = new Intl.DisplayNames([lang], { type: 'region' });
      displayNames.set(lang, names);
    }
    return names.of(option.code) ?? option.name;
  } catch {
    return option.name;
  }
}

export function currencyForCountry(countryOrCode: string) {
  return countryOption(countryOrCode)?.currency ?? 'GBP';
}
