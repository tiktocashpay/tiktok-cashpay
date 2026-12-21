# Consolidação — Planos, pacotes de anúncios e importador IA

**Data da auditoria:** 2026-12-15  
**Projeto:** TikTok CashPay (`ojlnkhtclzqmgdhlrmhq`)  
**Regra deste documento:** um ponto só é riscado depois de testado e validado.  
**Estado:** P0-4 a P0-6, P1-1, P1-2, P2-4, o backend e a UI do importador IA concluídos; P0-1 a P0-3 são
configuração do admin; P1-4 tem `priority` implementado; restantes P1/P2 pendentes.

---

## 1. Fotografia da produção no início

| Objeto | Estado |
|---|---|
| Lojas | 1 — `Tik Tok CashPay`, house, Reino Unido, ativa |
| Anúncios | 1 — `New22`, arquivado, preço 0 GBP |
| Planos de assinatura | 4 ativos (`loja_semestral`, `plano_2`, `plano_3`, `plano_4`) |
| Pacotes de anúncios | 7, mas só `starter` ativo |
| Ofertas de pacotes (`store_package_offers`) | 0 |
| Compras de pacotes (`package_purchases`) | 0 |
| Pagamentos de assinatura (`store_join_payments`) | 0 |
| Assinaturas de loja (`store_subscriptions`) | 0 |
| Contas bancárias da plataforma | 0 |
| Contas de recebimento das lojas | 0 |
| `company_model_enabled` | `false` |
| Câmbios configurados | AOA 920, EUR 0.92, GBP 0.79, USD 1 |

> Nota: o responsável indicou que ainda não configurou comercialmente planos/ofertas além do `starter`. Os 4 planos de assinatura existem na base como configuração inicial, mas não foram validados como oferta comercial.

### Pacote `starter` no início

| Campo | Valor |
|---|---:|
| Nome | Tik Tok 1 |
| Preço | 7.590 AOA |
| Total de views | 100 |
| Views/dia | 20 |
| Duração | 4 dias |
| Capacidade máxima | 80 views (20 × 4) |
| Recompensa de catálogo | 0,10 USD |
| Recompensa efetiva global | 0,095 USD |

**Problema:** o pacote promete 100 views, mas só consegue entregar 80.

---

## 2. Checklist de correções

### P0 — Bloqueiam receita

- [ ] **P0-1. Criar contas bancárias da plataforma.**
  - Sem `platform_bank_accounts`, o `create_store_request_v3` falha com “Ainda não há conta bancária ativa…”.
  - Configuração do admin em `AdminBancos`.
  - Validação: `select count(*) from platform_bank_accounts where status = 'active';` > 0.

- [ ] **P0-2. Criar contas de recebimento das lojas.**
  - Sem `store_payout_accounts`, o `purchase_package_v2` falha com “A loja ainda não tem conta de recebimento verificada…”.
  - Configuração/verificação do admin em `AdminRecebimentos`.
  - Validação: `select count(*) from store_payout_accounts where status = 'verified';` > 0.

- [ ] **P0-3. Criar pelo menos uma oferta ativa de pacote.**
  - Sem `store_package_offers`, o `purchase_package_v2` falha com “Esta loja não está a revender o pacote.”
  - A oferta define o preço de revenda e a comissão da loja.
  - Configuração do admin/loja em `Pacotes`.
  - Validação: `select count(*) from store_package_offers where is_active;` > 0.

- [x] ~~**P0-4. Restaurar a obrigação de anúncio ativo na compra de pacotes.**~~
  - A migração 097 exigia `p_ad_id` e anúncio `active`.
  - A migração 113 substituiu `purchase_package_v2` e removeu as duas verificações.
  - Correção aplicada: trigger `trg_validate_package_purchase_ad` em `package_purchases`.
  - **Validado em 2026-12-15:** compra sem anúncio rejeitada com “Escolha um anúncio ativo para promover.”; compra com anúncio inativo rejeitada com “O anúncio escolhido tem de estar ativo.”

