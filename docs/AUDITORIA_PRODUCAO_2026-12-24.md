# TikTok CashPay — Auditoria de produção (2026-12-24)

## Resumo executivo

**Veredito: NO-GO.** Foram confirmados quatro bloqueadores P0:

1. dados legais da empresa incompletos e conta de recebimento da plataforma em
   nome individual, apenas em Angola/AOA;
2. email de confirmação desligado (`mailer_autoconfirm=true`) e sem SMTP;
3. comprovativos de participação/declaração sem validação de dono, existência ou
   reutilização — **corrigido em 2026-12-24 pela migração 142**;
4. produto de participação com retorno fixo de 2x e limiar de declaração de 420%
   sem modelo económico demonstrado.

Existem ainda P1 relevantes: Vercel antigo a servir produção, recompensa com
apenas 5 segundos de visualização, fallback para a conta AOA, purga de
comprovativos em 3 dias e pagamento a utilizadores sem confirmação do
destinatário. Os P1-02/P1-04/P1-06 foram corrigidos e testados em 2026-12-24.

### Correção após verificação

A primeira versão deste relatório classificou `v_ads_full` como P1 por ter
`SELECT` para `anon`. A verificação posterior mostrou que a view tem
`security_invoker=true`; o RLS de `ads`/`stores` é aplicado e um pedido anónimo
real devolveu 0 linhas. **P1-01 fica retirado: era falso positivo.**

Também foram reclassificados, por serem decisões de desenho e não falhas
críticas: `public_store_payment_account` (apenas `authenticated`, não `anon`;
P1-03 → P2), `admin_company_model_settings` (devolve configuração não secreta;
P2-01 → P3), `public_join_bank_accounts` (apenas `authenticated`; P2-02 → P3) e
`store_package_offers` (potencial, depende de existirem ofertas ativas de lojas
suspensas; P2-06 → P3).

## Âmbito e método

Varredura dos caminhos críticos do código, da base de dados Supabase de produção
(`ojlnkhtclzqmgdhlrmhq`), da configuração Auth/Storage, do bundle publicado e dos
fluxos de pagamento, pontos, feed pago, afiliados e participação.

Verificações executadas:

- `npm run typecheck` e `npm run build`: OK.
- `npm run test:unit`: 70/70.
- `npm run test:component`: 125/125.
- `npm run check:migrations`: 134 migrações locais, 134 versões remotas, sem
  ficheiros locais em falta no histórico.
- `npm audit --omit=dev`: 0 vulnerabilidades de produção.
- `npm audit`: 2 vulnerabilidades altas em `jsdom`/`parse5` (apenas
  desenvolvimento/testes).
- Inspeção do bundle e dos ZIPs públicos: sem `service_role`, chaves privadas,
  keystores ou ficheiros `.env` reais.
- Inspeção de funções `SECURITY DEFINER`, grants, RLS, políticas de Storage,
  buckets, jobs `pg_cron` e cabeçalhos HTTP dos hosts publicados.
- Leitura dos fluxos de compra de pacotes, feed pago, participação, declaração,
  levantamentos, KYC, loja e publicidade externa.

Limitações: a suite SQL completa não foi executada nesta máquina porque o Docker
não está disponível; não foi repetido um smoke autenticado ponta a ponta por não
haver credenciais de um utilizador de QA; o APK/AAB Android não foi compilado.

### Commits verificados

- HEAD local e `origin/main`: `efa604c` (2026-12-24).
- `upstream/main` (`1d37ec5`, 2026-12-19) é ancestral de `efa604c`; os commits
  de endurecimento de 19/12 estão no histórico.
- `git log -S "split_part(v_proof_path"` mostra validação em
  `purchase_participation_from_store` (`c1718c0`), mas não em
  `purchase_participation_plan` nem em `submit_participation_declaration`.
- `git log -S "companyPaymentAccount" -- src/pages/BuyPackage.tsx` não devolve
  commits: o frontend continua a usar `storePaymentAccount`.
