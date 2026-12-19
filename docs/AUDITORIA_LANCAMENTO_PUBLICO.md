# Auditoria de lançamento ao público

**Projeto:** TikTok CashPay 1.1.0  
**Âmbito:** aplicação React/Vite, Supabase de produção `ojlnkhtclzqmgdhlrmhq`, GitHub Pages e Vercel.  
**Data da auditoria:** 2026-12-20  
**Revisão:** checklist completo de segurança, preços/pagamentos e prontidão de lançamento.

## Decisão

**Aplicação tecnicamente estável, mas lançamento comercial ainda NO-GO.**

O código passa `typecheck`, testes, build e auditoria de dependências. Não foram encontrados segredos no repositório, no histórico Git ou no bundle. A superfície pública do Supabase foi reduzida e a base de dados está com RLS, validação e proteção de margem.

Os bloqueios que restam são de dados, operação e publicação:

1. identidade legal e contactos da empresa vazios;
2. anúncio e loja de demonstração ainda visíveis;
3. pacote `starter` com preço abaixo do custo;
4. Vercel a servir um build antigo, sem CSP;
5. ausência de conta de recebimento e de meios de pagamento configurados;
6. contas de QA/teste ainda presentes no Auth.

## Checklist de segurança

| # | Item | Estado | Evidência / observação |
|---|---|---|---|
| 1 | Verificar autenticação | **OK com ressalva** | Email/senha ativo; 8 utilizadores, todos com hash bcrypt; rotação de refresh token ativa; JWT de 1 hora; TOTP disponível; único admin tem MFA verificado. Confirmação de email continua desativada (`mailer_autoconfirm=true`) e não há SMTP configurado. |
| 2 | Esconder as chaves de API | **OK** | O frontend recebe apenas a chave publicável (`VITE_SUPABASE_PUBLISHABLE_KEY`). Não existe `service_role`, `sb_secret_*`, token GitHub ou chave privada no código, no build ou nos ZIPs públicos. |
| 3 | Proteção do banco | **OK** | 64 tabelas públicas; 0 sem RLS; 0 funções `security definer` sem `search_path`; 0 vistas sem `security_invoker`. `audit_logs` e `distribution_daily_counters` têm RLS sem políticas (negação explícita). |
| 4 | Force o HTTPS | **OK** | GitHub Pages, Vercel e Supabase redirecionam HTTP para HTTPS (301/308). HSTS presente nos três domínios. SSL da base de dados forçado (`database=true`). |
| 5 | Senhas com Hash | **OK** | 8/8 utilizadores com `encrypted_password` bcrypt; 0 com hash inválido ou password nula. O script de staff usa `crypt(..., gen_salt('bf'))`. |
| 6 | Valide os formulários no servidor | **OK** | Mais de 100 `CHECK` constraints e triggers de validação no PostgreSQL; RPCs validam sessão, propriedade, valores, URLs e ficheiros. A validação do cliente é apenas UX; o servidor repete as regras. |
| 7 | Proteção contra XSS | **OK com ressalva** | React escapa texto; o único `dangerouslySetInnerHTML` é o JSON-LD, com `<` convertido em `\u003c`; URLs de vídeo têm allowlist. CSP ativa. O CSP usa `script-src 'unsafe-inline'` por causa do JSON-LD pré-renderizado. |
| 8 | Atividade suspeita monitorada | **Parcial** | Existem `audit_logs` (10 registos), `rpc_rate_limits` (12 hits), módulo de risco/fraude e limite por IP/viewer. Não há alertas, notificações ou SIEM, e `auth.audit_log_entries` está vazio. |
| 9 | Rotas de admin trancadas | **OK** | `RequireAdminRole`, `RequireFinance`, `RequireModeration` e `RequireStaff` protegem as rotas e exigem MFA. Chamadas anónimas às RPCs de backoffice devolvem 401; a autorização real é feita no banco por `has_role`/`can_finance`. |
| 10 | Consultas parametrizadas | **OK** | O cliente usa o query builder do Supabase, que envia parâmetros. O SQL dinâmico existente usa `format('%I')`/assinaturas internas, sem interpolação de input do utilizador. |
| 11 | Variáveis de ambiente | **OK** | `.env`, `.env.local` e chaves estão no `.gitignore`; só `.env.example` é versionado. O build de produção do GitHub usa secrets do repositório. O `.env.local` local continua em modo demo, apenas para desenvolvimento. |
| 12 | Limite de requisição | **Parcial** | Auth tem rate limits (email, OTP, refresh, sign-in); `next_ad`/`record_ad_event` têm limite por IP e viewer (300/60 por hora); pedidos externos têm limites por loja/email. O REST PostgREST geral não tem WAF/limite por utilizador. |
| 13 | CORS restrito | **Pendente** | O Supabase responde `Access-Control-Allow-Origin: *`; não há proxy/edge com allowlist. A chave publicável é pública por desenho, mas a API aceita pedidos de qualquer origem. |
| 14 | Cabeçalho de segurança | **OK no repositório / pendente no Vercel** | `vercel.json` e `public/_headers` definem CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP e CORP. O GitHub Pages não aplica headers HTTP personalizados; usa a CSP em `<meta>`. O Vercel live ainda não tem CSP porque está num build antigo. |
| 15 | Proteger cookies de sessão | **N/A / ressalva** | A aplicação não usa cookies de sessão; o Supabase JS guarda a sessão em `localStorage`, com fluxo PKCE. O risco residual é XSS, mitigado pela CSP e por não haver HTML não confiável. |
| 16 | Proteção contra CSRF | **N/A / OK** | Não há autenticação por cookie, portanto CSRF clássico não se aplica. As mutações exigem Bearer token e são protegidas por RLS/RPCs; CORS `*` não permite ler respostas autenticadas de outro site sem o token. |
| 17 | Link de senha que expira | **OK** | `mailer_otp_exp=3600` (1 hora); recuperação redireciona para `/redefinir-password`, rota permitida na allowlist. |
| 18 | Atualizar dependência vulnerável | **OK** | `npm audit --audit-level=high`: 0 vulnerabilidades (low/moderate/high/critical). Existem atualizações de versão disponíveis, mas nenhuma marcada como vulnerável. |
| 19 | Pacote sem uso removido | **OK** | `package.json` não contém dependências órfãs; `vite-plugin-singlefile` é usado no alvo HTMLTOAPP; plugins e scripts referenciados existem. |
| 20 | Arquivos expostos | **OK com ressalva** | Não há `.env`, `.sql`, source maps, keystores ou chaves em `public/` ou no build. Os ZIPs públicos foram inspecionados e não contêm `.env`/keystores. O bucket `downloads` é público por desenho e tem HTML/ZIPs de entrega; upload continua restrito ao service role. |
| 21 | Histórico do git varrido | **OK** | Não há `.env`, `.env.local`, chaves, tokens, JWT ou chaves privadas em nenhum commit. O histórico foi pesquisado com padrões de `sbp_`, `github_pat_`, `ghp_`, JWT e `BEGIN PRIVATE KEY`; zero ocorrências. |
| 22 | Chaves trancadas | **Parcial** | Não há segredos no repositório e a chave publicável está isolada. As chaves legacy `anon` e `service_role` continuam ativas no projeto; devem ser desativadas depois de confirmar que nenhuma integração antiga as usa. |
| 23 | Revisão de segurança completa | **Concluída** | Checklist, banco, Auth, Storage, Git, build, headers, CORS, preços e produção verificados. Este relatório é a evidência. |
| 24 | Conferir preços e pagamentos | **NO-GO** | 52 câmbios válidos. `starter` a 500 AOA por 100 views custa cerca de 10 USD em recompensas e é rejeitado pela proteção de margem; os restantes pacotes são seguros ao preço atual, mas estão inativos/sem views. Não há conta de recebimento, compras, pagamentos ou levantamentos reais. |
| 25 | Modo bug desligado | **OK** | Workflow de produção fixa `VITE_DEMO_MODE=false`; build de produção local testado sem banner "Modo local" e com dados reais do Supabase. `.env.example` passou a `false`. Não há `debugger`/`console.log` no código. O `.env.local` de desenvolvimento continua `true` por desenho. |
| 26 | Testes e relatórios | **OK** | `typecheck` OK, 63/63 unitários, 115/115 componente (36 ficheiros), build com 21 rotas, `npm audit` 0. O teste SQL completo não correu por falta do daemon Docker; as migrações 106, 107, 108 e 110 foram verificadas em produção. |

