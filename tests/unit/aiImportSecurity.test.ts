import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertPublicHost,
  isPrivateIp,
  isRedirectStatus,
  redirectTarget,
  validateSourceUrl,
} from '../../supabase/functions/ai-ad-import/security.ts';

test('aceita URLs públicos http e https', () => {
  assert.equal(validateSourceUrl('https://example.com/empresa').toString(), 'https://example.com/empresa');
  assert.equal(validateSourceUrl('http://example.com:80/').toString(), 'http://example.com/');
});

test('rejeita esquemas, credenciais e portas não permitidas', () => {
  assert.throws(() => validateSourceUrl('ftp://example.com/'), /http\(s\)/);
  assert.throws(() => validateSourceUrl('https://user:pass@example.com/'), /credenciais/);
  assert.throws(() => validateSourceUrl('https://example.com:8080/'), /Porta/);
  assert.throws(() => validateSourceUrl('nao-e-url'), /URL inválido/);
});

test('rejeita destinos internos e reservados', () => {
  for (const value of [
    'http://localhost/',
    'http://127.0.0.1/',
    'http://10.0.0.1/',
    'http://172.20.0.1/',
    'http://192.168.1.1/',
    'http://169.254.169.254/',
    'http://100.64.0.1/',
    'http://0.0.0.0/',
    'http://[::1]/',
    'http://[fc00::1]/',
    'http://[fe80::1]/',
    'http://[::ffff:7f00:1]/',
    'http://[::ffff:0:7f00:1]/',
    'http://[0:0:0:0:0:ffff:7f00:1]/',
    'http://[64:ff9b::7f00:1]/',
    'http://[2002:7f00:1::]/',
    'http://[2001:db8::1]/',
    'http://[100::1]/',
    'http://[3fff::1]/',
    'http://[ff02::1]/',
    'http://2130706433/',
  ]) {
    assert.throws(() => validateSourceUrl(value), /não é público/, value);
  }
});

test('classifica IPs privados e públicos', () => {
  for (const value of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '::1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:0:7f00:1',
    '0:0:0:0:0:ffff:7f00:1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    '2001:db8::1',
    '100::1',
    '3fff::1',
    'ff02::1',
    '::gggg',
  ]) {
    assert.equal(isPrivateIp(value), true, value);
  }
  for (const value of [
    '8.8.8.8',
    '1.1.1.1',
    '2606:4700:4700::1111',
    '2001:4860:4860::8888',
    '::ffff:8.8.8.8',
  ]) {
    assert.equal(isPrivateIp(value), false, value);
  }
});

test('resolve redirecionamentos relativos e valida o destino', () => {
  const current = new URL('https://example.com/a');
  assert.equal(redirectTarget(current, '/b').toString(), 'https://example.com/b');
  assert.throws(() => redirectTarget(current, 'http://127.0.0.1/'), /não é público/);
  assert.throws(() => redirectTarget(current, null), /sem destino/);
  assert.equal(isRedirectStatus(302), true);
  assert.equal(isRedirectStatus(200), false);
});

test('valida DNS antes de permitir o pedido', async () => {
  assert.deepEqual(
    await assertPublicHost(new URL('https://example.com'), async () => ['93.184.216.34']),
    ['93.184.216.34'],
  );
  await assert.rejects(
    assertPublicHost(new URL('https://example.com'), async () => ['10.0.0.1']),
    /não público/,
  );
  await assert.rejects(
    assertPublicHost(new URL('https://example.com'), async () => []),
    /resolver/,
  );
  await assert.rejects(
    assertPublicHost(new URL('http://127.0.0.1'), async () => {
      throw new Error('não devia resolver');
    }),
    /não é público/,
  );
});