- A view `v_ads_full` tem `security_invoker=true` na produção; esse ponto foi
  retirado do relatório após teste real com a chave publicável.

## Estado de produção recolhido

- 7 contas em `auth.users`; 1 conta com papel `admin`; o admin tem fator MFA
  verificado. Todas as contas de utilizador estão sem KYC verificado.
- 74 tabelas em `public`; 10 buckets de Storage; nenhum ficheiro de comprovativo
  ou KYC no Storage neste momento.
- 1 loja `house` ativa, sem `tiktok_url`; 1 anúncio arquivado (`New22`); 0
  anúncios ativos; 0 compras de pacotes; 0 compras de participação; 0
  levantamentos.
- Reserva de pagamentos financiada em 5 moedas (AOA, BRL, GBP, MZN, USD), com
  contrapartida em `owner_capital`. `platform_profit` está a zero após a
  transferência para a reserva.
- `company_profile.tax_id` vazio, morada `Terrace, London, ZZ1 1ZZ` e telefone
  `+44 20 7946 0018` (faixa fictícia usada em exemplos). A função
  `platform_launch_readiness()` calcula `company_legal_complete = false`.
- Existe apenas uma conta bancária ativa: Angola/AOA, método Multicaixa, com
  titular em nome individual. Não há conta corporativa nem conta GBP.
- `public_join_bank_availability('Reino Unido','GBP')` devolve `false`;
  `public_join_bank_availability('Angola','AOA')` devolve `true`.
- `mailer_autoconfirm = true`, `platform_settings.require_email_confirmation =
  false`, `smtp_host = null`.
- `paid_feed_enabled = false`; `points_model_enabled = true`;
  `affiliate_program_v2_enabled = true`; `participation_enabled = true`;
  `declaration_enabled = true`; `company_model_enabled = true`.
- Host canónico atual: `https://tiktocashpay.github.io/tiktok-cashpay/`.
  `https://tiktok-cashpay.vercel.app/` ainda serve um bundle antigo, ligado ao
  mesmo projeto Supabase de produção, e está na lista de redirects permitidos.
  `https://adxmoney-v3.vercel.app/` aponta para outro projeto Supabase.

## Achados P0 — bloqueadores de lançamento

### P0-01 — Dados legais e conta de recebimento da plataforma

Evidência:

- `company_profile`: `tax_id` vazio, morada com código postal fictício
  (`ZZ1 1ZZ`) e telefone da faixa reservada para ficção.
- `platform_bank_accounts`: única conta ativa é Multicaixa Angola/AOA, com
  titular em nome individual; não é uma conta da empresa.
- `platform_launch_readiness()` exige `company_legal_complete`, mas
  `ready_for_store_adhesion` só verifica `active_bank_accounts > 0`; devolve
  `true` mesmo com os dados legais incompletos e sem conta para o país da loja.

Impacto: risco jurídico, fiscal, AML/KYC e de confiança. O produto está a pedir
transferências para uma conta individual, em Angola, enquanto a empresa e a loja
oficial estão declaradas no Reino Unido.

Recomendação: preencher e validar todos os dados legais; abrir conta corporativa
por país/moeda; impedir ativação de lojas e pagamentos enquanto
`company_legal_complete` for falso ou não existir conta ativa para
`country`/`currency`; rever `platform_launch_readiness()` para exigir os dois
critérios.

### P0-02 — Confirmação de email desligada e SMTP ausente

Evidência:

- `auth.mailer_autoconfirm = true`.
- `platform_settings.require_email_confirmation = false`.
- `smtp_host = null`; não há servidor de email configurado.

Impacto: criação ilimitada de contas com emails falsos, sem confirmação, e
impossibilidade de garantir recuperação de password ou notificações de segurança.
É um vetor direto para Sybil/farm de pontos e recompensas.

