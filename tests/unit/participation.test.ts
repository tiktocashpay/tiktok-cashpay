import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DECLARATION_UI_STATUS,
  PARTICIPATION_PURCHASE_STATUS,
  defaultDeclarationRange,
  declarationStatusLabel,
  isInvoiceReference,
  participationPercent,
} from '../../src/lib/participation.ts';

test('percentagem de participação usa o valor do plano', () => {
  assert.equal(participationPercent(420, 100), 420);
  assert.equal(participationPercent(331.8, 79), 420);
  assert.equal(participationPercent(0, 100), 0);
  assert.equal(participationPercent(10, 0), 0);
});

test('período por omissão tem exatamente os dias pedidos', () => {
  const range = defaultDeclarationRange(7);
  const start = new Date(`${range.start}T00:00:00`).getTime();
  const end = new Date(`${range.end}T00:00:00`).getTime();
  assert.equal(Math.round((end - start) / 86400000) + 1, 7);
  assert.ok(range.end <= new Date().toISOString().slice(0, 10));
});

test('estados de declaração e compra têm etiquetas legíveis', () => {
  assert.equal(declarationStatusLabel('required'), 'Declaração obrigatória');
  assert.equal(DECLARATION_UI_STATUS.completed.tone, 'success');
  assert.equal(PARTICIPATION_PURCHASE_STATUS.active.tone, 'success');
  assert.equal(PARTICIPATION_PURCHASE_STATUS.pending_payment.tone, 'warning');
});

test('referência de pagamento exige pelo menos quatro caracteres', () => {
  assert.equal(isInvoiceReference('  AB12 '), true);
  assert.equal(isInvoiceReference('123'), false);
  assert.equal(isInvoiceReference('   '), false);
});
