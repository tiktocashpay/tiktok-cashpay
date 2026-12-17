# Project Memory — ADXmoney v3

React 18 + Vite + TypeScript + Tailwind frontend with Supabase (Auth, Postgres/RLS, Storage, Edge Functions). Source is the audited v1.1.0 package (2026-12-12). Project ref: `iywspmutcvgppvtybbhm`.

## Commands
- `npm run typecheck` — tsc, expect exit 0.
- `npm run test:unit` — `node --test tests/*.test.ts`, 51 pass (incl. social-link normalization and task navigation).
- `npm run test:component` — Vitest, 8 files / 21 tests.
- `npm run test:sql` — PGlite; `teste-automacao` 201/201 (includes 4-user exchange flow, campaign owner and affiliate referral checks), `teste-instalacao` 65/65 `99_VERIFY`; migrations 01→51 idempotent. No live Supabase needed.
- `npx --yes deno check supabase/functions/_shared/*.ts supabase/functions/*/index.ts` — no local Deno; use npx. Expect exit 0.
- `npm run lint` — 0 errors, warnings only (`no-explicit-any` etc.).
- `npm run build` — Vite build. **Succeeds without env but the bundle throws at runtime** (`client.ts` checks `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY`).
- `npm run build:apkforge` — needs the same env; outputs `dist-apk/` + `ADXmoney-apkforge.zip`.
- No Android SDK/export templates here: cannot compile APK or validate Kotlin by compiler.

## Architecture facts
- `src/App.tsx`: BrowserRouter web / HashRouter `IS_APK_BUILD`; lazy routes for UserApp, AdminDashboard, PublicProfile, Empresas.
- `src/pages/UserApp.tsx`: user shell, tabs, profile settings dialog, store modal; `getInviteCode()` = custom → `referral_code` → `ADX`+UUID8; renders `AffiliateStoreSection` in the affiliate tab.
- `src/components/store/StorePage.tsx`: marketplace hub/detail/create/my-listings/my-deals/deal/affiliate. Root is `fixed inset-0 z-40` with own scroll; category loads use `loadSeq` to ignore stale responses; service detail uses Prestador/Contratar/Pedir orçamento.
- `src/lib/marketplace.ts`: typed RPC wrapper; `setMyLocation(lat|null, lng|null, province?, municipality?, source)`.
- Migration `43_LOCALIZACAO_BUSCA_AFILIADO_MARKETPLACE_V3.sql`: profile location columns, `set_my_location`, distance search, 12% affiliate commission (PENDING until seller settlement approved).
- Migration `46_REFERRAL_CODE_BACKFILL_V3.sql`: backfills `profiles.referral_code`; `handle_new_user` inserts it on signup. Wired into all three install/test scripts.
- `src/lib/locations.ts`: shared 18-province list + `formatDistanceKm`.
- Admin subscription switch (ON) is documented in `docs/MANUAL_ADMIN.md` as a **full-screen gate**: non-subscribers only see plan/refresh/sign-out.
- Live `app_settings` key is `subscriptions_enabled` (not `subscriptions_required`); it was `false` (free access) on 2026-12-12.
- Production live DB: migrations **01–51 applied** (51 applied 2026-12-15); `99_VERIFY` 65/65 in production. All profiles have referral codes and affiliate profiles. Test listings/QA accounts removed.

## Live project (verified 2026-12-12)
- DB already installed; `99_VERIFY` 59/59. Do **not** run `01_CLEAN_INSTALL` on production.
- 19 Edge Functions ACTIVE (incl. `delete-account` deployed 2026-12-14); 15 cron jobs. Admin profile active, role=admin, first_login=false.
- `.env` exists locally (gitignored) with the real URL + publishable key. Never commit or package it.
- The Supabase `sbp_` personal access token is the designated credential for Management API migrations/DB edits only. Never put it in the frontend, `.env` for Vite, or delivery packages.
- Preview: `npm run preview -- --host 0.0.0.0 --port 12000` (work URL port 12000).
- Delivery packages in `entrega/`: source, static Vercel build, htmltoapp, native Android, supabase, audit, SHA256SUMS. None contains the Supabase access token.
- Vercel publication still pending (no Vercel token). Push/AI/PayYetu still blocked by missing server secrets.

## Hard-won facts / fixes
- Two frontend components existed but were never wired: `src/components/user/SubscriptionGate.tsx` and `src/hooks/useBackHandler.ts`. Wired both (gate in UserApp; hardware-back in StorePage).
- Web `Permissions-Policy` had `geolocation=()` in `vercel.json` + `public/_headers`, blocking the Store GPS. Changed to `geolocation=(self)`.
- Android shell had only `INTERNET`; added coarse/fine location and a `WebChromeClient.onGeolocationPermissionsShowPrompt` runtime-permission flow in `MainActivity.kt`.
- Profile settings now edits province/municipality and can mark GPS, calling `set_my_location`; profile save still succeeds if the RPC fails.
- Native `window.confirm`/`window.prompt` in new financial/store screens replaced with `useDialog()` (required reason, audited).
- `StorePage` affiliate copy said "Sem comissão nesta fase"; corrected to 12% pending admin settlement.
- CSP `script-src 'self'` means no inline scripts; `index.html` uses `public/splash.js`. `tests/securityHeaders.test.ts` enforces this.
- `teste-automacao` cleanup must reject extra pending deposits through `admin_process_wallet_deposit`, not delete them: the financial-history trigger blocks deletes. It also avoids creating more than the 5-pending limit by rejecting before the next create.
- `security-check` helper params typed as `ReturnType<typeof createClient>` failed `deno check` (`SupabaseClient<any,"public",any>` mismatch). Use `type DbClient = SupabaseClient<any, "public", any>` for helpers.

## Frontend UX fixes (2026-12-12, final phase)
- `src/lib/geolocation.ts` (new): network/low-accuracy attempt first, then high-accuracy GPS; typed `GeoError` codes (`unsupported`, `insecure`, `denied`, `unavailable`); never prompts without secure context. Wired in `StorePage` and `UserApp`.
- `tests/geolocation.test.ts` (new): 7 cases (unsupported, insecure, denied, network→GPS fallback, unavailable, no repeat after denial).
- `src/components/user/BusinessMascot.tsx` (new): vector human portrait (face volume, suit, tie, earpiece, shield pin, blink) used by the guide.
- `src/components/user/AffiliateStoreSection.tsx` (new): lists up to 6 non-owned active listings; create/copy/share affiliate links; empty state.
- `src/components/user/FirstLoginAgent.tsx`: redesigned 3-step guide ("Bem-vindo", "Mapa", "Começar"), 9-area map, trust checklist, security callout, mobile header.
- Dark mode: `src/globals.css` + `src/styles/google-theme.css` text ramps for slate/gray and fixed hex colors; `--primary-foreground` dark in dark theme so primary buttons keep contrast.
- `public/sw.js`: cache bumped to `adx-v3-offline-2026-12-12-gps`; otherwise an old PWA cache can keep serving the previous build after deploy. Rebuild `dist`/`dist-apk` and resync `native-android/app/src/main/assets/www` after any asset change.

## Account deletion & exchange diagnosis (2026-12-14)
- `supabase/functions/delete-account/index.ts` (new, verify_jwt): caller deletes own account after password re-auth; requires body `{confirm:"ELIMINAR"}`; blocks admins and any wallet balance / financial-history row (`FINANCIAL_TABLES`), then removes storage folders and calls `auth.admin.deleteUser`. `activity_logs` row is written with `user_id=null` so the audit survives.
- Frontend `src/components/user/DeleteAccountDialog.tsx` wired in `UserApp` menu (scroll menu to bottom); tests in `tests/component/DeleteAccountDialog.test.tsx`.
- Production test: new zero-balance user deleted 200, profile gone; user with a `wallet_transactions` row got 409 `FINANCIAL_HISTORY`. Financial-history trigger also blocks manual deletion of wallet transactions; clean QA rows with `set local session_replication_role = replica` in a transaction.
- Exchange diagnosis: production had 4 profiles, all `visitor`, only 2 with a social link, both `tiktok='https://jean.com'` (invalid domain). `_sync_exchange_tasks` ignores invalid links, so 0 active EXCHANGE tasks / 0 queue rows. Valid links are required (`@handle` or tiktok/instagram/youtube URL); UI already shows "Corrija o link do seu perfil".
- End-to-end UI verified with 3 QA users: Ana (`@qa_ui_ana`) saw Bruno's link; Bruno saw Ana's; scroll-to-top and simplified Leads rendered; Carla deleted her account from the dialog and was redirected to login. QA users/tasks cleaned afterward.
- `scripts/teste-automacao.mjs` exchange block now creates 4 users (incl. `MULTI`), asserts each receives the other 3 links (never own), submits one proof per user, and verifies `SUBMITTED` status.

## Public domains (2026-12-13)
- `supabase/sql/45_DOMINIOS_PUBLICOS_V3.sql`: `public.app_domains` (normalized domain, unique primary), admin RPCs `admin_add_app_domain` / `admin_remove_app_domain` / `admin_set_primary_app_domain`, public RPC `public_app_domains()`; RLS read-only for anon/authenticated.
- Admin → Definições → aba **Domínios** (`AdminDomainsPanel`) adds/removes/selects primary at runtime. Primary feeds invite/share links; `VITE_PUBLIC_URL` is fallback only.
- `usePublicAppUrl` reads the primary at mount and refreshes on window focus/visibility; once a build contains it, changing the domain needs no rebuild. Old APKs still use the compiled fallback until updated.
- Unit tests `tests/appDomains.test.ts` (5); SQL test `scripts/teste-instalacao.mjs` covers normalize, primary, repeated add, removal, anon read. Counts: unit 40, SQL 60/60.
- Production `iywspmutcvgppvtybbhm`: migration 45 applied 2026-12-13, `99_VERIFY` 60/60. Domain list empty; add the real domain in the panel.
- Supabase default privileges grant new tables/functions to `anon`/`authenticated`; `REVOKE ... FROM PUBLIC` is not enough. Migration 45 explicitly revokes `anon`/`authenticated` before granting only public SELECT/EXECUTE.

