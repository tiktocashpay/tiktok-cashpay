import type { Language } from './i18n';
import { countryName, countryOption } from './countries.ts';
import { ibanExample, ibanSpec, type BankIdentifierReason } from './iban.ts';

export interface FormCopy {
  name: string;
  email: string;
  password: string;
  holder: string;
  bank: string;
  bankFallback: string;
  phone: string;
  referral: string;
  ibanOrAccountLabel: string;
  accountLabel: string;
  ibanHint: string;
  accountHint: string;
  ibanRequired: string;
  ibanFormat: string;
  ibanPrefix: string;
  ibanLength: string;
  ibanChecksum: string;
  accountRequired: string;
  accountInvalid: string;
  storeName: string;
  storeDescription: string;
  coupon: string;
  communityName: string;
  communityUrl: string;
  campaignTitle: string;
  campaignDescription: string;
  videoUrl: string;
  amount: string;
  reference: string;
  notes: string;
  buyer: string;
  contact: string;
  withdrawMethod: string;
  withdrawDetails: string;
  label: string;
}

const pt: FormCopy = {
  name: 'Nome e apelido',
  email: 'nome@exemplo.com',
  password: 'A sua palavra-passe',
  holder: 'Nome do titular',
  bank: 'Nome do banco',
  bankFallback: 'Barclays, HSBC, Lloyds…',
  phone: '+44 7700 900 123',
  referral: 'Ex.: ABC12345',
  ibanOrAccountLabel: 'IBAN ou número de conta',
  accountLabel: 'Número de conta',
  ibanHint: 'Exemplo: {example}. O IBAN de {country} tem {length} caracteres; também pode indicar a conta local.',
  accountHint: 'Este país não usa IBAN. Indique o número de conta local (8 a 34 caracteres).',
  ibanRequired: 'Indique o IBAN ou o número de conta.',
  ibanFormat: 'Formato inválido. Use o IBAN do país selecionado.',
  ibanPrefix: 'O IBAN deve começar por {code} para {country}.',
  ibanLength: 'O IBAN de {country} tem {length} caracteres.',
  ibanChecksum: 'O IBAN não é válido. Confirme os dígitos e o país.',
  accountRequired: 'Indique o número de conta.',
  accountInvalid: 'Indique um número de conta válido (8 a 34 caracteres).',
  storeName: 'Nome público da loja',
  storeDescription: 'Descreva a loja e o que vende.',
  coupon: 'Ex.: LANÇAMENTO',
  communityName: 'Ex.: Compradores de Londres',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: 'Campanha de lançamento…',
  campaignDescription: 'O que inclui a campanha, condições e público-alvo.',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '£45,000',
  reference: 'Ex.: TRX-2026-001',
  notes: 'Condições, comprovativo recebido, observações.',
  buyer: 'Nome da empresa ou pessoa',
  contact: 'Telefone ou email',
  withdrawMethod: 'Transferência bancária',
  withdrawDetails: 'IBAN / conta / número',
  label: 'Ex.: Conta principal 2026',
};

const en: FormCopy = {
  name: 'Full name',
  email: 'name@example.com',
  password: 'Your password',
  holder: 'Account holder name',
  bank: 'Bank name',
  bankFallback: 'Barclays, HSBC, Lloyds…',
  phone: '+44 7700 900 123',
  referral: 'E.g. ABC12345',
  ibanOrAccountLabel: 'IBAN or account number',
  accountLabel: 'Account number',
  ibanHint: 'Example: {example}. A {country} IBAN has {length} characters; you can also enter the local account.',
  accountHint: 'This country does not use IBAN. Enter the local account number (8–34 characters).',
  ibanRequired: 'Enter the IBAN or account number.',
  ibanFormat: 'Invalid format. Use the IBAN for the selected country.',
  ibanPrefix: 'The IBAN must start with {code} for {country}.',
  ibanLength: 'A {country} IBAN has {length} characters.',
  ibanChecksum: 'The IBAN is not valid. Check the digits and country.',
  accountRequired: 'Enter the account number.',
  accountInvalid: 'Enter a valid account number (8–34 characters).',
  storeName: 'Public store name',
  storeDescription: 'Describe your store and what you sell.',
  coupon: 'E.g. LAUNCH',
  communityName: 'E.g. London buyers',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: 'Launch campaign…',
  campaignDescription: 'What the campaign includes, terms and audience.',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '£45,000',
  reference: 'E.g. TRX-2026-001',
  notes: 'Terms, proof received, notes.',
  buyer: 'Company or person name',
  contact: 'Phone or email',
  withdrawMethod: 'Bank transfer',
  withdrawDetails: 'IBAN / account / number',
  label: 'E.g. Main account 2026',
};