## Achados residuais

| Severidade | Achado | Recomendação |
|---|---|---|
| **P0** | `company_profile` sem `legal_name`, `tax_id`, `address`, `email` e `phone`. | Preencher antes de abrir; validar Termos/Privacidade com apoio jurídico. |
| **P0** | Único anúncio ativo é `New22`; loja house tem descrição `#New_world / More Money, More Sucess`. | Substituir por conteúdo real ou desativar. |
| **P0** | `starter` ativo a 500 AOA; margem negativa de cerca de 7 USD por pacote. | Aplicar 7 590 AOA (recomendado) ou desativar. A proteção de margem já impede a venda, mas a UI ainda mostra o preço. |
| **P0** | Vercel live serve build antigo, sem CSP e com `/downloads/` no fallback da SPA. | Republicar após o push; confirmar headers e `/downloads/`. |
| **P0** | Sem `platform_bank_accounts`; `public_join_bank_availability=false`; sem compras/pagamentos/levantamentos. | Configurar conta de recebimento e testar o fluxo completo antes de aceitar dinheiro real. |
| **P1** | Confirmação de email desativada e sem SMTP; `security_captcha_enabled=false`; HIBP indisponível no plano. | Configurar SMTP e ativar confirmação; avaliar captcha e HIBP num plano superior. |
| **P1** | CORS do Supabase é `*`. | Colocar um proxy/edge com allowlist se o modelo de ameaça exigir; caso contrário, documentar como risco aceite. |
| **P1** | Chaves legacy `anon`/`service_role` ativas. | Desativar/rotacionar após confirmar que nenhuma integração antiga as usa. |
| **P1** | Contas de QA/teste no Auth (incluindo `qa.layout@example.com` e `openhands.iban.20261217@example.com`) e 1 conta não confirmada. | Remover contas de teste e validar a lista de utilizadores antes do lançamento. |
| **P2** | Monitorização sem alertas; `auth.audit_log_entries` vazio. | Ativar audit logs do Auth e configurar alertas para falhas de login, picos de `next_ad` e alterações de staff. |
| **P2** | CSP com `script-src 'unsafe-inline'`; GitHub Pages sem `X-Frame-Options`/CSP HTTP. | Migrar o domínio principal para Vercel/Cloudflare ou usar nonces/hashes; manter `frame-ancestors` no header. |
| **P2** | Rede da base de dados permite `0.0.0.0/0`; SSL agora forçado. | Restringir CIDRs do pooler à operação, se existir backend fixo. |
| **P3** | 104 migrações registadas; `110` foi aplicada e registada manualmente. | Manter o fluxo de migrações; não editar migrações já aplicadas. |