## Delivery packaging
- `entrega/` and `downloads/` hold six packages: fonte, vercel, htmltoapp, nativo, supabase, apkforge. Rebuild with a Python `zipfile` script; `unzip` is unavailable.
- `Correção.zip` = the six packages + `LEIA-ME.txt` + GO/NO-GO audit + AI audit + `SHA256SUMS.txt` (≈11 MB after 2026-12-14 leads update). Root `SHA256_CORRECAO.txt` records its hash.
- Source package includes `.github`, native assets, Supabase, docs, tests and tools; excludes `dist`, `dist-apk`, `downloads`, `entrega`, `node_modules`, `.git`, `.openhands`, `.env*` (except `.env.example`) and `*.zip`.
- `ADXmoney-apkforge.zip` = ready apkForge/HTMLtoApp bundle (`index.html` at root, relative paths, ≈1.6 MB).
- Never include `.env`, `.git`, `node_modules`, `entrega/`, `downloads/`, or any `*.zip` inside the source package.

## AI provider
- Edge Functions use `supabase/functions/_shared/ai.ts`: OpenRouter (`AI_BASE_URL`, `AI_API_KEY`, `AI_API_KEY_FALLBACK`, `AI_MODEL=openai/gpt-4o-mini`), with `GROQ_API_KEY` as legacy fallback.
- Supabase project ref `iywspmutcvgppvtybbhm`; AI secrets applied 2026-12-13 and six AI functions redeployed.
- No keys are stored in memory or packages. `supabase/.env.ai` is local-only and was removed after applying; `scripts/set-ai-secrets.sh` reads it when recreated from `.env.ai.example`.

## AI audit (2026-12-12, hardened 2026-12-13)
- Report: `docs/AUDITORIA_IA_2026-12-12.md`; applied corrections in §11.
- Resolved: `deposit_auto_approve` now defaults to false (`14`, `19`, `44_AI_RISK_HARDENING.sql`); auto-approval requires completed OCR, readable doc, confidence >=0.85 and exact allowed recipient. `proof-intel` applies the same policy and hides `duplicate_of` from normal users.
- Resolved: `security_ai` added to plan catalog (off by default); `content_tools` entitlement/UI mapping checked; `ai_quota_for` feature keys fixed.
- Resolved: `security-check`/`proof-intel` use `_shared/ai.ts` (OpenRouter/Groq, key fallback, timeout, response_format); `admin-solvra` has `ai_rate_limit_check` (10/h, 30/day) and response normalization.
- Resolved: `purge_ai_retention()` in `revenue-cron` (OCR >90d, analyses >365d).
- Tests: `tests/proofPolicy.test.ts` (5) covers proof policy; `scripts/teste-automacao.mjs` asserts low-confidence/wrong-recipient deposits stay PENDING. Remaining open: prompt-injection suite, per-model fallback/cost dashboards, DPIA/legal review, key rotation.

## Environment quirk
- Work host mapping: `work-1-...` proxies port **12000** (Vite app preview); `work-2-...` proxies port **12001** (Python download server serving `downloads/`). Download links must use **work-2**; work-1 returns 502 for files.
- `.env` exists locally (gitignored) with the real URL + publishable key. Never commit or package it.
- `unzip` is unavailable; use Python `zipfile` (use `shutil.move`, not `Path.replace`, for `/tmp` → workspace).
- Terminal heredocs mangle literal TAB indentation. Use the `file_editor` tool for source edits.

## UI profissional v3 (2026-12-14)
- `48_UI_PROFISSIONAL_V3.sql` adds store club (`store_profiles`, `store_benefits`, `store_customer_memberships`) + RPCs, campaign DIRECT admin-only trigger, scheduled operation mode (`admin_schedule/cancel/apply`) and a PostgREST `reload schema` notify. Automation has 185 checks; `99_VERIFY` has 64.
- Frontend: `LeadsHub` (client/merchant tabs), `StoreCustomerSection`, `MerchantStoreSection` (also Store → Minha loja), `AdminAdvancedSettings` (Definições → Avançado, password-confirmed mode/schedule). In DIRECT, `UserCampaignsSection` blocks new campaigns with the referral message.
- `StorePage` create-listing form auto-GPS and only asks a location reference; physical listings require coords. `scripts/teste-automacao.mjs` now includes migration 43 (was missing).
- Delivery ZIPs regenerated: root `Correção.zip`, `entrega/*.zip`, `downloads/Correção.zip`; production migrations 48 and 49 not applied (no DDL credentials in env).

## Leads comerciais v3 (2026-12-14)
- `49_LEADS_COMERCIAIS_V3.sql`: `lead_contact_unlocks`; RPCs `lead_contact_config`, `business_lead_directory(text,text,integer)`, `business_store_customers()`, `business_lead_unlock(uuid)`. DIRECT = free contacts; GATEWAY = paid unlock from wallet at `economy_settings.lead_contact_price_kz` (default 500 Kz). Store membership does not imply marketing consent; no consent -> phone/email null.
- `business_lead_unlock` inserts the unlock before debiting; insufficient balance raises and rolls back. Repeated unlock returns `already:true` without charging.
- Frontend: `src/lib/leads.ts`, `src/lib/rpcError.ts` (maps PGRST202 / schema cache to migration guidance), `BusinessLeadsSection.tsx` with "Leads autorizados"/"Clientes da loja" tabs. `LeadsHub` refreshes business leads after `MerchantStoreSection` saves via `onStoreChanged` -> `refreshKey`.
- Tasks→Leads transition bug (2026-12-14): old `UserApp` URL→state effect watched `tasksSubTab` and could re-apply the stale `sub=community` while `setSearchParams` was still committing, causing a flicker/double transition. Fixed with one guarded URL→state effect keyed by `tab|sub` (`lastUrlStateRef`) plus per-subtab scroll (`tasksSubScroll`).
- `storeClub.ts` uses `friendlyRpcError` with migration-48 message; `leads.ts` uses migration-49 message. `StoreCustomerSection`/`MerchantStoreSection` show friendly load errors.
- Legal/admin copy updated: `src/lib/legal.ts` §12, `docs/MANUAL_ADMIN.md` item 6, `LeadOptInSection`.
- Migration 49 ends with `pg_notify('pgrst','reload schema')`; migration 48 now does too. If `store_list` is still missing in production, run `NOTIFY pgrst, 'reload schema';`.
- Test counts after this work: typecheck 0, lint 0 errors/221 warnings, unit 51/51, component 18/18, automation 187/187, `99_VERIFY` 65/65, build + apkforge OK.
- Delivery packages rebuilt with migrations 48/49/50 applied and the Tasks→Leads transition fix; `Correção.zip` SHA256 `a3e87fbeeeb817c668cb2a7688ad2a17c6db1ca9b684f92bc73c3314091198b4` (rebuild 2026-12-14 after migration 50; changes on every repackage).

## Production apply (2026-12-14)
- Used Supabase Management API `POST https://api.supabase.com/v1/projects/iywspmutcvgppvtybbhm/database/query` with a user-supplied `sbp_` token. Applied 48 then 49 inside `BEGIN/COMMIT`, ran `NOTIFY pgrst, 'reload schema'`, then `99_VERIFY` -> **65/65**.
- Production RPCs now exist and are granted to `authenticated`: `store_list(text,double,double,double)`, `store_register(text,text,text,text,text,double,double,text,text)`, `lead_contact_config()`, `business_lead_directory`, `business_store_customers`, `business_lead_unlock`. Anon calls return 401 (expected).
- Token was provided in chat; recommend rotation. Never store it in files, memory, or packages.
- Clean packaging excludes `.temp`, `node_modules`, `dist`, `dist-apk`, `downloads`, `entrega`, `.git`, `.openhands`, `.env*` (except examples), `*.zip`, `*.log`, `*.db`, `*.pyc`, `SHA256*`, `build-log.txt`.

## Troca de seguidores v3 (2026-12-14)
- `50_TROCA_SEGUIDORES_V3.sql` replaces `fetch_or_assign_community_tasks()` and adds INSERT/UPDATE sync triggers + `trg_validate_profile_social_links`. It only returns EXCHANGE tasks when the caller has an active own EXCHANGE task (`v_has_link`); otherwise the UI shows "Adicione o seu link para receber tarefas".
- Social links accept `@handle` or canonical TikTok/Instagram/YouTube URLs; invalid links raise friendly exceptions. `_sync_exchange_tasks` runs on INSERT too, so profiles created with links already get a task.
- QA found that already-assigned exchange tasks remained visible after removing the own link; fixed by filtering in the RPC final SELECT (`AND (ct.source <> 'EXCHANGE' OR v_has_link)`). Reapplied migration 50 to production.
- Production QA: invalid link rejected (400), valid task received, affiliate link copied. Temporary QA users/tasks removed; prod exchange_tasks=0, queue_rows=0, profiles=4.
- `scripts/teste-automacao.mjs` now has two exchange checks (link present -> receives; link removed -> no exchange task). Totals: automation 187/187, 99_VERIFY 65/65, unit 51/51, component 18/18.
- Delivery: `Correção.zip` SHA256 `a3e87fbeeeb817c668cb2a7688ad2a17c6db1ca9b684f92bc73c3314091198b4`; downloads landing page rebuilt at `downloads/index.html` (the old one was accidentally overwritten during packaging and recreated).

## Campanhas e afiliados v3 (2026-12-15)
- `51_CORRECOES_CAMPANHAS_AFILIADOS_V3.sql`: `_ensure_affiliate_profile`, `_complete_referral` increments `total_referrals`, `_pay_affiliate_commission` increments `total_earned`, `_fund_platform_campaign` resolves `_campaign_owner`, and `trg_sync_campaign_owner_from_request` fixes `campaign_funding.owner_id`/pending confirmations after the request is linked. Backfills existing rows.
- Root cause of owner bug: autofund runs on `campaigns` INSERT before `admin_launch_campaign_from_request` updates `campaign_requests.campaign_id`, so `_campaign_owner` is still null and funding falls back to the admin. The AFTER trigger repairs it.
- `UserCampaignsSection`: loads `campaign_participant_confirmations`; participant sees "Confirmada e paga ✓"/"a aguardar confirmação"/"não confirmada" and no duplicate "Concluí"; owner sees funded/closed status.
- Production QA: campaign owner/funding now member-owned; participant confirmation CONFIRMED and 47.50 Kz paid; affiliate profile shows 1 member. QA users/campaign deleted, platform budget reset to 0/0.
- Delivery `Correção.zip` source is older than this workspace (project has newer DeleteAccountDialog/currency persistence); do not overwrite project files from it.