const fr: Partial<FormCopy> = {
  name: 'Nom complet',
  email: 'nom@exemple.com',
  password: 'Votre mot de passe',
  holder: 'Nom du titulaire',
  bank: 'Nom de la banque',
  bankFallback: 'Barclays, HSBC, Lloyds…',
  phone: '+44 7700 900 123',
  referral: 'Ex. : ABC12345',
  ibanOrAccountLabel: 'IBAN ou numéro de compte',
  accountLabel: 'Numéro de compte',
  ibanHint: 'Exemple : {example}. L’IBAN de {country} comporte {length} caractères ; vous pouvez aussi indiquer le compte local.',
  accountHint: 'Ce pays n’utilise pas l’IBAN. Indiquez le numéro de compte local (8 à 34 caractères).',
  ibanRequired: 'Indiquez l’IBAN ou le numéro de compte.',
  ibanFormat: 'Format invalide. Utilisez l’IBAN du pays sélectionné.',
  ibanPrefix: 'L’IBAN doit commencer par {code} pour {country}.',
  ibanLength: 'L’IBAN de {country} comporte {length} caractères.',
  ibanChecksum: 'L’IBAN n’est pas valide. Vérifiez les chiffres et le pays.',
  accountRequired: 'Indiquez le numéro de compte.',
  accountInvalid: 'Indiquez un numéro de compte valide (8 à 34 caractères).',
  storeName: 'Nom public de la boutique',
  storeDescription: 'Décrivez votre boutique et ce que vous vendez.',
  coupon: 'Ex. : LANCEMENT',
  communityName: 'Ex. : Acheteurs de Londres',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: 'Campagne de lancement…',
  campaignDescription: 'Contenu de la campagne, conditions et audience.',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '45 000 £',
  reference: 'Ex. : TRX-2026-001',
  notes: 'Conditions, preuve reçue, remarques.',
  buyer: 'Nom de l’entreprise ou de la personne',
  contact: 'Téléphone ou email',
  withdrawMethod: 'Virement bancaire',
  withdrawDetails: 'IBAN / compte / numéro',
  label: 'Ex. : Compte principal 2026',
};

const es: Partial<FormCopy> = {
  name: 'Nombre y apellidos',
  email: 'nombre@ejemplo.com',
  password: 'Tu contraseña',
  holder: 'Nombre del titular',
  bank: 'Nombre del banco',
  bankFallback: 'Barclays, HSBC, Lloyds…',
  phone: '+44 7700 900 123',
  referral: 'Ej.: ABC12345',
  ibanOrAccountLabel: 'IBAN o número de cuenta',
  accountLabel: 'Número de cuenta',
  ibanHint: 'Ejemplo: {example}. El IBAN de {country} tiene {length} caracteres; también puedes indicar la cuenta local.',
  accountHint: 'Este país no usa IBAN. Indica el número de cuenta local (8 a 34 caracteres).',
  ibanRequired: 'Indica el IBAN o el número de cuenta.',
  ibanFormat: 'Formato no válido. Usa el IBAN del país seleccionado.',
  ibanPrefix: 'El IBAN debe empezar por {code} para {country}.',
  ibanLength: 'El IBAN de {country} tiene {length} caracteres.',
  ibanChecksum: 'El IBAN no es válido. Comprueba los dígitos y el país.',
  accountRequired: 'Indica el número de cuenta.',
  accountInvalid: 'Indica un número de cuenta válido (8 a 34 caracteres).',
  storeName: 'Nombre público de la tienda',
  storeDescription: 'Describe tu tienda y lo que vendes.',
  coupon: 'Ej.: LANZAMIENTO',
  communityName: 'Ej.: Compradores de Londres',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: 'Campaña de lanzamiento…',
  campaignDescription: 'Qué incluye la campaña, condiciones y público.',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '45.000 £',
  reference: 'Ej.: TRX-2026-001',
  notes: 'Condiciones, comprobante recibido, observaciones.',
  buyer: 'Nombre de la empresa o persona',
  contact: 'Teléfono o email',
  withdrawMethod: 'Transferencia bancaria',
  withdrawDetails: 'IBAN / cuenta / número',
  label: 'Ej.: Cuenta principal 2026',
};