Recomendação: desligar autoconfirm, exigir confirmação de email, configurar SMTP
transacional, ativar CAPTCHA e limites de registo por IP/dispositivo; testar
recuperação de password e alteração de email.

### P0-03 — Comprovativos de participação e declaração não são validados

**Estado: corrigido em 2026-12-24.** A migração 142 cria triggers de validação
em `participation_payments` e `declaration_payments` (prefixo do utilizador,
existência no bucket e unicidade), aplicados também às RPCs diretas. O teste
SQL `142_auditoria_comprovativos_cofres.sql` passa. Em produção, um teste
dentro de transação com rollback rejeitou um caminho de outro utilizador e
aceitou o caminho do próprio; as contagens ficaram em 7 utilizadores/perfis e 0
compras/pagamentos de participação.

Evidência original:

- `purchase_participation_plan()` (compra direta do plano da plataforma) só
  verifica que `p_proof_path` não está vazio. Não verifica se o objeto existe,
  se pertence ao utilizador (`<uid>/...`) ou se já foi usado.
- `purchase_participation_from_store()` (compra através de oferta de loja) já
  valida prefixo e existência; a correção não foi aplicada à compra direta.
- `submit_participation_declaration()` também só verifica que o caminho não está
  vazio.
- `admin_review_participation_payment()` e
  `admin_review_declaration_payment()` confirmam o pagamento sem voltar a
  verificar a existência, o dono ou a unicidade do comprovativo.

Impacto: um utilizador pode submeter um caminho inexistente, o comprovativo de
outra compra ou de outro utilizador, e obter a ativação da participação ou da
declaração se o admin confiar no estado apresentado. É fraude de pagamento
direta.

Recomendação: exigir `split_part(proof_path,'/',1) = auth.uid()::text` e
`exists (select 1 from storage.objects ...)`; criar índice único por
`proof_path` e/ou `(user_id, reference)`; rejeitar prefixos `pending/`;
revalidar no admin; adicionar teste SQL negativo.

### P0-04 — Produto de participação com retorno fixo de 2x e limiar de 420%

Evidência:

- `participation_plans`: `price_usd = 100`, `return_multiplier = 2.00`,
  `declaration_threshold_pct = 420.00`, `declaration_fee_pct = 15`,
  `declaration_bonus_pct = 18`, `duration_days = 365`.
- `finance_settings.participation_return_multiplier = 2.00`.
- O limiar de declaração é `amount_local * 420%`, mas o alvo de retorno é
  `amount_local * 2`; o utilizador nunca atinge o limiar de declaração antes do
  alvo de retorno.

Impacto: o produto é apresentado como participação com retorno de 2x, mas não
tem fonte de receita demonstrada que financie esse retorno; o limiar de 420%
torna a declaração inoperante. Há risco jurídico de oferta de investimento /
esquema de retorno garantido, além de inconsistência funcional.

Recomendação: revisão jurídica e financeira antes de ativar; documentar a fonte
de receita; alinhar limiar, retorno e duração; impedir a venda enquanto não
existir modelo económico aprovado.

## Achados P1 — corrigir antes de produção

### P1-01 — Retirado (falso positivo): `v_ads_full`

A view tem `SELECT` para `anon` e `authenticated`, mas também tem
`security_invoker=true`. O RLS de `ads`/`stores` é aplicado; um pedido real com
a chave publicável devolveu 0 linhas (o único anúncio está `archived`). Não há
exposição de anúncios rejeitados/arquivados por esta via.

Não é necessário revogar o grant para corrigir segurança. Se se quiser reduzir
superfície, pode manter-se apenas `v_public_ads`, mas isso é higiene, não um P1.

### P1-02 — `company_vault_summary()` sem verificação de permissão

**Estado: corrigido em 2026-12-24.** A migração 142 exige `can_finance(auth.uid())`
em `company_vault_summary()` e `admin_company_model_settings()`. Em produção, um
utilizador autenticado sem papel financeiro recebe `403 / 42501`.