- [x] ~~**P0-5. Corrigir a capacidade do pacote `starter`.**~~
  - 100 views em 4 dias exige 25/dia, ou 20/dia exige 5 dias.
  - Correção aplicada: `daily_views = 25` para manter os 4 dias e as 100 views.
  - **Validado em 2026-12-15:** `25 × 4 = 100`; consulta de produção confirmou `max_deliverable = 100`.

- [x] ~~**P0-6. Impedir pacote ativo com 0 views ou capacidade insuficiente.**~~
  - Os pacotes `basic`, `standard`, `advanced`, `premium`, `gold` e `vip` estão inativos com 0 views.
  - Se forem ativados sem configuração, o comprador paga e recebe zero.
  - Correção aplicada: trigger `trg_validate_ad_package_capacity` + constraints em `ad_packages`.
  - **Validado em 2026-12-15:** ativar pacote com 0 views rejeitado; capacidade 20×4=80 para total 100 rejeitada.

### P1 — Qualidade e coerência

- [x] ~~**P1-1. Aplicar `max_stores` dos planos.**~~
  - `plano_3` promete 2 lojas e `plano_4` promete 3.
  - `create_store_request_v3` rejeitava qualquer segunda loja do mesmo dono.
  - Correção aplicada: o RPC conta lojas não fechadas e compara com `subscription_plans.max_stores`.
  - UI `CreateStore` mostra o limite e só bloqueia quando o plano selecionado já está esgotado.
  - **Validado em 2026-12-15:** teste local cria 2 lojas e rejeita a 3.ª; teste de produção com `plano_3` aceitou a 2.ª loja e rejeitou a 3.ª.

- [x] ~~**P1-2. Unificar a recompensa por view.**~~
  - `ad_packages.reward_per_view_usd` (`starter` = 0,10) diferia de `finance_settings.reward_per_complete_usd` (0,095).
  - Correção aplicada: `ad_packages.reward_per_view_usd` passa a ser sincronizado com `finance_settings.reward_per_complete_usd`.
  - O campo do admin fica só de leitura e a alteração em Distribuição propaga-se aos pacotes.
  - **Validado em 2026-12-15:** `starter` e global ficaram ambos em 0,095; alteração transitória para 0,123 propagou-se e foi revertida.

- [ ] **P1-3. Integrar o modelo de empresa (`company_model_enabled`).**
  - Hoje está `false`.
  - Se ligado, a conta bancária mostrada na UI não corresponde à usada na compra.
  - A comissão da loja passa a ser global (`store_partner_commission_pct`), mas a tabela pública e o relatório usam `store_package_offers.commission_pct`.
  - Não ligar antes de unificar UI, relatórios e margem.

- [ ] **P1-4. Decidir `retention_pct` e `priority`.**
  - Ambos são guardados e mostrados, mas não entram em cálculos.
  - O FAQ público menciona retenção configurada.
  - Implementar ou remover da UI.

- [ ] **P1-5. Alinhar o assistente de preços com a comissão da loja.**
  - O cálculo assume comissão 0%.
  - O badge “Preço seguro” pode ser otimista quando a loja aplica 10% ou 20%.

### P2 — Experiência e operação

- [ ] **P2-1. Mostrar anúncios externos nos cartões de plano.**
  - `plano_2` = 5, `plano_3` = 15, `plano_4` = 30.
  - Hoje os cartões só mostram anúncios ativos e inícios/dia.

- [ ] **P2-2. Corrigir o CTA dos planos para utilizador autenticado.**
  - O CTA vai para `/registar`, que redireciona para a visão geral.
  - Deve levar a `criar-loja` com o plano escolhido.

- [ ] **P2-3. Corrigir seeds e nomenclatura.**
  - Pacotes inativos com 0 views.
  - Nome `Tik Tok 1` usa espaço; a marca é `TikTok`.
  - Só 4 câmbios configurados para 50 moedas na UI.