const zh: Partial<FormCopy> = {
  name: '姓名',
  email: 'name@example.com',
  password: '您的密码',
  holder: '账户持有人姓名',
  bank: '银行名称',
  bankFallback: 'Barclays、HSBC、Lloyds…',
  phone: '+44 7700 900 123',
  referral: '例如 ABC12345',
  ibanOrAccountLabel: 'IBAN 或账号',
  accountLabel: '账号',
  ibanHint: '示例：{example}。{country} 的 IBAN 有 {length} 个字符；也可以填写本地账号。',
  accountHint: '该国不使用 IBAN。请输入本地账号（8 至 34 个字符）。',
  ibanRequired: '请输入 IBAN 或账号。',
  ibanFormat: '格式无效。请使用所选国家的 IBAN。',
  ibanPrefix: '{country} 的 IBAN 必须以 {code} 开头。',
  ibanLength: '{country} 的 IBAN 有 {length} 个字符。',
  ibanChecksum: 'IBAN 无效。请检查数字和国家。',
  accountRequired: '请输入账号。',
  accountInvalid: '请输入有效的账号（8 至 34 个字符）。',
  storeName: '店铺公开名称',
  storeDescription: '介绍您的店铺和销售内容。',
  coupon: '例如 LAUNCH',
  communityName: '例如 伦敦买家',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: '发布活动…',
  campaignDescription: '活动内容、条件和目标受众。',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '£45,000',
  reference: '例如 TRX-2026-001',
  notes: '条件、已收到的凭证、备注。',
  buyer: '公司或个人名称',
  contact: '电话或邮箱',
  withdrawMethod: '银行转账',
  withdrawDetails: 'IBAN / 账号 / 号码',
  label: '例如 主账户 2026',
};

const de: Partial<FormCopy> = {
  name: 'Vollständiger Name',
  email: 'name@beispiel.de',
  password: 'Ihr Passwort',
  holder: 'Name des Kontoinhabers',
  bank: 'Name der Bank',
  bankFallback: 'Barclays, HSBC, Lloyds…',
  phone: '+44 7700 900 123',
  referral: 'z. B. ABC12345',
  ibanOrAccountLabel: 'IBAN oder Kontonummer',
  accountLabel: 'Kontonummer',
  ibanHint: 'Beispiel: {example}. Die IBAN für {country} hat {length} Zeichen; Sie können auch das lokale Konto angeben.',
  accountHint: 'Dieses Land verwendet keine IBAN. Geben Sie die lokale Kontonummer ein (8 bis 34 Zeichen).',
  ibanRequired: 'Geben Sie die IBAN oder Kontonummer ein.',
  ibanFormat: 'Ungültiges Format. Verwenden Sie die IBAN des ausgewählten Landes.',
  ibanPrefix: 'Die IBAN muss für {country} mit {code} beginnen.',
  ibanLength: 'Die IBAN für {country} hat {length} Zeichen.',
  ibanChecksum: 'Die IBAN ist ungültig. Prüfen Sie Ziffern und Land.',
  accountRequired: 'Geben Sie die Kontonummer ein.',
  accountInvalid: 'Geben Sie eine gültige Kontonummer ein (8 bis 34 Zeichen).',
  storeName: 'Öffentlicher Shop-Name',
  storeDescription: 'Beschreiben Sie Ihren Shop und Ihr Angebot.',
  coupon: 'z. B. LAUNCH',
  communityName: 'z. B. Käufer in London',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: 'Startkampagne…',
  campaignDescription: 'Inhalt, Bedingungen und Zielgruppe der Kampagne.',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '45.000 £',
  reference: 'z. B. TRX-2026-001',
  notes: 'Bedingungen, erhaltene Nachweise, Hinweise.',
  buyer: 'Name des Unternehmens oder der Person',
  contact: 'Telefon oder E-Mail',
  withdrawMethod: 'Banküberweisung',
  withdrawDetails: 'IBAN / Konto / Nummer',
  label: 'z. B. Hauptkonto 2026',
};