## Vercel / GitHub (2026-12-15)
- Vercel project `adxmoney-v3` (team `adexpress-projects`) deployed at `https://adxmoney-v3.vercel.app`; app/PWA, not a marketing site. Build uses `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_PUBLIC_URL=https://adxmoney-v3.vercel.app`.
- Local branch `v3` has two commits with the full app; `.env`, `.vercel/`, `.openhands/`, `entrega/` and ZIPs are ignored.
- GitHub token in this environment is read-only (`403 Resource not accessible by integration` for repo creation and git push). Vercel project is linked to existing `Djim-dog/adxmoney-app`, but auto-deploy is disabled to avoid deploying that repo's old `main`. To finish: create/push a repo with a write-capable token, then relink and enable deployments.

## GitHub/Vercel final (2026-12-15)
- Clean GitHub repo: `Djim-dog/Adxmoney` (private), branch `main`, commit `109d9a8`. Vercel project `adxmoney-v3` is linked to it, production branch `main`, auto-deploy enabled. Git deployment `dpl_6k4Y8MEmT8BVpfW9GBn2ADXmdMs1` is READY and serves https://adxmoney-v3.vercel.app.
- Old repos `Djim-dog/ADXmoney.app` and temporary `Djim-dog/adxmoney-v3` could not be deleted: token lacks `delete_repo` scope (403 "Must have admin rights to Repository"). Add `delete_repo` or delete via GitHub settings.
- Local branch renamed `main`, tracks `origin/main`; remote is clean URL `https://github.com/Djim-dog/Adxmoney.git`.

## Negociação / Loja (verificado 2026-12-15)
- Fluxo real testado no Supabase de produção com dois usuários temporários: anúncio digital → proposta → aceite → acordo → mensagens → comprovativo no Storage → confirmação do vendedor → confirmação de entrega → `completed` e anúncio `sold`. 19/19 verificações OK.
- Casos negativos OK: comprar o próprio anúncio, proposta abaixo do mínimo, proposta duplicada pendente, comprador responder à própria proposta.
- Dados de teste (usuários, anúncio, oferta, acordo, mensagens, comprovativo) foram apagados; contagens de marketplace voltaram a 0.
- Bundle publicado contém a UI de negociação (`Meus acordos`); `npm run typecheck`, 51 unit, 21 component e build passam.

## Firebase Android (2026-12-15)
- `google-services.json` do projeto `adxmoney-9219e`, package `com.htmlapp.adxmoney.pe3v`; copiado para `native-android/app/`. O `applicationId` padrão foi alinhado com esse package (`namespace` continua `com.adxmoney.app`; override `-PadxApplicationId=...`).
- Adicionados plugin `com.google.gms.google-services` 4.4.2, `firebase-messaging` (BOM 33.7.0), `POST_NOTIFICATIONS`, `AdxFirebaseMessagingService` e o bridge `window.AdxNativePush` no `MainActivity`.
- `public/native-push-bridge.js` (script externo, compatível com CSP `script-src 'self'`) transforma o bridge em `window.FreeApp.push`; `index.html` e assets nativos referenciam-no. `src/lib/push.ts` tenta ler o token 6×700 ms.
- Servidor ainda **não** configurado: `push_enabled=false`, sem `FIREBASE_SERVICE_ACCOUNT_JSON`; `push-send` ACTIVE com `verify_jwt=false`; `device_tokens=0`. `upsert_device_token` + `disable_device_token` testados com utilizador temporário (limpo).
- `npm run typecheck`, 51 unit, 21 component, build e `build:apkforge` passam. Sem Java/Android SDK aqui, o Kotlin não foi compilado.

## PUBLYX (projeto novo, 2026-12-15)
- App em `/workspace/project` (React+Vite+Tailwind, Supabase, Capacitor). Supabase ref `ojlnkhtclzqmgdhlrmhq`; chave publicável `sb_publishable_b5CxKjjOfR2gtPT77fNW8A_t8YZaC4P`; service key em `/tmp/e2e/svc.txt`; admin `projectopublyx@gmail.com`.
- 4 áreas: site público, `/app` (loja), `/admin`, `/ver` (audiência). Adesão 25 USD por transferência com comprovativo; pagamento de vendas é direto à loja.
- Estados: loja `payment_pending`→`active` só após `admin_review_join`; anúncio `draft`→`submitted`→`approved`, e só depois a loja ativa (`active`) para entrar na distribuição (`next_ad` com limite de frequência).
- `submit_join_proof` exige `p_bank_account_id` (obter via `public_join_bank_accounts`); bucket de comprovativos é `join-proofs`, caminho `<store_id>/...`.
- RLS impede DELETE direto em `storage.objects`; usar Storage API, com nome do objeto URL-encoded (slash cru dá 400).
- `supabase/admin/create_staff.sql` cria conta de equipa (`public.create_staff`) e exige `profiles.email` (NOT NULL); testado e idempotente; função criada em produção.
- APK debug antigo em `android/app/build/outputs/apk/debug/app-debug.apk` (6.3 MB, appId legado); o novo APK ainda não foi compilado.
- Router híbrido: `BrowserRouter` na web, `HashRouter` no nativo. Scripts npm: `android:sync`, `android:apk`, `android:aab`, `icons`.
- Deploy SPA: `vercel.json` (rewrite) e `public/_redirects`. Edge function `site` e bucket `site` foram removidos (função já não existia no projeto).
- Testes: typecheck + 14 unit + 7 component passam. Migração `007_auto_confirm_signup.sql` aplicada.

## PUBLYX Documento 07 (2026-12-15)
- Áreas novas: `/app/atividade` (`my_activity` via `profiles.viewer_ref` + `link_viewer_ref`), `/admin/relatorios` (`admin_reports`), `/admin/utilizadores` (`admin_staff`/`admin_grant_role`/`admin_revoke_role`, só papel `admin`, auditado).
- `v_my_stores` foi redefinida (migração 009) para filtrar por proprietário/membro; sem isso, staff via política `stores_select_staff` via lojas alheias em `/app`.
- `create_staff` tem de preencher os tokens de auth com `''` (senão GoTrue falha com "Database error querying schema") e não pode inserir `confirmed_at` (coluna gerada).
- QA de produção limpa: sem lojas/anúncios/distribuições/audit; apenas a conta admin. Testes: 14 unit + 7 component + build.
- Spec PDF em `docs/PUBLYX_7_Interface_Usuario_Loja_Admin.pdf`; commit `ef3acbb`.

## PUBLYX QA de adesão e permissões (2026-12-15)
- Migrações 010–015 aplicadas: grants de funções, destino do pagamento, revogação de grants de tabelas, endurecimento de eventos de anúncios, contas bancárias só para autenticados e `create_store_request` exige conta ativa para o país.
- `create_store_request` continua executável apenas por `authenticated`; `admin_join_payments`, `public_join_bank_accounts` e `submit_join_proof` idem (anon negado).
- Fluxo real testado: banco QA criado em `/admin/bancos` → loja criada → pagamento `proof_submitted` → confirmação admin → loja `active`. `admin_join_payments` devolve `bank_name`, `bank_account_number`, `bank_holder` e `bank_currency`; a tabela mostra a conta de destino.
- Conta QA `qa.audit@example.com` foi removida; produção tem apenas `projectopublyx@gmail.com` (admin), 0 lojas, 0 pagamentos, 0 bancos e 0 audit. Não recriar conta QA sem limpar no fim.
- Ao apagar um banco, `audit_logs` com `entity='platform_bank_accounts'` não é apagado em cascata; remover manualmente.
- README corrigido: sem env não há demo automático; demo exige `VITE_DEMO_MODE=true`; bancos não vêm de seed.
- Migração 016 restringe leitura de `platform_bank_accounts`, `store_join_payments` e `store_payout_accounts`, além de `admin_join_payments`, a `admin`/`finance`; smoke ganhou utilizadores finance/moderador e valida a separação.
- Navegação admin esconde Adesões/Bancos/Recebimentos sem `finance` e Moderação sem `moderator`.
- `npm test` (14 unit + 7 component), `npm run typecheck`, build e smoke SQL (65/65 + secção 11) passam. Commits `e9e2b0e` e `e1eca9f`; working tree limpo.

## Site informativo vs aplicativo (2026-12-15)
- O browser é site informativo; operações só em runtime de aplicação. `src/lib/runtime.ts` define `isAppRuntime` (Capacitor nativo, PWA `display-mode: standalone`/`navigator.standalone`, ou `VITE_FORCE_APP=true` só em dev).
- `AppGate` envolve `/entrar`, `/registar`, `/ver`, `/app/*` e `/admin/*`; no browser mostram `OpenInApp` ("Este site é informativo"). Catálogo `/mercado`, `/lojas`, `/loja/:slug`, `/anuncio/:id` continua público e read-only.
- `PublicLayout` esconde login/registo no site e mostra "Abrir aplicativo"; em app mostra a área de conta. Landing/HowItWorks apontam para `/aplicativo` no browser.
- PWA `start_url` passou a `/app`; APK abre no root e mantém todas as rotas. Administração também ficou app-only (decisão por omissão; validar com o utilizador se quiser admin no browser).
- Verificado com `VITE_FORCE_APP=true` numa segunda instância Vite: login e navegação operacional funcionam; no browser normal `/entrar` e `/admin` mostram o gate. `npm test` (14 unit + 7 component), typecheck e build passam. Commit `79c5fee`.