- [ ] **P2-4. Correr testes SQL no CI.**
  - `npm test` corre typecheck, 64 testes unitários e 118 testes de componente.
  - Não corre `test:sql`.
  - O teste `096_auditoria_compra_pacotes.sql` teria apanhado a regressão da migração 113.
  - O workflow atual só publica Pages.

### Importador IA — depois dos P0

- [ ] **IA-1. Definir acesso.**
  - Admin e `plano_3`/`plano_4`?
  - Hoje só a loja house tem banco de anúncios; lojas não-house usam o portal externo.

- [ ] **IA-2. Definir rascunho vs publicação.**
  - “Guardar rascunhos” e “Publicar em fila” são ações diferentes.
  - A loja house tem `ad_limit = 100`; importar 100 links já fica no limite.

- [ ] **IA-3. Garantir preço 0 no armazém.**
  - O preço comercial vem do pacote, não do anúncio.
  - A IA não deve preencher `ads.price`.

- [ ] **IA-4. Fila sequencial com validação.**
  - Validar link, duplicados, título, descrição, categoria e vídeo.
  - Respeitar `enforce_ad_limit`, assinatura e estado da loja.

---

## 3. Correções aplicadas nesta ronda

Preencher após cada validação.

| Correção | Ficheiro | Teste | Estado |
|---|---|---|---|
| Trigger de anúncio ativo na compra | `supabase/migrations/115_correcao_pacotes_anuncios.sql` | Teste SQL transacional | Concluído e validado |
| Constraints de capacidade do pacote | `supabase/migrations/115_correcao_pacotes_anuncios.sql` | Teste SQL transacional | Concluído e validado |
| `starter` com 25 views/dia | `supabase/migrations/115_correcao_pacotes_anuncios.sql` | Consulta de produção | Concluído e validado |
| Limite de lojas por plano | `supabase/migrations/116_limite_lojas_por_plano.sql` | Teste local + transação de produção | Concluído e validado |
| Recompensa única dos pacotes | `supabase/migrations/117_recompensa_unica_pacotes.sql` | Teste local + transação de produção | Concluído e validado |

As migrações 115, 116 e 117 foram aplicadas em produção e registadas em `supabase_migrations.schema_migrations`.

---

## 4. Decisões pendentes

1. **“Plano 3 3 4”**: confirmar se significa `plano_3` e `plano_4`.
2. **Acesso das lojas `plano_3`/`plano_4`**: a IA cria anúncios de empresa no portal externo ou anúncios próprios no armazém?
3. **Starter**: confirmar 25/dia durante 4 dias. Alternativa: 20/dia durante 5 dias.
4. **Bancos e recebimentos**: configuração do admin em `AdminBancos` e `AdminRecebimentos`.
5. **Oferta do pacote**: configuração em `Pacotes` (preço de revenda e comissão).
6. **Rascunho vs publicação**: duas ações no botão ou publicação automática?

---

## 5. Registo de validações

| Data | Validação | Resultado |
|---|---|---|
| 2026-12-15 | `npm test` | Typecheck + 64 unit + 118 component passaram |
| 2026-12-15 | Auditoria de produção | 0 contas bancárias, 0 ofertas, 0 compras |
| 2026-12-15 | Migração 113 em produção | `purchase_package_v2` sem guarda de anúncio |
| 2026-12-15 | Migração 115 em produção | Aplicada e registada em `schema_migrations` |
| 2026-12-15 | P0-4 — compra sem anúncio | Rejeitada com `P0001` |
| 2026-12-15 | P0-4 — compra com anúncio inativo | Rejeitada com `P0001` |
| 2026-12-15 | P0-5 — `starter` | `25 × 4 = 100`; capacidade corrigida |
| 2026-12-15 | P0-6 — ativar pacote com 0 views | Rejeitado com `P0001` |
| 2026-12-15 | P0-6 — capacidade insuficiente | Rejeitada com `P0001` |
| 2026-12-15 | P1-1 — limite de lojas | 2.ª loja aceite, 3.ª rejeitada |
| 2026-12-15 | P1-2 — recompensa única | Global e `starter` ambos em 0,095 |
| 2026-12-15 | `npm test` após correções | 64 unit + 120 component passaram |