const ja: Partial<FormCopy> = {
  name: '氏名',
  email: 'name@example.com',
  password: 'パスワード',
  holder: '口座名義',
  bank: '銀行名',
  bankFallback: 'Barclays、HSBC、Lloyds…',
  phone: '+44 7700 900 123',
  referral: '例：ABC12345',
  ibanOrAccountLabel: 'IBAN または口座番号',
  accountLabel: '口座番号',
  ibanHint: '例：{example}。{country} の IBAN は {length} 文字です。現地の口座番号も入力できます。',
  accountHint: 'この国では IBAN を使用しません。現地の口座番号（8〜34文字）を入力してください。',
  ibanRequired: 'IBAN または口座番号を入力してください。',
  ibanFormat: '形式が正しくありません。選択した国の IBAN を使用してください。',
  ibanPrefix: '{country} の IBAN は {code} で始まる必要があります。',
  ibanLength: '{country} の IBAN は {length} 文字です。',
  ibanChecksum: 'IBAN が正しくありません。数字と国を確認してください。',
  accountRequired: '口座番号を入力してください。',
  accountInvalid: '有効な口座番号（8〜34文字）を入力してください。',
  storeName: '公開ストア名',
  storeDescription: 'ストアと販売内容を説明してください。',
  coupon: '例：LAUNCH',
  communityName: '例：ロンドンの購入者',
  communityUrl: 'https://chat.whatsapp.com/…',
  campaignTitle: 'ローンチキャンペーン…',
  campaignDescription: 'キャンペーンの内容、条件、対象者。',
  videoUrl: 'https://www.youtube.com/watch?v=…',
  amount: '£45,000',
  reference: '例：TRX-2026-001',
  notes: '条件、受領した証明、メモ。',
  buyer: '会社名または氏名',
  contact: '電話またはメール',
  withdrawMethod: '銀行振込',
  withdrawDetails: 'IBAN / 口座 / 番号',
  label: '例：メイン口座 2026',
};

const COPY: Record<Language, FormCopy> = {
  pt,
  en,
  fr: { ...en, ...fr },
  es: { ...en, ...es },
  zh: { ...en, ...zh },
  de: { ...en, ...de },
  ja: { ...en, ...ja },
};

const BANK_EXAMPLES: Record<string, string> = {
  GB: 'Barclays, HSBC, Lloyds…',
  AO: 'BAI, BFA, BIC…',
  PT: 'Caixa Geral de Depósitos, Millennium BCP…',
  BR: 'Banco do Brasil, Itaú, Bradesco…',
  US: 'Chase, Bank of America, Wells Fargo…',
  FR: 'BNP Paribas, Société Générale…',
  DE: 'Deutsche Bank, Commerzbank…',
  ES: 'CaixaBank, BBVA, Santander…',
  MZ: 'BCI, Millennium bim, Standard Bank…',
  CV: 'BCA, Banco Interatlântico…',
  ST: 'BISTP, BGFI Bank…',
  TL: 'BNCTL, BNU, Mandiri…',
  GQ: 'BANGE, CCEI Bank…',
  GW: 'BAO, Orabank…',
  NG: 'GTBank, Access Bank, Zenith…',
  JP: 'MUFG, SMBC, Mizuho…',
  CN: 'ICBC, CCB, Bank of China…',
  CA: 'RBC, TD, Scotiabank…',
  AU: 'Commonwealth, Westpac, ANZ…',
  CH: 'UBS, Credit Suisse…',
  ZA: 'FNB, Standard Bank, Absa…',
  IN: 'HDFC, ICICI, SBI…',
  AE: 'Emirates NBD, ADCB…',
  SA: 'Al Rajhi, SNB…',
  TR: 'Ziraat, İş Bankası…',
};