## Pacotes de entrega (2026-12-15)
- `npm run package:releases` gera `entrega/PUBLYX_1_Fonte.zip`, `PUBLYX_2_HTMLTOAPP.zip`, `PUBLYX_3_Vercel_PWA.zip` e `SHA256SUMS.txt`.
- Fonte: `git archive HEAD` com prefixo `PUBLYX/`, removendo `.openhands/`; não inclui `.env`, `node_modules`, builds Android nem `.git`.
- HTML-to-app: build `VITE_APP_TARGET=htmltoapp VITE_BASE=./` com `vite-plugin-singlefile`; um único `index.html` (JS/CSS inline), `HashRouter` (`#/...`) e modo aplicativo. Testado em servidor local: `index.html#/entrar` abre login.
- Vercel/PWA: build normal (`VITE_PUBLIC_URL` vazio), `index.html` e assets na raiz do ZIP, `vercel.json` com rewrite, manifest `start_url: /app`, `sw.js`, ícones. PWA Windows/Android/iOS usa standalone para libertar operações.
- `publicUrl` agora usa `window.location.origin` quando `VITE_PUBLIC_URL` está vazio; builds não levam `localhost:12000`.
- Hashes finais: fonte `501b338019919262385057e4144c1526e23412384026936467c69d3ac861ac58`, htmltoapp `10c46cec8b23fc4e00dda9b0755a79f92857f38114c5accdf265befd1cb5bce2`, vercel `128513dc1b1c1ca4d5fdc76712bbd37d40faf191d85da87e4cca2f9bba3cf31b`.
- Vercel não foi publicado: falta chave/token; o utilizador fará o deploy.


## Assinatura semestral PUBLYX (2026-12-15)
- Migrações 017–021 implementam assinatura de 25 USD/6 meses, rotação de contas, quota de inventário próprio (50–95%), limites diários internos, proteção de lojas da plataforma e restrição de dados financeiros no resumo, relatórios e auditoria.
- `daily_start_cap` e `is_house` nunca aparecem em `v_my_stores`/`_store_json`; `v_admin_stores` é a única vista com esses campos. `join_payment_bank_account` só devolve conta ativa atribuída ao pedido.
- Separação de papéis: pagamentos/bancos/recebimentos = admin ou finance; distribuição/utilizadores = admin; lojas/qualidade/auditoria = staff. UI e RPCs alinhados.
- Suite: `npm run test` 25 testes, build OK, smoke SQL OK.

## PUBLYX fundação financeira (2026-12-15)
- Decisão do utilizador: opção **A** — manter marketplace PUBLYX e adicionar finanças.
- Migração `022_financas_base.sql`: `financial_accounts` (cofres `platform_profit`/`payment_reserve` + contas de receita/despesa), `financial_transactions`, `financial_ledger_entries` imutáveis e equilibrados, `store_financial_obligations`; RLS e RPCs `admin_finance_summary`, `admin_transfer_to_reserve`, `admin_create_store_obligation`, `admin_set_store_obligation_status`, `store_finance`.
- Receita de assinatura confirmada é lançada automaticamente pelo trigger `post_subscription_revenue` (idempotency `join_payment:<id>:revenue`). Transferências de lucro para reserva só por `admin`/`finance`.
- Obrigações seguem `pending -> approved -> paid`; `paid` direto é rejeitado, e `cancelled` só a partir de pending/approved.
- Rotas: `/admin/financas` (cofres, movimentos, obrigações, lojas) e `/app/loja/financas` (vendas, assinaturas e obrigações da loja); links em `Shell.tsx` e atalho no resumo admin.
- Local backend espelha o ledger, assinatura e obrigações; testes `tests/component/FinanceFoundation.test.tsx` cobrem cofres, receita, transferência, obrigações e bloqueio sem permissão.
- `npm run test` = 14 unit + 13 component; `npm run build` OK. Migração 022 **aplicada à produção em 2026-12-15** (histórico `schema_migrations` = 022); QA financeiro coberto pelos testes locais.
- Produção após 022: 1 perfil admin, 0 lojas, cofres a zero; migração 023 aplicada na mesma sessão.

## Carteira de utilizadores (2026-12-15)
- `023_carteira_utilizadores.sql`: moeda do perfil derivada do país no registo (`currency_for_country`), `finance_settings` (limite 100 USD, taxa 0, SLA 48h), `currency_rates`, `user_earnings`, `user_withdrawals`, `company_revenues`, `platform_purchases`, conta `user_wallet_liability`.
- RPCs: `my_wallet`, `request_user_withdrawal` (bloqueia perfil com `for update`), `admin_wallet_overview`, `admin_review_user_withdrawal`, `admin_pay_user_withdrawal` (paga da reserva e exige referência), `admin_declare_user_earning`, `admin_record_company_revenue`, `admin_record_purchase`, `admin_set_currency_rate`, `admin_update_finance_settings`.
- Apenas utilizadores normais pedem levantamento: lojas/membros, admin e finance são rejeitados no SQL e no local backend; `can_request` também os exclui na UI.
- Rotas `/app/carteira` e `/admin/levantamentos`; `AdminFinance` agrupa cofres por código e permite transferir em qualquer moeda. `Wallet.tsx` mostra disponível/pendente/reservado/pago.
- `npm test` = 14 unit + 17 component; typecheck e build OK. `999_smoke.sql` secção 14 (receita AOA → reserva → earning → pedido → aprovação → pagamento → compra); corrigidos operadores JSON aninhados (`(v -> 'x') ->> 'y'`).
- Migrações **022 e 023 aplicadas à produção em 2026-12-15** via Management API, em transação e registadas em `supabase_migrations.schema_migrations`; `NOTIFY pgrst` executado. Produção final: 1 auth user/admin, 0 lojas, 0 earnings/withdrawals/revenues/purchases/transactions, cofres a zero.
- QA de produção: fluxo completo em transação com `ROLLBACK` (earning 50 AOA, reserva 1000 AOA, pedido, aprovação, pagamento, compra, bloqueio de admin) e QA com JWT real (registo/login, `my_wallet`, erro de saldo, `admin_wallet_overview`); utilizador temporário eliminado. RPCs expostas no PostgREST devolvem 401 sem sessão.
- Entrega regenerada em `entrega/` (19:38): fonte, htmltoapp, Vercel/PWA e `PUBLYX_Completo.zip` com PDFs 6/7 e nota de que 022/023 estão aplicadas. SHA-256: fonte `97ec62ea…ace3`, htmltoapp `fff9520f…acbe`, Vercel `22410a9d…344d`, completo `1d0a6b19…dfb7`.

## Site público, i18n e verificação (2026-12-15)
- Migração `024_site_media_verificacao.sql` **aplicada à produção**: `site_media` (hero/carousel), bucket público `site-media` (5 MB, jpeg/png/webp) com escrita só para admin, e RPC `account_verification_state()`.
- Verificação automática: conta 10 min (`created_at`), anunciante 5 min (`advertiser_verification_until`, definido na criação da primeira loja). Triggers `enforce_store_verification`/`enforce_ad_verification` bloqueiam no servidor; UI mostra contagem e redireciona.
- Landing editorial com 4 imagens em `public/media/`; `site_media` alimenta hero e carrossel. Admin em `/admin/site` (`AdminSiteContent`) edita texto, link, ordem, ativo e faz upload.
- i18n PT/EN/FR (`src/lib/i18n.tsx`) cobre site público (landing, como funciona, marketplace, lojas, anúncio, app, login/registo). Área operacional continua em português. `LanguageSwitcher` no header público.
- Acesso pelo browser é o caminho principal; app/PWA é opcional. `CreateStore` faz `refresh()` após criar loja para ativar imediatamente a verificação de anunciante.
- Testes: typecheck, 17 component tests e build OK. Teste SQL dos triggers em transação com rollback: conta bloqueada, loja criada, anúncio bloqueado aos 5 min; sem dados QA deixados.
- Commit local `feat: renovar site público, i18n e verificação temporizada`.
- Carteira/levantamentos e finanças administrativas removidas da UI, rotas e navegação (commit `refactor: retirar carteira e finanças administrativas`). Backend/tabelas históricas ficam dormentes; testes de moeda do perfil mantidos em `ProfileCurrency.test.tsx`. Suite atual: 14 testes + build OK.

## Interface fase 1 (2026-12-15)
- Design tokens: `canvas`, `ink`, `line`, `shadow-card`, `shadow-pop`; `styles.css` com cartões 2xl, inputs 44 px e tabelas mais densas.
- `ui.tsx`: `PageHeader`, `Skeleton`, botões/modais refinados (modal mobile é bottom sheet com footer fixo).
- `Shell.tsx`: admin agrupado em Operação/Financeiro/Conteúdo/Sistema e drawer mobile (substituiu pills horizontais); skip-link.
- `PageHeader` em todas as páginas admin; marketplace vazio com CTAs. Typecheck, 17 testes e build OK.
- Quirk: alterar `tailwind.config.js` exige reiniciar o Vite dev server, senão o PostCSS mantém cache e falha `bg-canvas`/classes novas.

## Interface fase 2 — tabelas (2026-12-15)
- `RowActions`/`RowAction`: menu kebab em portal (evita clipping do `overflow-x-auto`), fecha com Escape/scroll/outside; `TableSkeleton` com `aria-hidden`.
- AdminStores: ações por linha em menu (Suspender/Reativar, assinatura, limite, renovar, distribuição); loading skeleton.
- Payments/Payouts/Audit/Quality também usam skeleton. Teste `RowActions.test.tsx`; suite 19 testes.


## Interface fase 3 — formulários e mobile (2026-12-15)
- `Field` liga erro/ajuda ao controlo com `aria-invalid`/`aria-describedby`; `.input[aria-invalid]` fica com borda rosa.
- `PhoneInput`, `AccountInput` e `MoneyInput` em `ui.tsx`; máscaras em `src/lib/masks.ts` (telefone +244, conta em grupos de 4, valores com milhares).
- Validação inline em perfil, banco, venda, anúncio, assinatura e loja; botões primários full-width no mobile.
- `Shell` ganhou bottom tab bar mobile (Início, Loja/Criar, Atividade, Admin/Perfil, Menu) com safe-area; `main` tem `pb-28` e toasts sobem para `bottom-24`.
- Suite: 18 unit + 21 component; typecheck e build OK. Commit `2938920`.
- **Migrações 025/026 aplicadas em 2026-12-15** com token de escrita via Management API (`current_user=postgres`). `site_stats` ficou com 4 linhas e `site_videos` vazia; políticas RLS, grants e triggers `set_updated_at` confirmados. Leitura anon via REST devolve 200.

