import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COUNTRY_OPTIONS, countryOption, currencyForCountry } from '../../src/lib/countries.ts';

test('Reino Unido é apresentado com bandeira e GBP', () => {
  const uk = countryOption('Reino Unido');
  assert.ok(uk);
  assert.equal(uk.code, 'GB');
  assert.equal(uk.flag, '🇬🇧');
  assert.equal(currencyForCountry('Reino Unido'), 'GBP');
});

test('Angola continua disponível com AOA', () => {
  const angola = countryOption('Angola');
  assert.ok(angola);
  assert.equal(angola.flag, '🇦🇴');
  assert.equal(currencyForCountry('Angola'), 'AOA');
});

test('todos os países da interface têm bandeira e moeda', () => {
  for (const country of COUNTRY_OPTIONS) {
    assert.ok(country.flag.length > 0, `${country.name} sem bandeira`);
    assert.match(country.currency, /^[A-Z]{3}$/);
  }
});
