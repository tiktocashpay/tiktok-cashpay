import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ibanExample, ibanSpec, validateBankIdentifier } from '../../src/lib/iban.ts';
import { formExamples } from '../../src/lib/formCopy.ts';

test('gera exemplos de IBAN válidos por país', () => {
  const gb = ibanExample('Reino Unido');
  assert.equal(gb.replace(/\s/g, '').length, 22);
  assert.match(gb, /^GB\d{2} /);
  assert.equal(validateBankIdentifier(gb, 'Reino Unido').valid, true);

  const ao = ibanExample('Angola');
  assert.equal(ao.replace(/\s/g, '').length, 25);
  assert.match(ao, /^AO\d{2} /);
  assert.equal(validateBankIdentifier(ao, 'Angola').valid, true);
  assert.equal(ibanSpec('Portugal')?.length, 25);
});

test('valida IBAN pelo prefixo, comprimento e dígitos de controlo', () => {
  assert.equal(validateBankIdentifier('GB82 WEST 1234 5698 7654 32', 'Reino Unido').valid, true);
  assert.equal(validateBankIdentifier('GB82 WEST 1234 5698 7654 33', 'Reino Unido').reason, 'checksum');
  assert.equal(validateBankIdentifier('PT50 0002 0123 1234 5678 9015 4', 'Reino Unido').reason, 'prefix');
  assert.equal(validateBankIdentifier('GB82 WEST 1234 5698 7654', 'Reino Unido').reason, 'length');
  assert.equal(validateBankIdentifier('GB82 WEST 1234 5698 7654 32', 'Angola').reason, 'prefix');
});

test('aceita conta local em países sem IBAN', () => {
  const account = validateBankIdentifier('0000 0000 0000', 'Estados Unidos');
  assert.equal(account.valid, true);
  assert.equal(account.kind, 'account');
  assert.equal(validateBankIdentifier('1234', 'Estados Unidos').reason, 'account-length');
  assert.equal(validateBankIdentifier('', 'Estados Unidos').reason, 'empty');
});

test('traduz exemplos e usa o formato do país', () => {
  const en = formExamples('en', 'Reino Unido');
  assert.equal(en.name, 'Full name');
  assert.match(en.bankNumberHint, /United Kingdom/);
  assert.match(en.bankNumber, /^GB\d{2} /);

  const pt = formExamples('pt', 'Angola');
  assert.equal(pt.name, 'Nome e apelido');
  assert.match(pt.bankNumber, /^AO\d{2} /);

  const us = formExamples('en', 'Estados Unidos');
  assert.equal(us.bankNumberLabel, 'Account number');
  assert.match(us.bankNumberHint, /does not use IBAN/);
});