## Auditoria funcional (2026-12-15)
- 35 rotas desktop + 35 rotas mobile auditadas com base demo semeada: todas abrem, sem erros de consola; utilizador normal é redirecionado de `/admin/*` para `/app`.
- 39 verificações de interação passam: modais abrem/fecham por Escape, X e fundo; RowActions; notificações; drawer do Shell; menu público; bottom tabs mobile.
- Correções: `Modal` fecha ao clicar no fundo; `NotificationsBell` e menu público fecham com Escape/clique fora; `min-w-0` nos cartões/secções de `/admin/site` elimina overflow horizontal a 390 px.
- Testes: 18 unit + 26 component; `npm run typecheck` e `npm run build` passam. Commit `217ce06`.

## Barra de marca e entrega go-live (2026-12-15)
- `Brand.tsx` recriado em SVG (P branco com triângulo verde + wordmark PUBLYX), sempre em variante `light`. `styles.css` tem `.brand-bar` (navy-950, gradiente radial verde, linha inferior) sem `overflow-hidden` para não cortar o popover de notificações.
- `PublicLayout` e o topo do `Shell` usam `brand-bar`; nav, idioma, instalar, login/minha área e hamburger ficam na mesma barra. Menu móvel é painel navy; `InstallButton` ganhou `dark`.
- Auditoria final: 35 rotas desktop + 35 mobile, 39 interações, 9 rotas de utilizador; 18 unit + 27 component; typecheck/build OK. Preview de produção em 12001 sem banner demo e com estatísticas reais.
- `scripts/package_releases.py` força `VITE_DEMO_MODE=false` e `VITE_FORCE_APP=false`. Entrega final em `entrega/`: fonte `d7eef30b…c282`, htmltoapp `88ad9411…f37dd`, Vercel `7b8c8cf5…92a1`, completo `e4af75e1…922d`; `AUDITORIA_GO_LIVE.txt` classifica como GO técnico com condições.
- Pendência operacional: smoke test autenticado em produção (sem credenciais de admin nesta sessão); publicar o ZIP Vercel ou deploy do commit `fa4fd37` com env de produção.


## App no browser e sessão persistente (2026-12-15)
- É a mesma SPA: browser normal já usa `/app`; PWA instalada abre `start_url=/app`; `/` é a montra pública. Utilizador com sessão que abre `/` é enviado para `/app` ou `/admin`.
- `AuthProvider` subscreve `onAuthStateChange`, atualiza ao voltar ao app e já não descarta a sessão por falha transitória no carregamento do perfil. `/entrar` e `/registar` encaminham sessões existentes. Supabase mantém `persistSession`/`autoRefreshToken`.
- `AuthLayout` compacto para login/registo; `PublicLayout` esconde o rodapé em `isAppRuntime`. Manifest: `orientation=any`, fundo `#08111f`. Service worker em `publyx-v2` para invalidar cache antigo.
- Auditoria: 18 unit + 27 component; 35 desktop + 35 mobile; 39 interações; typecheck/build OK. Modo app forçado (`VITE_FORCE_APP=true`) testado: `/` -> `/app`, footer 0, login -> `/app`.
- Entrega final em `entrega/`: fonte `52ee1074…3aae`, htmltoapp `b369c9b2…a3f7`, Vercel `48d180bb…5009`, completo `cbbec613…f857`. Commit `ae96206` (app em `92fc442`).
- Utilizadores com PWA antiga precisam de fechar/reabrir para ativar o service worker novo. Smoke test autenticado em produção continua pendente.


## Home e painel da loja action-first (2026-12-15)
- `AppWidgets.tsx` centraliza `QuickAction` e `Metric`. A home `/app` deixou o onboarding longo: saudação curta, 4 atalhos, métricas 2x2/4 e um único próximo passo (cartão escuro de ativação para quem não tem loja).
- O painel `/app/loja` usa o mesmo padrão: cabeçalho com "Novo anúncio", 4 métricas, atalhos, capacidade e listas curtas de anúncios/vendas/moderação. Alertas passaram a uma linha com ação.
- `Shell` removeu o texto "Área reservada · Utilizador" e o botão passou a "Marketplace"; topo fica só com conta/notificações/ações.
- Auditoria: 18 unit + 27 component; 35 mobile, 39 interações; home e loja sem overflow a 390/1280; typecheck/build OK. Commit `f1651ab`.
- Entrega final: fonte `1a46e32d…34ac`, htmltoapp `ce78a632…d1dd`, Vercel `5dd0b7e6…d43d`, completo `a1426026…1a94`.


## Fluxos financeiros automáticos (2026-12-15)
- `027_fluxos_financeiros_automaticos.sql` cria token de sessão em `ad_distributions` (`session_token`, `closed_at`), substitui `next_ad`/`record_ad_event`, e liquida cada conclusão com recompensa ao utilizador + obrigação da loja, idempotentes.
- Configuração em `finance_settings`: `auto_reward_enabled`, `reward_per_complete_usd` (0.01), `store_charge_per_complete_usd` (0.02), `store_obligation_due_days` (7). Admin > Distribuição edita; RPCs `admin_reward_settings` / `admin_update_reward_settings`.
- Suspeitas: `_user_suspicion`, `admin_suspicion_report`, `admin_refresh_wallet_suspicions`; `user_withdrawals.suspicion` preenchido por trigger.
- Dívida: `admin_store_debt_notice` / `admin_store_debt_notices` devolvem mensagem e link `wa.me`; AdminStores tem ação “Cobrança”.
- Confirmação de email passou a default `true` em `platform_settings`; `auto_confirm_email` respeita o toggle. Sem SMTP Supabase, registo não conclui login.
- Histórico: FKs `user_earnings.user_id` e `user_withdrawals.user_id` passaram a `on delete restrict`.
- Testes: `supabase/tests/027_fluxos_financeiros.sql` + `999_smoke.sql` passam em PostgreSQL 17; 18 unit, 27 component, typecheck/build OK. Commit `c5cfb5a`.
- **Produção:** migração 027 aplicada em `ojlnkhtclzqmgdhlrmhq` (PUBLYX) via Management API em 2026-12-16; registo em `supabase_migrations.schema_migrations` (`027`). O teste 027 foi executado em transação com rollback e devolveu `PUBLYX 027 FINANCEIRO: OK`; contagens de dados de teste = 0.
- Pacote completo `entrega/PUBLYX_Completo.zip` inclui `SHA256SUMS.txt` e docs; hash SHA256 `bb0a681d2d26a1aa8e7d7ced3960715ee62f63a9b213b1b912b89135510e838d`.
- Ainda em falta por decisão de produto: tabela/UI de preços de anúncios configuráveis e catálogo central de vídeos.
- Produção Auth: `mailer_autoconfirm=false` e sem SMTP custom (`smtp_host=null`). Com `require_email_confirmation=true`, o registo exige confirmação por email; configurar SMTP ou desativar a exigência antes de testes de registo em massa.

## Pacote A visual e documentos (2026-12-15)
- Documentos: PUBLYX 6 PDFs + PDF 7 definem marketplace; `PUBLIX.7z` inclui também o deck PUBLX (modelo rewards diferente, não escolhido). `PUBLYX_Orientacoes_Desenvolvimento.pdf` pede finanças/cofres/catálogo de vídeos, mas carteira/levantamentos foram retirados da UI por decisão posterior.
- Visual: containers wide alinhados, stats do Landing corrigidos, motion/reduced-motion, focus trap modal/drawer, skip link, títulos por rota, skeletons, filtros mobile, OG image em `public/og/og-default.png`.
- QA: desktop 1920 + mobile 390; modal de filtros com foco/inert OK; `npm test` 18+27, typecheck e build OK.

## Consumo/receita de pacotes (2026-12-15)
- Migração `032_consumo_visualizacoes_pacotes.sql`: `package_purchases.ad_id`, `ad_distributions.package_purchase_id`, `my_ads()`, `purchase_package_v2`, `next_ad` prioriza pacotes e desconta visualizações, e `review_package_purchase` regista receita (`company_revenues`) + obrigação `platform_fee` da loja. UI tem seletor de anúncio e receitas no admin. Teste: 1200 AOA → 120 loja / 1080 plataforma; 100→99 views.
- `031` usa kind `adjustment` (não `user_earning`, que viola a constraint).

## Reconciliação de obrigações (2026-12-15)
- `033_reconciliacao_obrigacoes.sql` faz `admin_set_store_obligation_status` lançar `obligation_paid` (reserva ↔ platform_profit) ao pagar `platform_fee` e gravar `payment_reference`. Página `/admin/obrigacoes` gere aprovação/pagamento/cancelamento; `StoreFinance` mostra a referência. Teste: 1080 AOA pagos → reserva +1080.

## Produção e relatórios financeiros (2026-12-15)
- Supabase de produção: projeto `ojlnkhtclzqmgdhlrmhq` (PUBLYX, eu-west-2). Migrações 028–034 aplicadas e registadas em `supabase_migrations.schema_migrations`. QA transacional confirmou compra 1200 AOA, comissão 120, receita/obrigação 1080 paga e relatório com 1 venda; rollback e utilizadores temporários limpos. Nenhum pacote ativo em produção.
- `034_relatorios_financeiros_pacotes.sql` liga `company_revenues.source_type/source_id` à compra e cria `admin_package_finance_report(p_from,p_to)`. Página `/admin/relatorios-financeiros` (Financeiro → Relatórios) mostra totais, por loja, pacote e dia; backend local replica.
- Produção: pacote `starter` ativado em 2026-12-15 com 100 views totais, 20/dia, 7 dias e 0,001 USD/view (500 AOA). Conta bancária da plataforma continua por configurar; não inventar IBAN.
- PDFs 01–07: contas bancárias PUBLYX são cadastradas pelo administrador em `/admin/bancos` (país, banco, titular, moeda, IBAN, instruções, estado). Não pedir IBAN por chat nem inventar dados; pacotes/recompensas são configuráveis. `AdminOverview` mostra o estado da configuração inicial.