## Correções aplicadas nesta revisão

- **Auth allowlist:** removido `https://adxmoney-v3.vercel.app` (domínio antigo) da lista de redirects; mantidos GitHub Pages, Vercel atual e localhost de desenvolvimento.
- **SSL da base de dados:** forçado (`/ssl-enforcement` → `database=true`).
- **Migração 110:** revogado `EXECUTE` de `_validate_package_offer_margin()` e `_validate_package_purchase_margin()` para `public`, `anon` e `authenticated`; são funções de trigger, não APIs.
- **Migração 108:** proteção de margem em ofertas e compras de pacotes; testada com uma oferta de 500 AOA (rejeitada) e rollback.
- **Migração 107:** revogação de RPCs anónimas de backoffice/loja e RLS em `distribution_daily_counters`.
- **Migração 109:** revogação reproduzível de `public_join_bank_accounts` para `anon`.
- **Migração 106:** alinhamento do histórico local com produção.
- **`.env.example`:** `VITE_DEMO_MODE=false`; o modo demo continua apenas no `.env.local` de desenvolvimento.

## Provas de verificação

### Frontend

- `npm run typecheck`: OK.
- `npm run test:unit`: **63/63**.
- `npm run test:component`: **115/115** (36 ficheiros).
- `npm run build`: OK; 21 rotas pré-renderizadas; sitemap com 13 URLs.
- `npm audit --audit-level=high`: **0 vulnerabilidades**.
- Build de produção-like com `VITE_DEMO_MODE=false` e Supabase real: `/` mostra 1 loja, 1 anúncio e 19,75 £/semestre, sem banner de modo local.
- `/admin` sem sessão redireciona para `/entrar?next=%2Fadmin`.
- `/downloads/` devolve 200 no GitHub Pages.