const PHONE_EXAMPLES: Record<string, string> = {
  GB: '+44 7700 900 123',
  AO: '+244 923 000 000',
  PT: '+351 912 345 678',
  BR: '+55 11 91234 5678',
  US: '+1 202 555 0142',
  FR: '+33 6 12 34 56 78',
  DE: '+49 151 23456789',
  ES: '+34 612 345 678',
  MZ: '+258 84 123 4567',
  CV: '+238 991 23 45',
  NG: '+234 803 123 4567',
  JP: '+81 90 1234 5678',
  CN: '+86 138 0013 8000',
  CA: '+1 416 555 0142',
  AU: '+61 412 345 678',
  CH: '+41 79 123 45 67',
  ZA: '+27 82 123 4567',
  IN: '+91 98765 43210',
  AE: '+971 50 123 4567',
  SA: '+966 50 123 4567',
  TR: '+90 532 123 45 67',
};

const LOCAL_ACCOUNT_EXAMPLES: Record<string, string> = {
  US: '0000 0000 0000',
  CA: '00000 0000 0000',
  BR: '0000 0000 0000 0000',
  JP: '00000000',
  CN: '0000 0000 0000 0000',
  NG: '0000000000',
};

export function formCopy(lang: Language): FormCopy {
  return COPY[lang] ?? COPY.pt;
}

export function formExamples(lang: Language, country?: string | null) {
  const copy = formCopy(lang);
  const resolvedCountry = country?.trim() || 'Reino Unido';
  const code = countryOption(resolvedCountry)?.code ?? 'GB';
  const spec = ibanSpec(resolvedCountry);
  const countryLabel = countryName(resolvedCountry, lang);
  const accountExample = spec ? ibanExample(country) : LOCAL_ACCOUNT_EXAMPLES[code ?? ''] ?? '0000 0000 0000';
  return {
    ...copy,
    countryName: countryLabel,
    bankNumber: accountExample,
    bankNumberLabel: spec ? copy.ibanOrAccountLabel : copy.accountLabel,
    bankNumberHint: spec
      ? copy.ibanHint.replace('{example}', accountExample).replace('{country}', countryLabel).replace('{length}', String(spec.length))
      : copy.accountHint,
    bank: BANK_EXAMPLES[code] ?? copy.bankFallback,
    phone: PHONE_EXAMPLES[code] ?? copy.phone,
  };
}

export function bankErrorMessage(lang: Language, reason: BankIdentifierReason | undefined, country?: string | null) {
  const copy = formCopy(lang);
  const spec = ibanSpec(country);
  const countryLabel = country ? countryName(country, lang) : '';
  switch (reason) {
    case 'empty':
      return spec ? copy.ibanRequired : copy.accountRequired;
    case 'prefix':
      return copy.ibanPrefix.replace('{code}', spec?.code ?? '').replace('{country}', countryLabel);
    case 'length':
      return copy.ibanLength.replace('{country}', countryLabel).replace('{length}', String(spec?.length ?? ''));
    case 'checksum':
      return copy.ibanChecksum;
    case 'format':
      return spec ? copy.ibanFormat : copy.accountInvalid;
    default:
      return spec ? copy.ibanFormat : copy.accountInvalid;
  }
}