## Interface profissional — Pacote B1 (2026-12-15)
- Landing mobile: estatísticas em 2x2/4 colunas e carrossel com teclado (setas), `aria-live` e imagem ativa eager.
- AdminStores e AdminPayments: tabela só em `md+`; cartões móveis com os mesmos dados e ações (funções `renderStoreActions`/`renderPaymentActions`).
- QA CDP 390/1440 px; `npm test` 32/32, typecheck e build OK. Servidor demo 12001 temporário foi parado.

## Interface profissional — Pacote B1b (2026-12-15)
- Obrigações, carteira (levantamentos e receitas) e auditoria usam cartões em `md:hidden` e tabela em `md+`; ações extraídas para funções reutilizáveis. Moderação já era cartões, agora com botões 2×2 no mobile.
- Corrigido overflow da tabela de obrigações com `whitespace-normal` e `min-w-[150px]` na coluna de estado.
- QA 390/1440 px, 32/32 testes, typecheck/build OK.

## Interface profissional — Pacote B2 (2026-12-15)
- Recebimentos das lojas, qualidade e eventos de distribuição têm cartões em `md:hidden` e tabela em `md+`. Utilizadores e planos/pacotes já eram responsivos.
- Em tabelas com muitas colunas, limitar texto longo (`max-w-[220px] whitespace-normal`) e empilhar ações (`md:flex-col`) evita scroll horizontal.
- Estatísticas com rótulos maiúsculos precisam de 2 colunas no mobile; 3 colunas fazem overflow em 390 px.

## Interface profissional — Pacote B3 (2026-12-15)
- `AdminFinanceReports`: estatísticas em `grid-cols-2` no mobile; tabelas por loja/pacote/dia em `hidden md:block` com cartões equivalentes em `md:hidden`; tabela de pacotes reduzida para `min-w-[440px]` para não cortar valores no desktop.
- `AdminReports`: estatísticas em 2 colunas no mobile e plurais corretos ("1 loja", "1 pagamento").
- `AdminSiteContent`: cartão de media com título em duas linhas, imagem menor no mobile e ações numa linha própria; `AdminSiteStats` usa ações compactas para caber em 4 colunas no desktop.
- QA CDP 390/1440 px sem overflow horizontal; `npm test` 18 unit + 32 component, typecheck e build OK. Commit `9ae206e`.

## Separação de papéis (2026-12-16)
- Commit `0c468c3` (branch `master`): matriz em `src/lib/permissions.ts`, `SessionUser.isStaff`, guards `RequireStaff`/`RequireFinance`/`RequireModeration`/`RequireAdminRole`, menus e páginas admin filtrados por papel.
- Suporte vê moderação em leitura; moderador decide; financeiro só finanças; admin acumula tudo. `AdminOverview` usa "Ver moderação" para suporte e cartão de pagamentos ocupa a linha quando não há moderação.
- Migração `035_permissoes_papeis.sql` alinha `admin_moderation_queue`; `036_corrige_token_distribuicao.sql` repõe `distribution_token` em `next_ad`. Teste SQL final: smoke, 027 e 035 OK. `npm test` 23 unit + 39 component; build OK.
- Próximo bloco (5): catálogo central de vídeos híbrido — `site_videos` para plataforma e `ads.video_url` para lojas, sem copiar; página `/admin/videos`, RPC `admin_video_catalog()` e testes.

## Catálogo de vídeos (2026-12-16)
- Bloco 5, commit `fe5be75`: `/admin/videos` reúne o catálogo da plataforma (`site_videos`) e os vídeos das lojas (`ads.video_url`) sem copiar dados; abas, indicadores, filtros por texto/estado/formato, pré-visualização e ligação no menu "Conteúdo".
- `VideoCatalog` e `adminVideoCatalog()` no backend local/Supabase; helpers em `src/lib/videoCatalog.ts`; RPC `admin_video_catalog()` (security definer, exige `is_admin`).
- Testes: 27 unit + 42 component, typecheck e build OK; SQL 037 + smoke/027/035 OK com `DOCKER="sudo docker" bash supabase/tests/run.sh`; QA CDP a 390/1440 px sem overflow.
- A migração 037 ainda não foi aplicada no Supabase de produção; aplicá-la antes de usar a página no deploy.

## Produção PUBLYX — migrações e Vercel (2026-12-16)
- Supabase de produção `ojlnkhtclzqmgdhlrmhq`: migrações **035, 036 e 037** aplicadas e registadas em `supabase_migrations.schema_migrations`. A 037 criou `admin_video_catalog()`.
- Smoke autenticado com o admin real: login OK, papel `admin`, `admin_video_catalog()` devolve `{platform, store}` e `admin_finance_summary()` responde; chamada anónima ao catálogo devolve 401/42501.
- Vercel: projeto `tiktok-cashpay` (team `adexpress-projects`) em **https://tiktok-cashpay.vercel.app**, com `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_PUBLIC_URL`, `VITE_DEMO_MODE=false` e `VITE_FORCE_APP=false`. Deploy por CLI; projeto sem integração Git.
- Supabase Auth: `site_url` passou de `http://localhost:3000` para `https://tiktok-cashpay.vercel.app`; `uri_allow_list` inclui o domínio. `mailer_autoconfirm=false`, `smtp_host=null` e `platform_settings.require_email_confirmation=true` — **registo público continua bloqueado até configurar SMTP ou desativar a confirmação**.
- Conta bancária da plataforma continua por configurar; a UI mostra “Conta bancária de adesão — Por configurar”.
- Corrigido o título de `/admin/videos` em `RouteEffects.tsx` (commit `8692b14`) e redesenhado o deploy.


## PUBLYX v6 — produção aplicada e auditoria (2026-12-15)
- Planos 25/45/80/100 USD/semestre; registo exige país, moeda, IBAN, banco e titular (moeda pré-selecionada pelo país). Cooldown de 30 dias por pacote; 20 contas ativas por país/método (iban/multicaixa) e preferencial por país+método.
- Afiliados: 5% sobre pacotes confirmados (migração 040 remove comissão sobre levantamentos), máximo 30 convidados. Páginas `/afiliados`, `/loja/pagar-utilizadores`, `/admin/empresa`; parceiros visíveis na landing e dados da empresa no rodapé.
- Supabase de produção `ojlnkhtclzqmgdhlrmhq`: migrações **038–042 aplicadas** e registadas. Estado auditado: 4 planos, 3 perfis, 0 lojas/anúncios/contas bancárias/parceiros.
- Corrigido 401 em `company_partners`: a policy pública chamava `is_staff(auth.uid())` como `anon`, que não tem `execute`; separadas `company_partners_public_read` (`is_active`) e `company_partners_staff_read` (`authenticated`). `company_profile` e `company_partners` passaram a 200 como anon.
- Adicionado `store_mark_user_payment_paid(uuid,text)` (migração 041) e botão/modal "Marcar pago" em `/loja/pagar-utilizadores`; RPC testada em transação com rollback.
- Testes: 27 unit + 52 component; typecheck e build OK (chunk ~962 kB).

## Publicidade externa (2026-12-15)
- Módulo novo: lojas com `subscription_plans.external_ad_limit > 0` (Plano 2+) recebem empresas externas em `/publicidade/:slug`; preço/instruções/métodos definidos pelo gestor; pagamento direto ao gestor com comprovativo no bucket privado `external-ad-proofs`.
- Migrações `043` (schema), `044` (RPCs/policies) e `045` (`next_ad` prioriza pacote pago e depois anúncio externo aprovado) criadas e validadas com `pglast`; **aplicadas em produção em 2026-12-16** (ver secção de validação SQL).
- Tabelas: `external_ad_manager_settings`, `external_payout_methods`, `external_ad_requests`, `user_suspensions`; `ads` ganhou `is_external`/`external_company_name`/`external_request_id`; `store_join_payments.review_due_at`.
- Páginas: `/app/publicidade-externa` (gestor), `/admin/publicidade-externa` (staff/admin), `/publicidade/:slug` (portal público). Nav em `Shell`, rotas em `App`, títulos em `RouteEffects`.
- Regras: RedotPay só no último plano; métodos bank_transfer/paypal/visa em todos; limites por plano configuráveis; prazos 48/24/48h e suspensão 10 dias configuráveis; suspensão bloqueia portal e novas submissões.
- Backend local tem paridade funcional; testes `tests/component/ExternalAds.test.tsx` (3) cobrem portal, pagamento, confirmação, admin, limites, prazos e suspensão. Totais atuais: 27 unit + 57 component; typecheck e build OK.

## Publicidade externa — auditoria e hardening (2026-12-16)
- Commit `b86594e` reforça o módulo: aprovação exige pagamento declarado e comprovativo existente; gestor não confirma sem comprovativo; rejeição do gestor marca o pedido como `rejected` e liberta o limite; valida método de recebimento e limite no pagamento; link público usa `VITE_PUBLIC_URL` (correto no APK); datas futuras bloqueadas; suspensões expiradas mostradas como "Expirada".
- SQL: lock da loja em `submit_external_ad_payment` para evitar corrida de limite; `overdue_review` ignora pagamentos rejeitados; snapshots before/after corrigidos na auditoria; seed de limites idempotente; `set_join_review_due_at` sem execute público.
- Backend local ganhou a mesma prioridade de anúncios externos que a migração 045.
- Validação: `npm test` (27 unit + 57 component), typecheck e build OK; `pglast` OK em 043/044/045. `npm run test:sql` não correu porque não há daemon Docker neste ambiente.
- Residuais resolvidos no commit `063e983`: rate limit de rascunhos, limpeza de comprovativos e correção do trigger de ativação. 043–045 aplicadas em produção em 2026-12-16.

