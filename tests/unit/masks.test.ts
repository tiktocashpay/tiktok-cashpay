import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compactAccountNumber, formatAccountNumber, formatMoneyInput, formatPhone } from '../../src/lib/masks.ts';

test('formata telefone local e com indicativo', () => {
  assert.equal(formatPhone('923456789'), '923 456 789');
  assert.equal(formatPhone('+44 7700 900123'), '+44 7700 900 123');
  assert.equal(formatPhone('07700900123'), '+44 7700 900 123');
  assert.equal(formatPhone('+244 923 456 789'), '+244 923 456 789');
  assert.equal(formatPhone(''), '');
});

test('formata e compacta números de conta', () => {
  assert.equal(formatAccountNumber('0040 0000 0000 0000 0000 0'), '0040 0000 0000 0000 0000 0');
  assert.equal(formatAccountNumber('ao06 0040 0000 0000 0000 0000 0'), 'AO06 0040 0000 0000 0000 0000 0');
  assert.equal(compactAccountNumber('0040 0000 0000 0000 0000 0'), '004000000000000000000');
});

test('formata valores monetários inteiros', () => {
  assert.equal(formatMoneyInput('45000'), '45 000');
  assert.equal(formatMoneyInput('1 234 567'), '1 234 567');
  assert.equal(formatMoneyInput(''), '');
  assert.equal(formatMoneyInput('12,5'), '125');
});