---

## 6. Respostas da auditoria de pendentes (2026-12-15)

Fotografia de produção no momento desta auditoria: `platform_bank_accounts` = 0, `store_payout_accounts` = 0,
`store_package_offers` = 0, pacotes ativos = 1 (`starter`), lojas = 1, anúncios = 1.

### P0-1 — Contas bancárias da plataforma

**Resposta:** o código existe e está operacional. O admin cria/edita em `AdminBanks`
(`src/pages/admin/AdminBanks.tsx`), que chama `admin_save_bank_account` e `admin_set_bank_status`
(migração `038_requisitos_plataforma.sql`). O trigger `enforce_platform_bank_limit` limita a 20 contas ativas
por país e método.

**O que falta:** apenas configurar uma conta real. Não é bloqueio de código.

**Risco encontrado:** o índice `platform_bank_preferred_idx` é único em `(country, currency)` para contas
preferenciais ativas, mas o RPC limpa o preferencial por `(country, method)`. Com IBAN e Multicaixa na mesma
moeda/país, marcar o segundo como preferencial pode violar o índice. Corrigir o índice para `(country, method)`
antes de usar os dois métodos no mesmo país.

### P0-2 — Contas de recebimento das lojas

**Resposta:** o fluxo é: a loja submete em `/app/loja/recebimentos` (`StorePayouts`) e o admin verifica em
`/admin/recebimentos` (`AdminPayouts`). `admin_review_payout_account` só decide contas já submetidas.

**O que falta:** a loja ainda não submeteu nenhuma conta (produção = 0). Sem conta `verified`, a compra de
pacotes falha com “A loja ainda não tem conta de recebimento verificada” quando o modelo de empresa está
desligado.

**Limitação:** `store_submit_payout_account` exige `is_store_member`; o admin não consegue criar/submeter a
conta por uma loja. Se o requisito for “o admin configura tudo”, é necessário permitir `can_finance` no RPC e
adicionar um formulário de admin com seletor de loja. Caso contrário, o processo correto é a loja submeter.

### P0-3 — Oferta ativa de pacote

**Resposta:** a oferta é por loja, criada em `/app/loja/pacotes` (`StorePackages`), com preço de revenda,
moeda e comissão. `store_save_package_offer` aceita `is_store_member` ou `can_finance`, e o trigger
`trg_validate_package_offer_margin` (migração 108) rejeita ofertas com margem negativa.

**O que falta:** nenhuma loja criou oferta (produção = 0). A loja `Tik Tok CashPay` é `house`; o admin
consegue configurar pela própria conta, mas não existe ecrã de admin para escolher outra loja. Se for
necessário configurar por loja, adicionar seletor de loja em `AdminPlansPackages` ou uma página de ofertas.

### P1-3 — Modelo de empresa

**Resposta:** `company_model_enabled = false` em produção. Quando ligado, `purchase_package_v2` usa
`platform_bank_accounts` (conta da empresa), mas `BuyPackage` mostra sempre `api.storePaymentAccount(...)`
(conta da loja). O API `companyPaymentAccount(country)` já existe, mas não é usado no checkout.

**Conclusão:** não ligar ainda. Primeiro:
1. criar as contas da plataforma (P0-1);
2. no `BuyPackage`, escolher `companyPaymentAccount` quando `terms.company_model_enabled` for verdadeiro;
3. alinhar a comissão: o modelo de empresa usa `store_partner_commission_pct` (10%), enquanto a tabela e os
   relatórios usam `store_package_offers.commission_pct`.

