# Auditoria dos PDFs face ao produto implementado

Data: 2026-12-15  
Âmbito: TikTok CashPay/TikTok CashPay, arquivo `PUBLIX.7z`, documentos PDF e código em `master`  
Estado do código auditado: `6fdfac5`  
Produção: projeto Supabase `TikTok CashPay` (`ojlnkhtclzqmgdhlrmhq`), migrações `001`–`021` aplicadas

## 1. Resumo executivo

O produto atual implementa, com boa cobertura, o **marketplace TikTok CashPay** descrito nos documentos 1–7:
lojas independentes, assinatura semestral de 25 USD, pagamento direto das vendas à loja, moderação,
limites de anúncios, distribuição centralizada, métricas, contas bancárias da plataforma, auditoria e
separação de papéis.

Existem, porém, duas lacunas que impedem considerar o produto “completo” face aos PDFs:

1. **Conflito de definição do produto (P0).** O PDF de 15 páginas apresenta a **TikTok CashPay — Advertising &
   Rewards Platform**, com campanhas, pacotes pagos pelo utilizador, carteira, levantamentos e
   comissões de referral. Os documentos 1–7 e o código atual descrevem a **TikTok CashPay — marketplace de
   publicidade** com lojas e assinatura semestral. São dois modelos de negócio diferentes, não uma
   diferença de interface. É necessária uma decisão antes de continuar a implementar.
2. **Módulo financeiro exigido pelas Orientações (P0/P1).** O PDF “Orientações para desenvolvimento”
   exige um separador **Finanças**, dois cofres separados, finanças por loja, controlo de dívidas,
   validação de levantamentos e catálogo de vídeos gerido pelo administrador. Nada disso existe ainda
   no código, nas migrações ou nas rotas.

O produto atual **não deve** apresentar saldos, recompensas ou valores financeiros fictícios. Hoje
isso é respeitado: a área de recompensas diz explicitamente que depende de decisão comercial.

## 2. Fontes auditadas

### 2.1 Documentos

- `TikTok CashPay_Apresentacao_Institucional.pdf` — 15 páginas, conceito TikTok CashPay com pacotes e rewards.
- `TikTok CashPay_6_Documentos_PDF.zip` — documentos 01–06:
  - 01 apresentação institucional;
  - 02 modelo de negócio;
  - 03 especificação funcional;
  - 04 experiência e interfaces;
  - 05 painel administrativo;
  - 06 arquitetura Supabase.
- `TikTok CashPay_Interface_Usuario_Loja_Admin.pdf` — documento 07, interface dos três perfis.
- `TikTok CashPay_Orientacoes_Desenvolvimento.pdf` — requisitos adicionais de desenvolvimento, finanças e
  entregáveis.

Os PDFs 01–06 do ZIP são idênticos aos já existentes em `docs/TikTok CashPay_6_Documentos_PDF.zip`
(mesmos hashes SHA-256).

### 2.2 Código e produção

- Rotas: `src/App.tsx`.
- Navegação e permissões: `src/components/Shell.tsx`, `src/components/RequireAuth.tsx`.
- Modelo de dados: `supabase/migrations/001_schema.sql`.
- RLS: `supabase/migrations/002_rls.sql`, `009_member_store_scope.sql`, `016_finance_only_payment_data.sql`.
- Assinaturas e distribuição: `017_assinaturas_rotacao_distribuicao.sql`.
- Proteção da loja interna: `018_protecao_lojas_plataforma.sql`.
- Resumo financeiro restrito: `019_resumo_financeiro_restrito.sql`.
- Limites fora das vistas da loja: `020_limites_fora_das_vistas_da_loja.sql`.
- Relatórios/auditoria financeiros: `021_relatorios_auditoria_financeiros.sql`.
- UI: `src/pages/user`, `src/pages/store`, `src/pages/admin`.
- Empacotamento: `scripts/package_releases.py`.

## 3. Conformidade por documento

Legenda: **C** = conforme, **P** = parcial, **F** = em falta, **D** = decisão pendente, **N** = não aplicável.

