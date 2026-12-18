# Auditoria de entrega — TikTok CashPay

Data: 2026-12-18 14:45 UTC

## Estado do código

- Projeto: `/workspace/project`
- Branch: `main`
- Commit base: `9eea0ec24960aa55580218692abbba9f0da81f06`
- Os ZIPs incluem o estado atual do working tree: alterações não commitadas e ficheiros novos de KYC/TikTok, `/empresa` e eliminação de conta.
- Alterações não commitadas: 56 entradas no `git status --short` no momento do empacotamento, incluindo os artefactos de entrega.

## Migrações Supabase

- `085_preco_assistido_backend.sql` — aplicada.
- `086_indices_distribuicao_escala.sql` — aplicada.
- `087_kyc_tiktok_foto_verificacao.sql` — aplicada.
- `088_verificacao_gratuita.sql` — aplicada.
- A `087` mantém o valor histórico inicial de 5 na definição da coluna; a `088` altera o valor por omissão para 0 e atualiza a linha existente. O valor efetivo é `0.00`.
- Verificação remota: `085`, `086`, `087` e `088` constam na tabela de migrações.
- Verificação funcional: `finance_settings.kyc_verification_fee_usd = 0.00`; a API pública `public_platform_terms()` devolveu `0.0`.
- A verificação de identidade é apresentada como gratuita na UI, sem taxa nem valor a pagar.
- Verificação estrutural: existem as colunas `kyc_verifications.tiktok_url`, `kyc_verifications.profile_photo_path` e `finance_settings.kyc_verification_fee_usd`.
- Bucket `kyc-documents`: limite de 5 MB e tipos PDF/JPEG/PNG/WEBP confirmados.

## Validação

- `npm run typecheck` — passou.
- `npm run test:unit` — 57/57.
- `npm run test:component` — 85/85.
- `npm run build` — passou; 20 rotas pré-renderizadas.

## Resíduos e PUBLYX

- Pasta `publyx/` movida para `/tmp/publyx-backup` e ausente do projeto.
- ZIP fonte APK: 0 entradas com “publyx” no nome.
- ZIP fonte Site: 0 entradas com “publyx” no nome.
- Ocorrências textuais de PUBLYX nos ZIPs: 7 no APK e 7 no Site, apenas em `src/lib/pwa.ts` (2) e `supabase/migrations/059_rebrand_tiktok_cashpay.sql` (5), ambas autorizadas.
- Referências históricas mantidas por decisão explícita:
  - `supabase/migrations/059_rebrand_tiktok_cashpay.sql` — migração que removeu a marca antiga.
  - `src/lib/pwa.ts` — limpeza de caches antigos PUBLYX.
- `.openhands/` excluído dos ZIPs.
- ZIPs antigos em `public/downloads/` e `entrega/` excluídos dos ZIPs fonte.

## Segredos e artefactos excluídos

- `.env`, `.env.local` e variantes locais.
- `node_modules`, `dist`, `dist-htmltoapp`, `entrega`, `entrega_final`.
- Builds Android, APK/AAB, keystores, `.gradle`, `local.properties`.
- `supabase/.temp`, `tsconfig.tsbuildinfo`, logs e caches.
- Confirmado: nenhum `.env`, `.env.local`, `node_modules`, `dist`, `publyx`, APK, AAB, JKS ou keystore dentro dos ZIPs.
- Valores sensíveis encontrados nos ZIPs: APK=0, Site=0 (ficheiros verificados: 411/341).
- A palavra `service_role` aparece apenas em documentação/README e comentários SQL, como aviso para nunca a colocar no frontend; não há chaves nem tokens reais.

## Conteúdo

### Fonte APK

- Ficheiro: `TikTok_CashPay_Fonte_APK_2026-12-18.zip`
- Ficheiros: 424
- Tamanho: 3.46 MB
- SHA-256: `9dbeb7794ea2cb07577e34da13ddcd528f981c56aa33ebbe770bfa232a49882a`
- Inclui `android/`, web, Supabase, scripts, testes e documentação.
- Integridade: `testzip()` OK; ficheiros obrigatórios presentes; `android/gradlew` com permissão 755.
- O APK não foi compilado neste ambiente porque não há Java instalado; a fonte Android foi validada estruturalmente (Gradle, manifesto, recursos e wrapper).

### Fonte Site

- Ficheiro: `TikTok_CashPay_Fonte_Site_2026-12-18.zip`
- Ficheiros: 354
- Tamanho: 1.94 MB
- SHA-256: `b6082e7df15df94b5883e133db0674129e00fc6a441e31272aa253e3aefc4c75`
- Inclui web, Supabase, scripts, testes e documentação; exclui `android/`.
- Integridade: `testzip()` OK; ficheiros obrigatórios presentes.
- Verificação de reconstrução: ZIP extraído, `npm run typecheck` e `npm run build` passaram; 20 rotas pré-renderizadas.

## Atualização desta entrega

- KYC sem cobrança: removidos o valor, o cartão de taxa e a lógica de preço no frontend; o valor efetivo no Supabase é `0.00`.
- Migração `088_verificacao_gratuita.sql` altera o valor por omissão para zero e atualiza a linha existente.
- Feed autenticado passou a ter um botão de som visível no canto superior direito; o vídeo começa mudo e o utilizador pode ativar ou desativar o áudio.
- Alertas e cartões de aviso passaram a usar o componente partilhado `Notice`, com fundo escuro, ícone circular e acentos rosa/ciano no estilo de notificação TikTok.
- Cores âmbar de aviso substituídas pelo acento TikTok em todo o frontend.
- Textos do KYC atualizados em PT, EN, FR, ES, ZH, DE e JA para indicar verificação gratuita.

## Como reconstruir

```bash
npm ci
npm run typecheck
npm test
npm run build
# APK (requer Android SDK/Java):
npm run android:apk
```