### P1-4 — `retention_pct` e `priority`

**Resposta:** `priority` é guardado em `subscription_plans` mas não é lido por `next_ad`; `retention_pct` é
copiado para `stores` e mostrado no admin, mas não entra em nenhum cálculo. Em produção todos os planos têm
`retention_pct = 50`.

**Decisão recomendada:**
- **Prioridade:** implementar em `next_ad` como desempate depois de pacote pago, externo e qualidade, com
  `left join subscription_plans sp on sp.code = s.plan_code` e `coalesce(sp.priority, 0) desc`.
- **Retenção:** remover do formulário/tabela de planos e do texto público, ou documentar que é apenas
  histórico. A comissão real é `store_package_offers.commission_pct`; manter duas percentagens é ambíguo.

### P1-5 — Comissão no assistente de preços

**Resposta:** `pricingFor` em `AdminPlansPackages` não passa `platformSharePct`; o cálculo assume 100% para a
plataforma. A receita real é `preço × (1 − comissão)`. O trigger 108 já usa a fórmula correta, por isso o
assistente pode mostrar “seguro” e o servidor rejeitar a oferta.

**Correção:** acrescentar `commissionPct` ao `PackagePricingInput` e passar
`platformSharePct: 100 - commissionPct`. Para cenário conservador, usar a maior comissão entre ofertas ativas
do pacote; sem ofertas, 0%. Fórmula de break-even:
`(views × recompensa − views × encargo) / (1 − comissão/100)`.

### P2-1 — Cartões de planos

**Resposta:** `PlanCards` mostra `ad_limit` e `daily_start_cap`, mas não mostra `max_stores` nem
`external_ad_limit`. Acrescentar os dois indicadores, ocultando `external_ad_limit` quando for 0.

### P2-2 — CTA dos planos

**Resposta:** o CTA aponta para `/registar` ou `/entrar` sem indicar o plano. `CreateStore` escolhe o plano
`is_featured` por omissão e não lê query string. Para pré-selecionar: `/registar?plan=<code>`, guardar o
parâmetro no registo e encaminhar para `/app/criar-loja?plan=<code>`; `CreateStore` lê `plan`.

### P2-3 — Seeds e nomes

**Resposta:** em produção o `starter` chama-se “Tik Tok 1”; no seed local chama-se “Starter”. Os outros seis
pacotes estão inativos com 0 views. Os planos têm nomes genéricos (“Plano 2/3/4”) e todos os `retention_pct`
estão em 50. Alinhar seed e produção numa migração 118: nome comercial do `starter`, capacidade dos pacotes
que forem ativados e nomes comerciais dos planos.

### P2-4 — CI SQL

**Resposta:** só existe `.github/workflows/pages.yml` (build e deploy). Não há workflow de testes. Adicionar
`ci.yml` com `npm ci`, `npm test` e `npm run test:sql`; o runner SQL usa Docker e aplica todas as migrações.
Criar testes específicos para 115, 116 e 117.

### Importador IA de anúncios

**Resposta:** não existe código de IA no projeto. O fluxo externo é manual (`ExternalAdPortal` preenche os
campos e `create_external_ad_request` grava o pedido). Desenho recomendado:

1. **Tabela** `ad_import_jobs` (`id`, `created_by`, `source_url`, `status`, `provider`, `extracted jsonb`,
   `error`, `created_at`, `approved_request_id`), com RLS por autor/admin.
2. **Edge Function** `ai-ad-import`: valida URL (https, sem IP privado/SSRF), descarrega e limpa HTML,
   envia texto a um fornecedor LLM com JSON Schema, devolve `company_name`, `company_description`,
   `products_description`, `benefits`, `location`, `video_url` sugerido e `risk_flags`.