### 3.1 Documento 01 — Apresentação institucional

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Marketplace com lojas independentes | C | `stores`, `store_members`, páginas públicas e painel da loja |
| Adesão proposta de 25 USD | C | `subscription_plans`, `store_join_payments`, `017` |
| Vendas pagas diretamente à loja | C | `store_sales`; não existe cobrança central |
| Distribuição centralizada | C | `next_ad`, `ad_distributions`, `AdminDistribution` |
| Áreas pública, loja, admin e audiência | C | rotas em `src/App.tsx` |
| Isolamento entre lojas | C | RLS e RPCs com `is_store_member` |
| Contas de recepção verificadas | C | `store_payout_accounts`, `AdminPayouts` |
| Só anúncios aprovados e elegíveis | C | `next_ad` filtra `active`; moderação em `admin_review_ad` |
| Sem promessa de rendimento garantido | C | textos públicos e área de recompensas |
| Validação jurídica/fiscal antes do lançamento | N | processo externo, não é código |

### 3.2 Documento 02 — Modelo de negócio

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Receita da plataforma separada da receita da loja | P | Há `store_join_payments` e `store_sales`, mas não há razão financeira/ledger que separe cofres |
| Taxa de adesão de 25 USD | C | plano `loja_semestral`, 6 meses, 25 USD |
| Conta bancária compatível com país/moeda | C | `platform_bank_accounts`, rotação diária em `017` |
| Comprovativo não confirma pagamento | C | `submit_join_proof` e `admin_review_join` |
| Reembolsos e divergências com estado próprio | P | `join_status.refunded` existe, mas não há fluxo administrativo de reembolso |
| Loja define anúncios e preços | C | `ads.price`, `store_create_ad` |
| Venda direta à loja | C | `store_sales`; sem gateway central |
| Comissão da TikTok CashPay não presumida | C | não há comissão implementada |
| Limite de anúncios definido pelo admin | C | `stores.ad_limit`, `admin_set_ad_limit` |
| Limite aplicado no servidor | C | trigger `enforce_ad_limit` |
| Ajuste de limite com motivo e histórico | C | `admin_set_ad_limit` + `write_audit` |
| Métricas de retenção/qualidade | C | `ad_metrics`, `store_metrics`, `AdminQuality` |
| Indicadores financeiros da plataforma | F | não há módulo de finanças/cofres |

### 3.3 Documento 03 — Especificação funcional

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Perfis visitante, utilizador, lojista, admin, moderador/suporte | C | `app_role`, `RequireAuth`, RLS |
| Criação de loja com nome, descrição, país | C | `CreateStore`, `create_store_request` |
| Apresentação de taxa e dados bancários | C | `JoinPayment`, `public_join_bank_accounts` |
| Comprovativo/referência/data | C | `submit_join_proof`, `JoinPayment` |
| Aprovação/rejeição com motivo | C | `admin_review_join` |
| Loja só ativa após confirmação | C | `admin_review_join` atualiza `stores.status` |
| Gestão de identidade da loja | C | `store_update` |
| Estados de anúncio e moderação | C | enum `ad_status`, `admin_review_ad` |
| Link de vídeo validado | P | allowlist YouTube/Vimeo/MP4; não há teste real de incorporação no servidor |
| Submissão antes da distribuição | C | `store_submit_ad`, `admin_review_ad` |
| Hub/ofertas e condições | C | `Marketplace`, `StorePublic`, `AdDetail` |
| Venda direta e estados de venda | C | `store_sales`, `store_set_sale_status` |
| Distribuição por disponibilidade, limite, frequência e qualidade | C | `next_ad`, `distribution_rules` |
| Evitar repetição excessiva | C | `next_ad` usa `last_served` e frequência |
| Evento rastreável por distribuição | C | `ad_distributions` |
| Estados padronizados | C | enums e `src/types.ts` |
| Loja não acede a dados de outra | C | RLS + `is_store_member` |
| Limite no servidor | C | `enforce_ad_limit` |
| Ações administrativas auditadas | C | `write_audit` nas RPCs administrativas |
| Links incompatíveis não declarados compatíveis | C | `parseVideoUrl` e `VideoEmbed` |
| Congelar API/modelo antes do desenvolvimento | D | não há versão formal de API; decisão de produto |

