import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isProofPurged, proofFileName, proofStatusLabel } from '../../src/lib/proofs.ts';

test('identifica e apresenta comprovativos expirados', () => {
  const path = 'purged:user/123-comprovativo.jpg';
  assert.equal(isProofPurged(path), true);
  assert.equal(proofFileName(path), '123-comprovativo.jpg');
  assert.equal(proofStatusLabel(path), 'Eliminado após 3 dias');
});

test('distingue comprovativo presente de comprovativo ausente', () => {
  assert.equal(proofStatusLabel('user/proof.pdf'), 'Recebido');
  assert.equal(proofStatusLabel(null), 'Não enviado');
  assert.equal(proofFileName('user/proof.pdf'), 'proof.pdf');
});