3. **UI** em `ExternalAdPortal`/`ExternalAdsManager`: “Importar com IA”, pré-visualização editável e
   “Criar rascunho”. Nunca publicar automaticamente.
4. **Segurança:** limite por utilizador, timeout, tamanho máximo, auditoria, remoção de PII, revisão humana e
   fallback para preenchimento manual.
5. **MVP:** importar texto e pré-preencher o pedido externo; geração de vídeo fica para fase 2.

## 7. Próximo passo

P0-4, P0-5, P0-6, P1-1 e P1-2 estão concluídos e validados.

P0-1 é configuração do admin; P0-2 já permite submissão pelo admin por API, mas continua sem ecrã de loja;
P0-3 continua dependente da loja ou de um ecrã de admin.

P1-4 ficou implementado no backend para `priority`; `retention_pct` continua sem uso e precisa de decisão.

Depois seguem P1-3 (modelo de empresa) e P1-5 (comissão no preço assistido).

## 8. Implementação backend (2026-12-15)

Esta fase não alterou `src/`; a UI do importador foi feita na fase seguinte (secção 9).

### Migrações aplicadas em produção

| Versão | Conteúdo |
|---|---|
| `118_correcoes_backend_pendentes.sql` | Índice preferencial por `(country, method)`; admin financeiro pode submeter conta de recebimento por loja; `public_company_bank_account` usa o mesmo fallback da compra; `next_ad` desempata por `subscription_plans.priority`; revoga `EXECUTE` de funções de trigger das migrações 115/117. |
| `119_importador_ia_backend.sql` | Tabela `ad_import_jobs`, RLS, RPCs `create_ad_import_job`, `my_ad_import_jobs` e `admin_ad_import_jobs`. |
| `120_grants_importador_ia.sql` | `GRANT SELECT, INSERT, UPDATE` em `ad_import_jobs` para `service_role`, necessário à Edge Function. |
| `121_acesso_importador_ia.sql` | `can_use_ad_importer` e restrição de `create_ad_import_job` à administração, lojas house e planos com `external_ad_limit > 0`. |
| `122_nome_pacote_starter.sql` | Nome do pacote `starter` alinhado com o seed: “Tik Tok 1” → “Starter”. |
| `123_preco_minimo_pacotes.sql` | `deactivate_unsafe_ad_packages()`: desativa pacotes cujo preço não cobre o custo bruto das recompensas. |
| `124_importador_ia_seguranca.sql` | Endurecimento do importador IA (antes numerado como 122; renumerado para eliminar a colisão). Token de processamento, reivindicação atómica, bloqueio consultivo e revogação de INSERT/UPDATE diretos. |
| `125_protecao_margem_pacotes.sql` | Trigger `trg_validate_ad_package_margin`: bloqueia criar, ativar ou atualizar um pacote ativo abaixo do custo bruto, mesmo via `admin_save_package` com o assistente desligado. Corre depois da sincronização da recompensa. |
| `126_preco_assistido_custo_bruto.sql` | `admin_save_package` passa a calcular o mínimo com `total_views * reward_per_view_usd`; a cobrança à loja já não reduz o mínimo. |
| `127_fuso_declaracao_pagamento.sql` | A data de pagamento da declaração é comparada com o dia local de Angola, não com a data UTC. |

### Edge Function

`supabase/functions/ai-ad-import/index.ts` foi criada e publicada no projeto `ojlnkhtclzqmgdhlrmhq`
(`verify_jwt = true`). A função:

- autentica o utilizador e cria/retoma um job pelo RPC `create_ad_import_job`, com limite de 10/hora e auditoria;
- valida URL, resolve DNS A/AAAA, bloqueia IPv4/IPv6 privados (incluindo IPv4 mapeado em IPv6) e portas não permitidas;
- fixa a ligação ao IP validado, impede DNS rebinding e repete a validação em cada redirecionamento;
- limita a resposta a 1 MB e aplica tempo máximo à ligação, ao TLS e à leitura do corpo;
- limpa HTML e chama OpenRouter com `OPENROUTER_MODEL`;
- usa `openrouter/free` por omissão e tenta modelos gratuitos alternativos quando a resposta vem vazia;
- normaliza o JSON para `company_name`, `company_description`, `products_description`, `benefits`,
  `location`, `video_url` e `risk_flags`;