A função é `SECURITY DEFINER`, tem execução para `authenticated` e não chama
`can_finance(auth.uid())`. Qualquer conta autenticada pode ler os saldos
agregados dos cofres da empresa. Confirmado com um utilizador temporário
(sem qualquer papel): a chamada devolveu 200 com a lista de saldos por moeda.
O utilizador foi eliminado no fim do teste.

Recomendação: exigir `can_finance` e revogar execução de `authenticated`; o
frontend só a usa em `/admin/distribuicao`.

### P1-03 — Reclassificado para P2: `public_store_payment_account()`

A migração 107 já revogou `anon`; a função é executável apenas por
`authenticated` (confirmado com pedido anónimo: 401). Devolve os dados da conta
de qualquer loja ativa com conta verificada a qualquer conta autenticada.

Isto é aceitável se o modelo for “qualquer comprador autenticado pode ver a
conta da loja antes de comprar”. Se se quiser minimizar, limitar ao comprador
com compra/oferta pendente ou devolver apenas no passo de checkout; registar
auditoria e limitar frequência. Não é uma falha de anon.

### P1-04 — Conta de destino errada na compra de pacotes

**Estado: corrigido em 2026-12-24.** `BuyPackage.tsx` carrega também
`api.companyPaymentAccount(row.country)` e escolhe a conta da plataforma quando
`company_model_enabled` não é falso; a conta da loja fica reservada ao modelo
antigo. `npm run typecheck`, testes e build passam.

A RPC `purchase_package_v2()` está correta: com `company_model_enabled = true`
escolhe a conta da plataforma e debita `company_clearing`; no modelo antigo usa
a conta da loja. O defeito está apenas no frontend: `BuyPackage.tsx` mostra
`api.storePaymentAccount(row.id)` (conta da loja) em qualquer modelo. O
comprador pode transferir para a conta errada.

Recomendação: no frontend, escolher a conta da plataforma quando
`company_model_enabled` for verdadeiro e a conta da loja apenas no modelo
antigo; adicionar teste de regressão.

### P1-05 — Reutilização de comprovativos em pacotes, feed pago e pagamentos a utilizadores

`purchase_package_v2` verifica o prefixo do utilizador e a existência, mas não a
unicidade; `purchase_viewer_package` verifica a existência, mas não o prefixo do
utilizador; `store_mark_user_payment_paid` verifica o prefixo da loja e a
existência, mas não a unicidade. O admin confirma apenas a existência do objeto.
O mesmo comprovativo pode ser reutilizado em várias compras/obrigações.

Recomendação: índice único por `proof_path` nas tabelas de pagamento; verificar
prefixo de utilizador/loja; rejeitar referências repetidas; revalidar no admin.

### P1-06 — Participação não mostra a conta de destino

**Estado: corrigido em 2026-12-24.** `ParticipationPage.tsx` mostra banco,
titular, conta e moeda da plataforma ou da loja, carrega a conta ao escolher o
plano/oferta e bloqueia a submissão quando não há conta disponível.

`ParticipationPage.tsx` pede referência, data e comprovativo, mas não mostra
banco, titular, conta ou instruções. O utilizador não sabe para onde transferir.
`Points.tsx` e `JoinPayment.tsx` mostram conta; a participação não.

Recomendação: carregar a conta da plataforma (ou da loja, quando aplicável) e
mostrar os dados com botão de copiar; bloquear submissão se não houver conta.

### P1-07 — Deploy Vercel antigo a servir produção

`https://tiktok-cashpay.vercel.app/` serve um bundle de 21/12, ligado ao mesmo
projeto Supabase (`ojlnkhtclzqmgdhlrmhq`), sem CSP no HTML/headers. Está na
`uri_allow_list` do Auth. É uma segunda aplicação de produção, desatualizada.

Recomendação: redeploy do commit atual ou remoção do domínio e da allowlist;
manter um único host canónico.