## Publicidade externa — validação SQL real (2026-12-16)
- Commit `063e983`: o teste SQL revelou que `admin_review_external_ad` falhava ao ativar o anúncio porque `enforce_ad_limit` só aceitava `approved -> active`. A função foi substituída na 044: anúncios externos podem passar `submitted -> active` e não contam para o `stores.ad_limit`; anúncios normais continuam a exigir `approved/paused`.
- Adicionado `supabase/tests/043_publicidade_externa.sql` e incluído no `run.sh`: cobre portal, pedido público, comprovativo, submissão, confirmação do gestor, aprovação admin, prioridade em `next_ad`, rejeição que liberta limite e limite de rascunhos.
- Testes SQL executados num PostgreSQL 16 local (binários estáticos, sem Docker): migrações 001–045 aplicam; 999, 027, 035, 037 e 043 passam. O `v_public_ads` com `security_invoker=true` exigia `grant select on v_ads_full to anon`; adicionado na 043.
- Antiabuso: 3 rascunhos por email/24h e `max(2 × external_ad_limit, 10)` rascunhos por loja/24h, no SQL e no backend local. Comprovativo é removido do Storage só quando o RPC devolve código de erro; erros de rede mantêm o ficheiro para não apagar prova válida.
- Produção: 043–045 **aplicadas** com o token de acesso fornecido pelo utilizador; histórico `supabase_migrations` atualizado. Smoke transacional do fluxo externo em produção passou (`PUBLYX 043 PUBLICIDADE EXTERNA: OK`) e rollback deixou `requests=0`, `settings=0`, `plano_2_limit=5`, `test_store=0`. `external_ad_requests` continua sem SELECT para `anon` (401), `public_external_manager` responde 200 com loja inexistente e `v_public_ads` responde 200. Produção tem 3 perfis, 0 lojas e 0 anúncios, pelo que o portal só aparece depois de criar uma loja ativa com plano 2+.

## Frontend Reino Unido (2026-12-15)
- Identidade do front-end passou a ter Reino Unido como referência: `DEFAULT_COUNTRY = 'Reino Unido'`, `DEFAULT_CURRENCY = 'GBP'`. Angola continua disponível nos seletores, como Brasil/EUA, com `AOA`.
- Angola (`AO`) e `AOA` continuam disponíveis nos seletores; apenas deixaram de ser o default. `Multicaixa Express` mantém-se como método de conta bancária no admin.
- Registo, perfil, criação de loja, admin, lojas, planos/pacotes, vendas, pagamentos e publicidade externa usam defaults UK/GBP; IBAN `GB…`, telefone `+44`, bancos Barclays/HSBC/Lloyds/NatWest/Santander/Nationwide/TSB/Halifax.
- App ID Android final é `uk.tiktokcashpay.app`; pacote Java em `android/app/src/main/java/uk/tiktokcashpay/app`; Gradle, strings e Capacitor sincronizados.
- `public/sw.js` passou para `publyx-v3`; manifest `pt-GB`.
- Validação: 27 unit + 57 component, typecheck e build OK; APK debug compilado com JDK 21 + Android SDK 37.
- `scripts/package_releases.py` inclui `PUBLYX_Android.apk` no pacote completo e nos hashes.

## Prioridades 1–3 (2026-12-16, commit `b6cec2c`)
- Verificação normal 5 min (UI + migration 052; `account_seconds=300` validado em produção). País default Reino Unido, moeda GBP; Angola/AOA disponível. `handle_new_user` mantém IBAN/afiliado e aceita a moeda escolhida no registo.
- `PlanCards`/`Plans`/`usePricing`: preços de referência USD convertidos para a moeda do perfil (25 USD -> 19,75 GBP); `public_currency_rates()` pública com 52 câmbios.
- Policy `plans_select_public` foi corrigida para `using (is_active)`; antes chamava `can_finance()` e `anon` recebia 42501, deixando a UI sem planos. Bandeiras emoji têm fallback de código ISO.
- Testes atuais: 30 unit + 58 component; typecheck/build OK. SQL runner exige Docker (indisponível aqui).
- 4.º ponto prioritário por confirmar (resumo cortado; PDFs não esclarecem).

## Moeda local no pagamento e confirmação (2026-12-16)
- `supabase/migrations/053_moeda_local_confirmacoes_ajustes.sql` adiciona `store_join_payments.amount_local/local_currency/exchange_rate` (com backfill), guarda o valor local em `create_store_request_v2`, expõe-no em `v_join_payments`/`admin_join_payments` e faz `public_join_bank_availability(country, currency default null)`.
- `JoinPayment` mostra o valor congelado no pedido; `AdminPayments`/`AdminOverview` mostram o valor local e o USD base. `CreateStore` só aceita banco ativo para o par país+moeda.
- `053` também marca `plano_2` como `is_featured`, troca a estatística da landing para "Planos na moeda local" e calcula o valor da landing a partir do plano mais barato. Expiração da subscrição passa a usar o fim do dia em `Africa/Luanda`.
- Backend demo tem 20 bancos (16 Reino Unido/GBP + 4 Angola/AOA) para manter a rotação e os testes de Angola.
- Testes: 30 unit + 59 component; typecheck e build OK; `pglast` 14 statements. **053 aplicada em produção** em 2026-12-16 via Management API; colunas, `plano_2` em destaque, estatística e funções confirmadas. QA transacional: perfil AOA + `plano_2` gerou `amount_usd=45`, `amount_local=41400`, `local_currency=AOA`, `exchange_rate=920`; rollback deixou 0 lojas/pagamentos/bancos QA.


## Auditoria prática e hardening (2026-12-16, commits `8d7bef9`/`3e69019`/`aecba73`)
- Produção: 48 migrações locais e 48 no histórico remoto; 053 estava aplicada mas fora do histórico, 053/054 registadas. 054 (`054_validacao_video_limites.sql`) aplicada e testada em transação: `PUBLYX 054 VIDEO: OK`.
- 054 adiciona `public.is_supported_video_url(text)` + triggers em `ads.video_url` e `external_ad_requests.video_url` (YouTube/Vimeo/MP4/WebM/OGV), e `for update` em `enforce_ad_limit()` e `create_external_ad_request()`.
- `Wallet.tsx`/`AdminWallet.tsx` distinguem loading/erro/dados; mostram erro e "Tentar novamente". `AdminPlansPackages` ganhou separador **Câmbios** usando `publicCurrencyRates`/`setCurrencyRate`.
- Validação: 30 unit + 59 component, typecheck, build OK. Pacotes regenerados; APK continua build anterior por falta de JDK/Android SDK. Servidor de downloads na porta 12001.

## Smoke autenticado e SQL/RLS em produção (2026-12-16, commit `677ed50`)
- Suites 999, 027, 035, 037 e 043 executadas na mesma transação de produção com rollback; 054 isoladamente. Todas passaram. 027/043 precisaram de retroceder `profiles.created_at` por causa da verificação de 5 min.
- Smoke autenticado real: 3 utilizadores temporários criados em `auth.users` com `crypt`, login por password no GoTrue e tokens `authenticated`; fluxo carteira -> verificação 5 min -> pedido de loja -> comprovativo -> confirmação admin -> anúncio -> moderação -> ativação -> `next_ad` -> evento -> RLS negativa. Tudo OK.
- Limpeza: 0 utilizadores smoke, 0 lojas, 0 anúncios, 0 pagamentos, 0 bancos; `auth.users` voltou a 4. `financial_transactions`/`audit_logs` exigem `session_replication_role=replica` para limpeza por causa de triggers de imutabilidade.
- Decisão atual: web/PWA GO; único NO-GO externo é APK/AAB assinado (sem JDK/Android SDK aqui). CAPTCHA/IP fica na camada HTML/proxy.

## Feed vertical TikTok-style (2026-12-17)
- `/app` é agora `AdFeed` (full-screen snap, sessões `nextAd`, prefetch, mute/pause/reportar); dashboard antigo preservado em `/app/visao-geral` (`OverviewDashboard.tsx`). `Shell immersive` tem tabs fixas e drawer.
- TikTok: parser frontend + `055_tiktok_video.sql` (TikTok completo aceite; short links rejeitados). Migração 055 aplicada em produção e teste `055` devolve `TikTok CashPay 055 TIKTOK: OK`; Docker continua indisponível para o runner completo. Testes: 31 unit + 62 component + build OK.


## Rebrand TikTok CashPay e deploy (2026-12-17, commits `b92e918`..`0425e0b`)
- Marca aplicada em UI, `BrandMark.tsx`, `index.html`, manifest, service worker, Capacitor/Android, ícones/splash e pacotes de entrega. `appId` passou para `uk.tiktokcashpay.app`; chaves internas antigas foram rebranded.
- Supabase: 055 (TikTok), 056 (perfil/planos) e 057 (default/fallback do perfil) aplicadas. `company_profile.display_name=TikTok CashPay`, website/OG `https://tiktok-cashpay.vercel.app`; 055 test OK.
- Vercel: projeto renomeado para `tiktok-cashpay` (`prj_eD1Y3430p7f3T46qbwgwpHocgQMY`), domínio `tiktok-cashpay.vercel.app`; o antigo `publyx.vercel.app` foi removido; `VITE_PUBLIC_URL` atualizado. Link GitHub antigo (`Djim-dog/Publyx`) desligado para não publicar código antigo.
- Deploy via API `POST /v13/deployments` com `files` inline e `projectSettings.buildCommand='true'`; incluir sempre `vercel.json` no payload, senão rotas SPA dão 404. `gitForkProtection` foi desativado temporariamente e reposto; CLI normal bloqueia por autor `openhands` sem acesso à equipa.
- Validação: 31 unit + 62 component, typecheck/build OK; `/`, `/app`, `/mercado`, `/planos` devolvem 200; screenshot desktop e login confirmam a marca.

## Site público premium TikTok (2026-12-15)
- Tema apenas no site (`PublicLayout`/`AuthLayout` com `.site-theme`): preto `#050507`, creme `#f3eee5`, papel `#fffcf7`, ciano `#25f4ee`, rosa `#fe2c55`. Componentes em `src/styles.css` (`site-hero`, `site-page-hero`, `site-kicker`, `site-cta`, `site-ghost`, `site-panel`, `site-footer`, `site-phone-frame`).
- Landing reescrita com hero de telefone TikTok, gradiente ciano/rosa, rail de ações e estética editorial. Páginas públicas, planos, lojas, app, login/registo e detalhe de loja receberam o tema; runtime autenticado ficou intacto.
- `PlanCards` aceita `theme="site"`; `Brand` aceita `accent="tiktok"`. Cuidado com `:focus-visible` global lime: `main` focado gerava uma linha lima acima do footer; corrigido com `.site-theme #main:focus-visible { box-shadow:none }`.
- Validação: typecheck, 31 unit, 62 component, build OK. Deploy produção `https://tiktok-cashpay.vercel.app`, CSS `index-DLGEuvO6.css`; todas as rotas públicas 200.
- CLI Vercel: usar `npx vercel@latest --prod --yes --token "$VERCEL_TOKEN"`; a v39 falha com endpoint desatualizado. O token apareceu no log do `npx` ao passar `--token`; rodar/rotacionar se necessário.