- grava `completed`/`failed` no job.

**Acesso:** administração, lojas house e lojas ativas cujo plano tenha `external_ad_limit > 0`.
Planos sem anúncios externos recebem `403` com uma mensagem explicativa.

**Credencial OpenRouter:** a nova chave foi validada (`/api/v1/key` → 200, free tier) e guardada no secret
`OPENROUTER_API_KEY`. `OPENROUTER_MODEL` está em `openrouter/free`.

### Testes

- `bash supabase/tests/run.sh`: suite completa passou (migrações 001–127 + testes 027–125).
- `npm run typecheck`: passou.
- `npm test`: 70 unitários + 120 componentes, todos passaram.
- QA do importador: `https://www.mozilla.org/en-US/` devolveu empresa, descrição, produtos, benefícios e
  localização; `https://example.com` devolveu dados após fallback.
- QA de acesso: sem loja → `403`; plano `loja_semestral` (`external_ad_limit = 0`) → `403`; `plano_3` → job
  criado e concluído.
- QA de RPCs: URL inválido → `400`; `my_ad_import_jobs` devolve o job do autor; `admin_ad_import_jobs` como
  utilizador normal → `403`.
- Limpeza: `ad_import_jobs = 0`, utilizadores QA = 0, lojas QA = 0.

### Ainda depende de frontend ou de decisão

- **P1-3:** `BuyPackage` continua a mostrar a conta da loja; não foi alterado por instrução.
- **P1-5:** o assistente de preços continua a assumir 100% da plataforma; o backend já tem a regra correta.
- **P2-1/P2-2:** cartões e CTA de planos continuam sem `max_stores`/`external_ad_limit` e sem pré-seleção.
- **P2-3:** o pacote `starter` já se chama “Starter”; nomes dos planos, capacidade dos pacotes inativos e
  câmbios continuam a precisar de decisão de produto.
- **P0-2/P0-3:** o admin já pode submeter a conta por API, mas não existe ecrã de admin para escolher a loja.

## 9. UI do importador IA (2026-12-15)

- `ExternalAdsManager` passou a ter o botão **Importar com IA** na oferta pública. O botão só aparece quando
  o frontend tem `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, porque a Edge Function exige sessão.
- O modal pede um URL, mostra pré-visualização com empresa, descrição, produtos, benefícios, localização e
  sinais de risco, e só preenche o formulário depois de o gestor clicar em **Usar estes dados**.
- O preenchimento é uma sugestão: título, descrição e benefícios continuam editáveis e só são gravados quando
  o gestor clica em **Guardar oferta**. Nada é publicado automaticamente.
- `TikTokCashPayApi.importAdFromUrl()` cria o job com `create_ad_import_job` e invoca `ai-ad-import` com o
  `job_id`; o resultado é normalizado antes de chegar à UI. O `LocalBackend` devolve uma mensagem clara por o
  importador só existir na versão online.
- A Edge Function devolve também `model` e aceita o cabeçalho `x-app-runtime`, enviado pelo cliente Supabase.
  Sem esse cabeçalho no CORS, o browser bloqueava a chamada com “Failed to send a request to the Edge Function”.
- QA de UI em produção com loja temporária `plano_3`: botão visível, `https://www.mozilla.org/en-US/` devolveu
  pré-visualização e o formulário ficou preenchido com Mozilla, descrição e benefícios. Utilizador, loja e jobs
  de QA foram apagados no fim.
- `npm run typecheck`, 70 testes unitários, 120 testes de componentes e `npm run build` passaram.