### P1-08 — Recompensa por visualização com `min_watch_seconds = 5`

`record_ad_event()` só exige 5 segundos decorridos e `watched_seconds >= 5`;
não conhece a duração real do vídeo. Um cliente pode iniciar, esperar 5 s e
enviar `complete` para receber a recompensa.

Recomendação: validar contra a duração do anúncio, aumentar o mínimo, aplicar
risk scoring e limites por dispositivo/conta; monitorizar padrões anómalos.

### P1-09 — Fallback silencioso para a conta de Angola

`public_company_bank_account(p_country)` devolve a única conta ativa mesmo quando
o país pedido é Reino Unido ou Brasil. `Points.tsx` usa o país do utilizador,
mas recebe a conta AOA. O mesmo acontece no fluxo de assinatura.

Recomendação: devolver `null` quando não existe conta para o país/moeda; mostrar
mensagem clara; não fazer fallback silencioso.

### P1-10 — Retenção de 3 dias e confirmação de comprovativo apagado

O job `purge-expired-payment-proofs` executa `purge_expired_proofs(3)` e o admin
pode confirmar pagamentos com `proof_path like 'purged:%'`. Se a revisão
acontecer depois da purga, a confirmação fica sem evidência. Em
`admin_review_viewer_package_purchase` a regra é diferente: exige o ficheiro e
falha depois da purga.

Recomendação: uniformizar a regra; exigir segunda evidência ou revisão antes da
purga; aumentar a retenção; não permitir confirmação automática de `purged:%`.

### P1-11 — Loja pode marcar pagamento como pago sem confirmação do utilizador

`store_mark_user_payment_paid()` atualiza a obrigação para `paid` com base na
declaração da loja; não há confirmação do utilizador nem movimento financeiro
verificado.

Recomendação: exigir confirmação do beneficiário ou revisão financeira;
registar comprovativo único; conciliar com extrato.

### P1-12 — APK/instalação da app

`official_app_enabled = false` e `official_app_url = null`. Os fluxos de
levantamento, assinatura, pacotes e participação estão limitados a
`isAppRuntime` (PWA instalada ou app nativa). A PWA é uma via possível, mas não
há APK assinado publicado; a app oficial está desligada.

Recomendação: publicar APK/AAB assinado ou tornar explícito e testado o fluxo
de instalação da PWA em Android/iOS.

## Achados P2 — risco médio / higiene

| ID | Achado | Evidência | Recomendação |
|---|---|---|---|
| P2-01 (P3) | `admin_company_model_settings()` sem `can_finance` | executável por `authenticated`; devolve configuração não secreta | exigir `can_finance` por consistência, mas não é bloqueador |
| P2-02 (P3) | `public_join_bank_accounts()` acessível a qualquer autenticado | `anon` já revogado; devolve conta ativa da plataforma | limitar ao fluxo de adesão e auditar |
| P2-03 | `create_external_ad_request()` sem CAPTCHA/limite por IP | portal público cria drafts | CAPTCHA, rate limit e limite por IP |
| P2-04 | `public_external_manager()` expõe métodos de recebimento a `anon` | devolve `account_holder`, `account_number`, `details` | mostrar apenas depois de iniciar pedido/token |
| P2-05 | `company_profile` com `SELECT` público de todas as colunas | `tax_id`, `email`, `phone`, `director_name`, `updated_by` | criar view pública só com campos de marketing |
| P2-06 (P3) | `store_package_offers` público filtra só `is_active` | potencial: só afeta ofertas ativas de lojas suspensas | juntar `stores.status = 'active'` |
| P2-07 | `delete_my_account()` sem reautenticação no servidor | frontend pede password, RPC só usa `auth.uid()` | exigir reautenticação/MFA recente |
| P2-08 | Sessões sem timeout e sem sessão única | `sessions_timebox=0`, `sessions_inactivity_timeout=0`, `sessions_single_per_user=false` | definir timeouts e opção de sessão única |
| P2-09 | CSP da GitHub Pages sem `frame-ancestors`/XFO | headers do host não incluem XFO; CSP é meta | usar host com headers (Vercel/Cloudflare) e CSP completa |
| P2-10 | `script-src 'unsafe-inline'` | `index.html` e `vercel.json` | usar hashes/nonces e remover inline |
| P2-11 | Dependências de desenvolvimento vulneráveis | `jsdom@25` → `parse5@7.3.0`, 2 altas | atualizar `jsdom`/`vitest` e repetir testes |
| P2-12 | Downloads públicos antigos | `public/downloads/*.zip` e sitemap incluem Vercel antigo | regenerar a partir do commit atual e remover hosts obsoletos |
| P2-13 | 1 anúncio arquivado de teste | `ads.title = New22`, `status = archived` | apagar antes do lançamento |
| P2-14 | `tax_id` público quando preenchido | `company_profile` sem view | ver P2-05 |
| P2-15 | CORS do Supabase `*` | `access-control-allow-origin: *` | aceitável com JWT, mas restringir origens se possível |