### 3.4 Documento 04 — Experiência e interfaces

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Direção visual azul-marinho/verde-lima | C | classes `navy`/`lime`, `src/styles.css` |
| Navegação pública e marketplace | C | `Landing`, `Marketplace`, `StoresPage`, `StorePublic`, `AdDetail` |
| Área do utilizador | P | perfil, atividade e pedidos; sem carteira/recompensas |
| Criar loja e pagamento de adesão | C | `CreateStore`, `JoinPayment` |
| Painel da loja | C | dashboard, anúncios, vendas, recebimentos, relatórios |
| Painel administrativo | P | faltam Finanças, dívidas, levantamentos e catálogo de vídeos |
| Componentes e estados explícitos | C | `Badge`, `EmptyState`, estados de erro |
| Mobile-first e acessibilidade | P | layout responsivo; não há auditoria formal de acessibilidade |
| Estados vazios sem métricas fictícias | C | `EmptyState` e textos de indisponibilidade |

### 3.5 Documento 05 — Painel administrativo

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Gestão de lojas e pedidos | C | `AdminStores` |
| Contas bancárias nacionais | C | `AdminBanks`, `admin_save_bank_account` |
| Verificação de pagamentos | C | `AdminPayments`, `admin_review_join` |
| Moderação de anúncios | C | `AdminModeration`, `admin_review_ad` |
| Motor de distribuição | C | `AdminDistribution`, `next_ad` |
| Relatórios de lojas, adesões, inventário e distribuição | C | `AdminReports` |
| Relatórios de qualidade | C | `AdminQuality`, `admin_reports` |
| Segurança e auditoria | P | auditoria com antes/depois; sem MFA e sem limites de exportação |
| Rotina operacional | N | processo humano, não implementado como funcionalidade |
| Finanças/cofres | F | não existe rota, tabela ou RPC |
| Dívidas de lojas e contacto WhatsApp | F | não existe |
| Validação de levantamentos | F | não existe |
| Catálogo de vídeos gerido pelo admin | F | admin só modera anúncios criados pelas lojas |

### 3.6 Documento 06 — Arquitetura Supabase

| Requisito | Estado | Evidência / observação |
|---|---|---|
| PostgreSQL, Auth, Storage e RPC | C | Supabase, `security definer`, bucket privado |
| Modelo de dados do marketplace | C | 14 tabelas em `001_schema.sql` |
| Relações essenciais | C | FKs e índices |
| RLS em tabelas acessíveis | C | `002_rls.sql` e migrações seguintes |
| Contas TikTok CashPay restritas | C | `016_finance_only_payment_data.sql` |
| Conta de recepção privada | C | `store_payout_accounts` + RLS |
| Operações privilegiadas atómicas | P | `for update` e verificações de estado; sem chaves de idempotência explícitas |
| Comprovativos privados e URLs assinadas | C | bucket `join-proofs`, `createSignedUrl(300)` |
| MIME/tamanho/extensão | C | `005_seed.sql`, `validateProofFile` |
| Índices, constraints e FKs | C | `001_schema.sql` |
| Não apagar pagamentos confirmados | P | sem política de delete; não há operação compensatória formal |
| Ambientes e testes | P | sem staging; smoke SQL depende de Docker e não foi executado nesta sessão |
| Ordem de implementação | P | fases 1–5 cobertas; fase 6 de hardening parcial |
| Ledger/carteira/campanhas | F | não existem tabelas |