### Supabase de produção

- Tabelas públicas: **64**; sem RLS: **0**; sem políticas: **2** (`audit_logs`, `distribution_daily_counters`, negação explícita).
- Funções `security definer` sem `search_path`: **0**.
- Vistas sem `security_invoker`: **0**.
- Funções executáveis por `anon`: **15**, todas públicas/por token (external ads, distribuição, câmbios, planos, disponibilidade).
- RPCs sensíveis com `anon`: **401 permission denied** (`admin_store_vault_settings`, `public_store_payment_account`, `purchase_package_v2`, `public_join_bank_accounts`).
- Staff sem MFA: **0**; 1 admin com TOTP verificado.
- Utilizadores: **8**, todos bcrypt; **1** não confirmado; **0** banidos.
- `company_profile`: identidade legal vazia (bloqueio P0).
- `site_stats` ativos: **0**; a API pública devolve `[]` e a UI usa os contadores reais.
- Buckets: 9; públicos `downloads` (8 objetos de entrega) e `site-media` (7 imagens); buckets de comprovativos/KYC privados e vazios.
- Pagamentos: `platform_bank_accounts=0`, `store_payout_accounts=0`, `package_purchases=0`, `user_withdrawals=0`, `store_join_payments=0`.
- Câmbios: **52** moedas, **0** inválidas; USD 1, AOA 920, EUR 0,92, GBP 0,79.
- Migrações registadas: **104** (até `110`).

### Produção HTTP

- `http://tiktocashpay.github.io/tiktok-cashpay/` → **301** para HTTPS.
- `http://tiktok-cashpay.vercel.app/` → **308** para HTTPS.
- `http://ojlnkhtclzqmgdhlrmhq.supabase.co/rest/v1/` → **301** para HTTPS.
- GitHub Pages: **200**, HSTS e CSP em `<meta>`; sem CSP/XFO em header.
- Vercel: **200**, HSTS/XFO/XCTO, mas **sem CSP** e com bundle antigo; `/downloads/` cai no fallback da SPA.
- Supabase: `Access-Control-Allow-Origin: *`; HSTS/HTTPS geridos pela plataforma.

## Antes de abrir ao público

1. Preencher `company_profile` com designação legal, NIF, endereço, email e telefone; validar Termos e Privacidade.
2. Substituir/desativar o anúncio `New22` e a descrição de teste da loja house.
3. Definir o preço do `starter` (7 590 AOA recomendado) ou desativar; confirmar a margem de todos os pacotes.
4. Configurar conta de recebimento, SMTP/confirmação de email e testar pagamento → confirmação → entrega → levantamento com valores baixos.
5. Remover contas QA/teste e revisar os 8 utilizadores.
6. Publicar no GitHub e redeployar o Vercel; confirmar CSP, `/downloads/`, PWA e Auth redirects.
7. Ativar alertas de Auth/abuso e decidir sobre CORS restrito e chaves legacy.

## Publicação

O commit local está em **`fc7c515`** (auditoria anterior). A migração 110 e a alteração do `.env.example` ainda estão por commitar. O push para `tiktocashpay/tiktok-cashpay` continua bloqueado porque o PAT disponível não tem `Contents: write` (API 403). É necessário um token com permissão de escrita para publicar e acionar o redeploy.