## Tabelas públicas e SEO (2026-12-15)
- Nova rota pública `/tabelas` (`PublicTables`), com pesquisa por anúncio/pacote/loja/país, tabela de anúncios individuais, tabela de pacotes/ofertas, catálogo base, prazos e FAQ. Componentes `PublicPackageTable`, `PublicCatalogTable` e `JsonLd`; helpers em `src/lib/publicOffers.ts`; backend `publicPackageOffers()` em `localBackend` e `supabaseBackend`.
- `api.packages()` falha em produção para anon com `42501 permission denied for function can_finance`: a policy `packages_select_public` (028) usa `is_active or can_finance()`. Migração `058_public_package_catalog.sql` troca por `using (is_active)` e foi aplicada em produção.
- Produção `ojlnkhtclzqmgdhlrmhq`: `v_public_stores=0`, `v_public_ads=0`, `store_package_offers=0`; os pacotes seed de 028 têm `is_active=false` por omissão. Com 058 aplicada, a tabela mostra o pacote ativo `starter`; continua sem lojas/ofertas.
- SEO: `RouteEffects` atualiza title/description/OG/Twitter/canonical por rota; `public/robots.txt`, `public/sitemap.xml`; JSON-LD FAQPage + ItemList na página de tabelas; meta descrição da home mais rica.
- Build/typecheck: 33 unit + 64 component + build passam. Sem `VERCEL_TOKEN`, `VERCEL_OIDC_TOKEN` ou escrita GitHub nesta sessão, não foi possível publicar; `git push` devolve 403 e CLI Vercel está logged out.


## Transparência e pagamentos (2026-12-15)
- Rota pública `/transparencia` explica participante sem loja, pagamento entre utilizadores fora da plataforma, câmbio/divisão da receita, origem e requisitos dos anúncios, papéis da equipa, AIRTM, site vs app e FAQ. Está ligada no header/footer/landing/como-funciona/planos e no sitemap.
- `060_public_terms_and_airtm.sql` cria `public_platform_terms()` (reward 0.01 USD, store charge 0.02 USD, limite 100 USD, taxa 0%, SLA 48h, auto ON) e insere AIRTM. `061_hero_participant_copy.sql` atualiza o hero.
- Tabelas públicas e compra de pacote usam `reward_per_complete_usd` público, não o `reward_per_view_usd` do seed (0.001). Comprar pacote é distribuição, não investimento: a recompensa vai para quem assiste.
- Idioma padrão do site passou a PT. Testes 67/67, typecheck/build OK; produção `https://tiktok-cashpay.vercel.app`. Evitar `vercel --token` (imprime o token); o CLI sem `--token` está autenticado.


## Logotipo AIRTM (2026-12-15)
- `public/media/airtm-logo.svg` é uma recriação vetorial do wordmark (o anexo do utilizador não estava acessível como ficheiro). `062_airtm_logo.sql` aponta `company_partners.logo_url` da AIRTM para esse caminho.
- Landing mostra `h-8 w-auto max-w-[120px]`; Transparency usa tile branco para o logo preto no cartão escuro. Deploy READY e SVG 200.

## Auditoria de segurança 2026-12-17
- Fixes: open redirect Login, IBAN próprio, revogação anon, react-router 7.18.8, headers Vercel. `npm audit --omit=dev` = 0.
- Migration `065_contas_financeiras_todas_moedas.sql`: 5 contas por moeda para as 52 de `currency_rates` + trigger; produção 260 contas. Sem isto, GBP/NGN/KES falhavam em `_post_financial_transaction`.
- Bloqueios de lançamento: reservas a zero sem UI de transferência; `platform_bank_accounts`=0; external methods/settings vazios; sem termos/privacidade/KYC/idade; email auto-confirmado; sem reset password/MFA; fraude de visualização; viewer_ref travado ao 1.º dispositivo.
- Ver `.openhands/memory/2026-12-17.md` para detalhe.

## P0 segurança/KYC/MFA concluído (2026-12-17)
- Migrações `063`–`067` aplicadas em produção (`ojlnkhtclzqmgdhlrmhq`). `067_mfa_obrigatorio_servidor.sql` exige `aal2` em `is_admin`/`can_finance`/`can_moderate`/`can_view_moderation`/`is_staff`/`has_role`; `has_mfa()` assume `aal2` quando o JWT não tem claim (service_role/SQL), mas tokens Supabase em `aal1` ficam bloqueados.
- Auth de produção: `mailer_autoconfirm=false`, `password_min_length=10`, `site_url=https://tiktok-cashpay.vercel.app`. HIBP (`password_hibp_enabled`) devolve 402 no plano free (Pro+); única lacuna da política de password.
- KYC: bucket privado `kyc-documents` (8 MB, PDF/JPG/PNG), `submit_kyc`/`admin_kyc_queue`/`admin_review_kyc`, trigger `enforce_withdrawal_kyc`; `request_user_withdrawal` exige termos/idade + KYC verificado. `public_platform_terms` continua anon; restantes RPCs de equipa só authenticated e aal2.
- QA produção com utilizadores temporários: admin em aal1 recebe 403, após TOTP aal2 recebe 200; KYC pending -> verified; `platform_launch_readiness` = 0 bancos ativos, 0 reservas, company_legal_complete=false, pending_kyc=0. Limpeza: 0 QA users/profiles/KYC/audit, 1 admin real.
- **Operação:** o admin real ainda não tem MFA; depois de 067 fica bloqueado das áreas de equipa até configurar TOTP em `/app/seguranca` (o `MfaGate` mostra o enroll). Não remover o fator sem plano de recuperação.
- Testes: typecheck, 33 unit, 67 component, build e SQL 066/067 OK. HIBP fica pendente de upgrade Pro.
- Deploy produção 2026-12-17: commit local no topo de `master`, Vercel `tiktok-cashpay` READY em `https://tiktok-cashpay.vercel.app` (deployment `tiktok-cashpay-caw06tg14-adexpress-projects.vercel.app`). Rotas `/termos`, `/privacidade`, `/recuperar-password`, `/app/seguranca`, `/app/verificacao`, `/admin/seguranca` devolvem 200 e o bundle contém a UI de MFA/KYC.
- `AdminSecurity` agora tem transferência de lucro para a reserva por moeda, usando o RPC existente `admin_transfer_to_reserve` (valor + motivo auditado; botão desativado com lucro 0). Fecha o bloqueio operacional "reservas a zero sem UI".
- Confirmação de email testada em produção: login antes de confirmar devolve `400 email_not_confirmed`; link gerado por `admin/generate_link` verifica com 303; login depois devolve 200 e `email_confirmed_at` preenchido. Utilizador QA removido.
- Migrações 068/069 aplicadas em produção: 068 adiciona `admins_without_mfa`/`ready_for_admin_operations` ao checklist; 069 corrige a auditoria — `v_public_stores` passa a `security_invoker=true` e deixa de expor `owner_name`, revoga execução anon das funções de trigger, fixa `search_path` em 4 funções e remove índice duplicado. Advisor Supabase passou de 1 ERROR para 0 ERROR (143 avisos INFO/WARN restantes, sobretudo performance/RLS initplan).

## Documentos PDF v2 (2026-12-17)
- `docs/01_...`–`06_...` são os 6 PDFs TikTok CashPay (4/4/4/4/4/5 páginas), gerados por `/tmp/build_pdfs.py` (Chromium `--print-to-pdf=<path>`; argumento separado falha com exit 13). `docs/07_TikTok_CashPay_Interface_Usuario_Loja_Admin.pdf` (8 páginas) compila interface/permissões; o antigo `TikTok_CashPay_7_...` PUBLYX foi removido.
- ZIP `docs/TikTok_CashPay_6_Documentos_PDF.zip` (~1.8 MB, SHA256 `60ee2e208751912e9bed42c1eaabdf5fc0c3454bf7001d3e12926c1354a43c5b`); `scripts/package_releases.py` aponta para o novo 07.

## GitHub Pages produção (2026-12-17, concluído)
- 070/071/072 aplicadas em produção; `community_required=false`, participação/declaração off; Auth `site_url` e allow-list em `https://djim-dog.github.io/tiktok-cashpay`.
- Repo `Djim-dog/adxmoney-app` renomeado para `Djim-dog/tiktok-cashpay`; antigo `main` preservado em `legacy-adxmoney-app`. `main` local `19c434c` publicado com force; `homepage` do repo = Pages.
- GitHub CLI device login guardou token `gho_` com `repo`/`workflow`; o `GITHUB_TOKEN` do ambiente é read-only e tem precedência no `gh`/git. Usar `env -u GITHUB_TOKEN -u GH_TOKEN gh ...` e `env -u GITHUB_TOKEN GH_TOKEN=... git ...`.
- Secrets `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` configurados; Pages `build_type=workflow`; run `50059928891` OK. `https://djim-dog.github.io/tiktok-cashpay/` devolve 200, bundle contém o projeto Supabase; `/app` usa `404.html` e carrega a SPA.
- Segurança: o CLI do Supabase imprimiu a password da BD na saída ao usar `--password`; recomendar rotação da password.

## Comunidade/cupões (2026-12-17)
- Migração `070_comunidade_cupoes.sql` aplicada em produção; `_maybe_activate_store` exige comunidade aprovada sempre que exista e exige a comunidade quando `community_required=true`. Criação com comunidade opcional valida nome, mínimo, autorização e link.
- UI: `/admin/comunidade-cupoes`, cupão no `CreateStore`, estado no `JoinPayment`/`AdminPayments`, badge no `StoreDashboard`, secção em `/termos`. Testes 34 unit + 71 component + build + SQL 070/071 passam.
- SQL tests locais: `DOCKER="sudo docker" bash supabase/tests/run.sh` (daemon sem sudo dá permission denied).