### 3.7 Documento 07 — Interface do utilizador, lojas e administração

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Três experiências separadas | C | público, loja e admin |
| Utilizador descobre e vê anúncios | C | `Marketplace`, `AdDetail`, `Audience` |
| Atividade do utilizador | C | `Activity`, `my_activity` |
| Recompensas/carteira | D | `Activity` diz explicitamente que depende de decisão; não há implementação |
| Loja: adesão, painel, anúncios, vendas, recebimentos, relatórios | C | páginas em `src/pages/store` |
| Fluxo de venda direta | C | `StoreSales` |
| Admin: visão geral, lojas, pagamentos, bancos, moderação, distribuição, relatórios | C | páginas em `src/pages/admin` |
| Admin: finanças, dívidas, levantamentos | F | não existem |
| Segurança por perfil | C | `RequireAuth`/`RequireFinance`/RLS |
| Confirmações antes de ações críticas | C | modais em admin |
| Tabelas adaptáveis e filtros | P | tabelas simples; sem paginação progressiva |
| MFA administrativo | F | não implementado |

### 3.8 Orientações para desenvolvimento

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Site + aplicativo com mesma lógica e dados | C | mesma SPA, `AppGate`, PWA/HTMLtoApp |
| Três ZIPs de entrega | C | `scripts/package_releases.py`; existe também o ZIP completo |
| Separador “Finanças” | F | nenhuma rota `/admin/financas` |
| Preços dos anúncios configuráveis pelo admin | F | preço é definido pela loja em `ads.price`; não há tabela/UI de preços da plataforma |
| Dois cofres separados | F | não existem tabelas/RPCs de cofres |
| Movimentos financeiros e histórico auditável | P | `audit_logs` regista ações, mas não há razão de transações |
| Finanças próprias de cada loja | F | `StoreDashboard` mostra vendas, não obrigações/valores devidos |
| Controlo de lojas em dívida | F | não existe |
| Contacto WhatsApp e aviso de suspensão | F | não existe |
| Validação de pedidos de levantamento | F | não existe |
| Relatório de suspeita e comprovativos adicionais | F | não existe |
| Catálogo de vídeos gerido pelo admin | F | não existe |
| Ativar/desativar/retirar vídeos da distribuição | P | admin pode moderar/pausar anúncios, mas não gerir catálogo próprio |
| Validar incorporação do vídeo | P | allowlist + mensagem de erro; sem verificação remota |
| Não inserir credenciais reais | C | pacotes auditados; apenas `.env.example` |
| Não apresentar dados financeiros fictícios | C | estados vazios e avisos explícitos |
| Registar operações financeiras/administrativas | P | ações administrativas auditadas; finanças ainda não existem |
| Permissões adequadas | C | RLS + RPCs |
| Manter histórico de alterações | C | `audit_logs` |

### 3.9 Apresentação TikTok CashPay (15 páginas)

Esta apresentação descreve um produto diferente do marketplace atual.

| Requisito | Estado | Evidência / observação |
|---|---|---|
| Marca TikTok CashPay — Advertising & Rewards | F | código usa TikTok CashPay |
| Campanhas de anunciantes e parceiros | F | não existem tabelas/páginas de campanhas |
| Pacotes pagos pelo utilizador (Starter…VIP) | F | não existem pacotes, preços ou compras |
| Modalidade imediata e modalidade diária | F | não existem |
| Carteira com saldo pendente/aprovado/disponível | F | não existe |
| Levantamentos e histórico | F | não existe |
| Programa de parceiros/referral 5% | F | não existe |
| Motor de validação/reconciliação | P | há eventos de anúncio, mas não reconciliação de campanha/anunciante |
| Ledger de dupla entrada/idempotência | F | não existe |
| Multi-moeda e conversão | P | campos de moeda, sem conversão/cotação |
| Conformidade legal/fiscal | D | o próprio PDF diz que depende de validação externa |

## 4. Achados prioritários

### P0 — Bloqueadores de decisão

1. **Há dois produtos nos PDFs.** O deck TikTok CashPay (rewards/pacotes) e os documentos TikTok CashPay (marketplace/assinatura)
   não podem ser implementados como se fossem o mesmo produto. É necessário escolher:
   - **A:** manter TikTok CashPay marketplace e tratar o deck TikTok CashPay como conceito futuro;
   - **B:** pivotar para TikTok CashPay rewards e substituir o modelo de lojas/assinatura;
   - **C:** manter o marketplace e adicionar rewards como módulo separado, com regras financeiras próprias.

