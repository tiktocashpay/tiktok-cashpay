import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  communityUrlError,
  extractFirstUrl,
  isEmbeddable,
  isTikTokShortUrl,
  normalizeVideoUrl,
  parseVideoUrl,
  validateAdInput,
  validateBankAccountInput,
  validateCommunityInput,
  validateJoinProof,
  validateProfileInput,
  validateProofFile,
  validateSaleInput,
  validateStoreInput,
} from '../../src/lib/validation.ts';

test('reconhece links do YouTube', () => {
  const watch = parseVideoUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert.equal(watch?.provider, 'youtube');
  assert.equal(watch?.id, 'aqz-KE-bpKQ');
  assert.equal(watch?.embedUrl, 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ');

  assert.equal(parseVideoUrl('https://youtu.be/aqz-KE-bpKQ')?.id, 'aqz-KE-bpKQ');
  assert.equal(parseVideoUrl('https://www.youtube.com/shorts/aqz-KE-bpKQ')?.id, 'aqz-KE-bpKQ');
  assert.equal(parseVideoUrl('https://m.youtube.com/watch?v=aqz-KE-bpKQ')?.provider, 'youtube');
  assert.equal(parseVideoUrl('https://music.youtube.com/watch?v=aqz-KE-bpKQ')?.provider, 'youtube');
  assert.equal(parseVideoUrl('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ')?.provider, 'youtube');
  assert.equal(parseVideoUrl('https://www.youtube.com/watch/?v=aqz-KE-bpKQ')?.id, 'aqz-KE-bpKQ');
  assert.equal(parseVideoUrl('https://www.youtube.com/v/aqz-KE-bpKQ')?.id, 'aqz-KE-bpKQ');
});

test('normaliza links de vídeo antes de guardar', () => {
  assert.equal(
    normalizeVideoUrl('Veja: https://youtu.be/aqz-KE-bpKQ.'),
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  );
  assert.equal(
    normalizeVideoUrl('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ'),
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  );
  assert.equal(
    normalizeVideoUrl('https://cdn.exemplo.ao/video/campanha.mp4?token=abc'),
    'https://cdn.exemplo.ao/video/campanha.mp4?token=abc',
  );
  assert.equal(normalizeVideoUrl('https://exemplo.com/pagina'), null);
});

test('reconhece ficheiros diretos e rejeita Vimeo', () => {
  assert.equal(parseVideoUrl('https://vimeo.com/76979871'), null);
  assert.equal(parseVideoUrl('https://player.vimeo.com/video/76979871'), null);

  const file = parseVideoUrl('https://cdn.exemplo.ao/video/campanha.mp4');
  assert.equal(file?.provider, 'file');
});

test('reconhece links canónicos do TikTok', () => {
  const canonical = parseVideoUrl('https://www.tiktok.com/@marca/video/7312345678901234567?is_from_webapp=1');
  assert.equal(canonical?.provider, 'tiktok');
  assert.equal(canonical?.id, '7312345678901234567');
  assert.equal(canonical?.embedUrl, 'https://www.tiktok.com/player/v1/7312345678901234567');
  assert.equal(parseVideoUrl('https://m.tiktok.com/v/7312345678901234567.html')?.provider, 'tiktok');
  assert.equal(parseVideoUrl('https://vm.tiktok.com/ZMabc123/'), null);
  assert.equal(parseVideoUrl('https://tiktok.com.evil.com/@marca/video/7312345678901234567'), null);
});

test('extrai o primeiro URL de texto partilhado', () => {
  const shared =
    'https://vm.tiktok.com/ZSGVCkfbd/ Esta publicação é compartilhada via TikTok Lite. Baixe o TikTok Lite: https://www.tiktok.com/tiktoklite';
  assert.equal(extractFirstUrl(shared), 'https://vm.tiktok.com/ZSGVCkfbd/');
  assert.equal(isTikTokShortUrl(shared), true);
  assert.equal(
    parseVideoUrl('Veja: https://www.tiktok.com/@marca/video/7312345678901234567.')?.id,
    '7312345678901234567',
  );
});

test('rejeita links não suportados ou perigosos', () => {
  assert.equal(parseVideoUrl('https://exemplo.com/pagina'), null);
  assert.equal(parseVideoUrl('javascript:alert(1)'), null);
  assert.equal(parseVideoUrl('ftp://exemplo.com/video.mp4'), null);
  assert.equal(parseVideoUrl(''), null);
  assert.equal(isEmbeddable('https://exemplo.com/video'), false);
  assert.equal(isEmbeddable('https://youtu.be/aqz-KE-bpKQ'), true);
});

test('valida o pedido de loja', () => {
  assert.deepEqual(validateStoreInput({ name: 'Loja X', description: 'Descrição suficientemente longa para passar.', country: 'Angola' }), {});
  const errors = validateStoreInput({ name: 'ab', description: 'curta', country: '' });
  assert.ok(errors.name);
  assert.ok(errors.description);
  assert.ok(errors.country);
});

test('valida a comunidade opcional e obrigatória', () => {
  assert.equal(communityUrlError('whatsapp', 'https://chat.whatsapp.com/ABCDEFGHIJKLMNOP'), null);
  assert.equal(communityUrlError('telegram', 'https://t.me/comunidade_qa'), null);
  assert.ok(communityUrlError('whatsapp', 'https://t.me/comunidade_qa'));
  assert.ok(communityUrlError('telegram', 'http://t.me/comunidade_qa'));

  assert.deepEqual(
    validateCommunityInput({
      type: 'whatsapp',
      url: '',
      name: '',
      members: 0,
      authorized: false,
      required: false,
      minMembers: 100,
    }),
    {},
  );

  const required = validateCommunityInput({
    type: 'whatsapp',
    url: 'https://chat.whatsapp.com/ABCDEFGHIJKLMNOP',
    name: 'Grupo QA',
    members: 80,
    authorized: false,
    required: true,
    minMembers: 100,
  });
  assert.ok(required.community_members);
  assert.ok(required.community_authorized);

  assert.deepEqual(
    validateCommunityInput({
      type: 'whatsapp',
      url: 'https://chat.whatsapp.com/ABCDEFGHIJKLMNOP',
      name: 'Grupo QA',
      members: 120,
      authorized: true,
      required: true,
      minMembers: 100,
    }),
    {},
  );
});

test('valida o comprovativo de assinatura', () => {
  assert.deepEqual(
    validateJoinProof({ reference: 'TRX-99213', paid_on: '2026-01-01', proof_name: 'comprovativo.pdf' }),
    {},
  );
  const errors = validateJoinProof({ reference: 'x', paid_on: '', proof_name: '' });
  assert.ok(errors.reference);
  assert.ok(errors.paid_on);
  assert.ok(errors.proof_name);

  const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  assert.ok(validateJoinProof({ reference: 'TRX-1', paid_on: future, proof_name: 'a.pdf' }).paid_on);
});

test('valida o anúncio e o link de vídeo', () => {
  const valid = {
    title: 'Campanha de lançamento',
    description: 'Descrição com detalhe suficiente para a oferta.',
    video_url: 'https://youtu.be/aqz-KE-bpKQ',
    category: 'Comércio',
    price: 45000,
    currency: 'AOA',
  };
  assert.deepEqual(validateAdInput(valid), {});
  assert.ok(validateAdInput({ ...valid, video_url: 'https://exemplo.com/x' }).video_url);
  assert.deepEqual(validateAdInput({ ...valid, video_url: 'https://www.tiktok.com/@marca/video/7312345678901234567' }), {});
  assert.deepEqual(
    validateAdInput({
      ...valid,
      video_url: 'Veja https://www.tiktok.com/@marca/video/7312345678901234567. Esta publicação foi partilhada.',
    }),
    {},
  );
  assert.match(
    validateAdInput({ ...valid, video_url: 'https://vm.tiktok.com/ZMabc123/' }).video_url ?? '',
    /links curtos/i,
  );
  assert.match(
    validateAdInput({
      ...valid,
      video_url: 'https://vm.tiktok.com/ZSGVCkfbd/ Esta publicação é compartilhada via TikTok Lite.',
    }).video_url ?? '',
    /links curtos/i,
  );
  assert.ok(validateAdInput({ ...valid, title: 'ab' }).title);
  assert.ok(validateAdInput({ ...valid, price: -1 }).price);
});

test('valida o ficheiro de comprovativo', () => {
  assert.equal(validateProofFile({ name: 'a.pdf', size: 1000, type: 'application/pdf' }), null);
  assert.ok(validateProofFile({ name: 'a.exe', size: 1000, type: 'application/octet-stream' }));
  assert.ok(validateProofFile({ name: 'a.pdf', size: 6 * 1024 * 1024, type: 'application/pdf' }));
  assert.ok(validateProofFile({ name: 'a.pdf', size: 1000, type: 'text/html' }));
});


test('valida perfil, banco e venda', () => {
  assert.deepEqual(validateProfileInput({ full_name: 'Ana Silva', phone: '+244 923 456 789' }), {});
  assert.ok(validateProfileInput({ full_name: 'A', phone: '123' }).full_name);
  assert.ok(validateProfileInput({ full_name: 'Ana Silva', phone: '123' }).phone);

  assert.deepEqual(
    validateBankAccountInput({
      country: 'Angola',
      bank_name: 'BAI',
      account_holder: 'TikTok CashPay',
      currency: 'AOA',
      account_number: '0040 0000 0000 0000 0000 0',
    }),
    {},
  );
  assert.ok(
    validateBankAccountInput({
      country: '',
      bank_name: '',
      account_holder: '',
      currency: '',
      account_number: '',
    }).account_number,
  );

  assert.deepEqual(validateSaleInput({ buyer_name: 'Cliente', amount: 45000, currency: 'AOA' }), {});
  assert.ok(validateSaleInput({ buyer_name: '', amount: 0, currency: '' }).amount);
});
