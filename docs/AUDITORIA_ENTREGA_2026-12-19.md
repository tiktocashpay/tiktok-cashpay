# Auditoria de entrega — TikTok CashPay

Data: 2026-12-19 (UTC)

## Estado do código

- Projeto: `/workspace/project`
- Branch: `main`
- Commit base: `0ccf7a7` — “Audita Blocos A/B e endurece banco de anúncios”.
- Pacote gerado a partir de `HEAD`, depois da limpeza dos artefactos antigos.
- Versão da aplicação: `1.1.0`.

## Produção

- Supabase: projeto `ojlnkhtclzqmgdhlrmhq` (`eu-west-2`), estado `ACTIVE_HEALTHY`.
- Migração `089_banco_anuncios.sql` aplicada.
- Auditoria read-only passou: trigger `enforce_store_ad_bank_source` ativo em `INSERT`/`UPDATE`,
  bypass de papel de serviço, RLS ativa em `ads`, zero políticas de escrita, views
  `v_ads_full` e `v_public_ads` com `security_invoker=true`.
- Sem dados de teste: 1 loja `is_house`, 0 anúncios e 0 pedidos externos.

## Validação

- `npm run typecheck` — passou.
- `npm run test:unit` — 58/58.
- `npm run test:component` — 104/104, em 32 ficheiros.
- `npm run test:sql` — 18/18 suites.
- `npm run build` — passou; 20 rotas pré-renderizadas.
- `npm audit --audit-level=high` — 0 vulnerabilidades.
- Site atual: `https://tiktocashpay.github.io/tiktok-cashpay/` responde HTTP 200.
- Preview local de produção validado nas portas 12000 e 12001.

## Limpeza

- ZIPs e metadados de 2026-12-18 retirados de `public/downloads/` e guardados em
  `/tmp/tiktok-old-delivery-2026-12-18/`.
- `entrega/`, `entrega_final/` e `dist-htmltoapp/` antigos retirados do caminho de entrega.
- Os ZIPs fonte excluem `public/downloads/`, `entrega/`, `entrega_final/`, `.openhands/`,
  `node_modules/`, `dist/`, `.env` e builds Android.

## Conteúdo

- `TikTok_CashPay_Fonte_Site_2026-12-19.zip` — web, Supabase, testes e documentação; sem Android.
- `TikTok_CashPay_Fonte_APK_2026-12-19.zip` — código completo, incluindo Android/Capacitor.
- `TikTok_CashPay_2_HTMLTOAPP.zip` — build para HTML to App.
- `TikTok_CashPay_3_Vercel.zip` — build estático com base `/`.
- `TikTok_CashPay_3_GitHub_Pages.zip` — build estático com base `/tiktok-cashpay/`.
- `TikTok_CashPay_Documentos_Oficiais_2026-12-19.zip` — documentos oficiais em PDF e TXT.
- `TikTok_CashPay_Pacote_Entrega_2026-12-19.zip` — pacote completo.
- `SHA256SUMS.txt` e `SHA256SUMS_ENTREGA_2026-12-19.txt` — hashes.

## Funcionalidades auditadas

- Banco de anúncios da plataforma em `/admin/banco-anuncios`.
- Área de anúncios de empresas em `/app/loja/anuncios`.
- Lojas `is_house` encaminhadas para o banco da plataforma.
- Lojas comuns impedidas de criar ou editar conteúdo de anúncios legados; arquivo permitido.
- Anúncios externos com estado, pedido e comprovativo geridos pelo fluxo existente.
- Links curtos do TikTok (`vm.tiktok.com`/`vt.tiktok.com`) são resolvidos pelo oEmbed do TikTok e convertidos para o URL de incorporação antes de gravar.
- A CSP permite `connect-src https://www.tiktok.com` para a resolução do oEmbed; sem essa permissão o browser bloqueia o pedido e mostra o erro de link curto.
- O feed usa o player TikTok v1 com autoplay silencioso, sem controlos, sem botão de play, sem menus e sem cliques para o TikTok; o carregamento mostra a marca TikTok CashPay.
- Moeda do anúncio da plataforma atualizada ao trocar de loja.
- Textos públicos alinhados com o modelo “a loja adiciona anúncios de empresas”.

## Como reconstruir

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run package:releases
```

O APK Android não foi compilado neste ambiente por falta de Java/Android SDK; a fonte Android
foi incluída e validada estruturalmente.