2. **O módulo Finanças exigido pelas Orientações não existe.** Não há rota, tabela, RPC, UI ou testes.
   Sem ele, os requisitos de cofres, dívidas, finanças da loja e levantamentos ficam todos em falta.

### P1 — Requisitos funcionais em falta

3. **Razão financeira/ledger.** O sistema actual tem pagamentos de adesão e vendas, mas não tem lançamentos
   imutáveis, saldos pendentes/aprovados/disponíveis, reservas ou conciliação.
4. **Dois cofres.** Não há separação entre lucro da plataforma e reserva para pagamentos.
5. **Finanças da loja.** O lojista vê vendas, mas não vê valores gerados, valores devidos a utilizadores,
   pagos, pendentes e histórico de obrigações.
6. **Dívidas e suspensão.** Não há lista de lojas em dívida, valores pendentes, histórico, WhatsApp ou aviso
   de bloqueio.
7. **Validação de levantamentos.** Não há pedidos de levantamento, comparação com atividade, relatório de
   suspeita, pedido de comprovativos ou decisão auditada.
8. **Catálogo de vídeos do admin.** O admin não adiciona/edita/desativa vídeos; apenas modera anúncios
   criados pelas lojas.
9. **Preços configuráveis.** O preço é por anúncio/loja; não há preços de plataforma geridos pelo admin.
10. **Reembolsos.** O estado `refunded` existe, mas não há operação administrativa para reembolsar ou
    compensar um pagamento.

### P2 — Hardening e qualidade

11. **MFA administrativo** não implementado.
12. **Limites/registo de exportações** não implementados.
13. **Idempotência explícita** ausente em operações de criação (vendas, pedidos, comprovativos).
14. **Verificação real de incorporação** de vídeos não é feita no servidor; a allowlist evita prometer
    URLs arbitrários, mas não testa disponibilidade.
15. **Paginação/carregamento progressivo** nas listas administrativas é limitado.
16. **Testes RLS automatizados** existem em `supabase/tests/999_smoke.sql`, mas o smoke não foi executado
    nesta sessão por falta de Docker; a verificação de produção foi feita por consultas ao schema.

## 5. Critérios de aceitação — evidência

| Critério | Estado | Evidência |
|---|---|---|
| Loja não acede a dados privados de outra loja | C | RLS `002`, `009`; `is_store_member` |
| Loja não ativa sem pagamento confirmado e aprovação | C | `admin_review_join` só ativa em `confirmed` |
| Limite de anúncios aplicado no servidor | C | trigger `enforce_ad_limit`; `017` |
| Vendas pagas diretamente à loja | C | `store_sales`; sem cobrança central |
| Só anúncios aprovados/elegíveis distribuídos | C | `next_ad` filtra `active`; `AdminModeration` |
| Ações administrativas auditadas | C | `write_audit` com antes/depois |
| Links incompatíveis não declarados compatíveis | C | `parseVideoUrl`, `VideoEmbed` |
| Sem credenciais reais nos ZIPs | C | auditoria dos pacotes; apenas `.env.example` |
| Sem valores financeiros fictícios | C | estados vazios e aviso de recompensas |

## 6. Testes e verificação executados

```text
npm run test
  typecheck: OK
  unit: 14 passed / 0 failed
  component: 11 passed / 0 failed

npm run build
  build: OK
  aviso: chunk principal com 662.68 kB (code-splitting recomendado)

SQL smoke local
  não executado: Docker indisponível neste ambiente

Produção
  migrações 001–021 aplicadas
  histórico remoto reparado
  schema verificado por consultas de leitura
  RLS ativo em subscription_plans/store_subscriptions
```

Estado de produção no momento da auditoria:

- 1 perfil (admin);
- 0 lojas;
- 0 anúncios;
- 0 pagamentos de adesão;
- 0 contas bancárias da plataforma.

A conta bancária continua por configurar; sem ela, a migração `015` impede novos pedidos de loja.

## 7. Roadmap recomendado