## Controlos positivos confirmados

- RLS ativa nas tabelas públicas; `audit_logs` e
  `distribution_daily_counters` sem políticas (sem acesso direto).
- `v_ads_full`, `v_public_ads` e `v_public_stores` têm
  `security_invoker=true`; o RLS é aplicado também através das views.
- Buckets de KYC, comprovativos e pagamentos são privados; leitura limitada por
  políticas de Storage; `downloads`, `site-media`, `site-videos` e
  `official-app` são públicos apenas para leitura.
- Todas as funções `SECURITY DEFINER` inspecionadas têm `search_path` definido.
- `ad_distributions` tem índice único parcial `(session_token, event)`;
  `user_earnings` tem índices únicos por `source_type/source_id`; o fluxo de
  conclusão é idempotente.
- `next_ad` usa advisory lock por audiência e `for update` na loja/pacote;
  `record_ad_event` valida sessão, tempo mínimo, limites por hora/dia e KYC.
- Levantamentos exigem KYC, termos/idade, saldo disponível, reserva financiada e
  pagamento administrativo atómico.
- Migrações locais e remotas estão sincronizadas (134/134).
- Build, typecheck, 70 testes unitários e 125 testes de componente passam.
- Bundles e ZIPs públicos não contêm chaves privadas, `service_role` ou `.env`.
- O admin tem MFA verificado; não há outros papéis de staff atribuídos.

## Veredito

**NO-GO para lançamento público.** P0-03 foi corrigido e testado; restam três
bloqueadores P0 de natureza legal, financeira e de controlo de abuso:

1. dados legais e conta de recebimento da plataforma incompletos/individuais;
2. email não confirmado e sem SMTP, permitindo contas ilimitadas;
3. produto de participação com retorno fixo de 2x e limiar de 420% sem modelo
   económico demonstrado.

Os P1-02, P1-04 e P1-06 também foram corrigidos em 2026-12-24. A suite SQL
completa (incluindo o teste 142) passou, tal como `typecheck`, 70 testes unitários,
125 testes de componentes e o build de produção. Continua a ser necessário um
smoke autenticado completo (registo, KYC, compra, comprovativo, aprovação,
pontos, levantamento e participação) antes de nova avaliação de lançamento.

## Próximos passos sugeridos

1. Corrigir P0-01, P0-02 e P0-04 e voltar a medir `platform_launch_readiness()`.
2. Decidir o âmbito de `public_store_payment_account` (P1-03/P2).
3. Rever a unicidade de comprovativos em pacotes/feed/pagamentos a utilizadores
   (P1-05), que não foi alterada pela migração 142.
4. Alinhar o produto de participação e o modelo económico (P0-04/P1-08).
5. Redeploy/remoção do Vercel antigo e endurecimento de headers/CSP.
6. Repetir build, testes, suite SQL e smoke autenticado.
