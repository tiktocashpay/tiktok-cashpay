# Consolidação — Planos, pacotes de anúncios e importador IA

**Data da auditoria:** 2026-12-15  
**Projeto:** TikTok CashPay (`ojlnkhtclzqmgdhlrmhq`)  
**Regra deste documento:** um ponto só é riscado depois de testado e validado.  
**Estado:** P0-4 a P0-6, P1-1 e P1-2 concluídos; P0-1 a P0-3 são configuração do admin; restantes P1/P2 pendentes.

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

## 6. Próximo passo

P0-4, P0-5, P0-6, P1-1 e P1-2 estão concluídos e validados.  
P0-1, P0-2 e P0-3 são configuração do admin (bancos, recebimentos e ofertas), não alterações de código.  
Depois seguem P1-3 (modelo de empresa), P1-4 (`retention_pct`/`priority`) e P1-5 (comissão no preço assistido).