### Fase 0 — Decisão de produto

Fechar a escolha A/B/C acima e registar a decisão. Sem isto, qualquer implementação financeira corre o
risco de ser construída para o modelo errado.

### Fase 1 — Fundação financeira do marketplace

Se for mantido o modelo TikTok CashPay:

- tabela de lançamentos (`financial_ledger`) com débito/crédito, origem, estado e idempotency key;
- cofres `platform_profit` e `payment_reserve`, com saldos derivados de lançamentos, nunca editáveis à mão;
- `store_financial_obligations` para valores devidos/pagos/pendentes por loja;
- rota `/admin/financas` com cofres, movimentos, obrigações, dívidas e conciliação;
- rota `/app/loja/financas` só de leitura para o lojista;
- RPCs transacionais com `for update`, idempotência e auditoria antes/depois;
- testes de RLS, concorrência e duplicação.

### Fase 2 — Dívidas e levantamentos

- `store_debt_notices` com histórico, motivo, estado e contacto WhatsApp;
- `withdrawal_requests` + `withdrawal_reviews` com comparação de atividade, suspeita, comprovativos e decisão;
- notificações e estados explícitos no admin e na loja;
- testes de fluxo feliz e de suspeita.

### Fase 3 — Catálogo e preços

- catálogo de vídeos gerido pelo admin (`admin_video_catalog`);
- ativação/desativação/retirada da distribuição;
- tabela de preços configuráveis e histórico de alterações;
- validação de incorporação e disponibilidade.

### Fase 4 — TikTok CashPay rewards, apenas se for o modelo escolhido

- campanhas/anunciantes, pacotes, modalidades, carteira, levantamentos, referral e reconciliação;
- exige decisão jurídica, fiscal e económica antes de qualquer promessa de remuneração;
- não reutilizar o ledger do marketplace sem separar as obrigações.

## 8. Decisões que precisam do utilizador

1. O produto a construir é **TikTok CashPay marketplace** (documentos 1–7), **TikTok CashPay rewards** (deck de 15 páginas)
   ou um híbrido?
2. A marca final é **TikTok CashPay** ou **TikTok CashPay**?
3. Para a Fase 1, quais são as regras de cálculo dos valores devidos às lojas/utilizadores?
4. Quais são os meios, limites, taxas e prazos de levantamento?
5. Quais são as regras de dívida, suspensão e reativação?
6. Quais são os preços configuráveis dos anúncios e a sua base de cálculo?

Enquanto estas decisões não estiverem fechadas, a atitude correta é manter a UI atual sem valores
fictícios e não implementar promessas de recompensa.

## 9. Adenda — Fase 1 financeira implementada

Decisão do utilizador: **A — manter o marketplace TikTok CashPay e adicionar a fundação financeira**.

Implementado em 2026-12-15:

- migração `022_financas_base.sql`:
  - contas financeiras e dois cofres (`platform_profit`, `payment_reserve`);
  - transações e lançamentos imutáveis, com verificação de equilíbrio;
  - receita de assinatura confirmada lançada automaticamente;
  - obrigações financeiras por loja;
  - RLS e RPCs `admin_finance_summary`, `admin_transfer_to_reserve`,
    `admin_create_store_obligation`, `admin_set_store_obligation_status` e `store_finance`.
- rotas:
  - `/admin/financas` — cofres, lojas, obrigações e movimentos;
  - `/app/loja/financas` — vendas, assinaturas e obrigações da loja.
- UI e backend local/Supabase atualizados;
- testes de fundação financeira adicionados.

Ainda não implementado (Fases 2–4): dívidas com aviso WhatsApp, levantamentos e suspeitas,
catálogo de vídeos do admin, preços configuráveis, reembolsos e o modelo TikTok CashPay rewards.

Estado de aplicação: a migração `022` foi validada sintaticamente, mas **não foi aplicada à
produção nesta sessão** porque não está disponível um token de acesso Supabase com permissão de
escrita. A aplicação deve ser feita com `supabase db push` ou pelo SQL Editor antes de usar as
novas páginas em produção.
