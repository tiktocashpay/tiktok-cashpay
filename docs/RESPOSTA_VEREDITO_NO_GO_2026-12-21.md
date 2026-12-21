# Resposta ao veredito NO-GO — 2026-12-21

**Commits:** `515251a` (SSRF/margem), `63a1e51` (fuso) e o commit de documentação/deploy.
**Produção:** Supabase `ojlnkhtclzqmgdhlrmhq`
**Estado:** bloqueadores técnicos corrigidos e aplicados em produção; restam decisões comerciais, deploy Vercel e acesso de escrita ao GitHub.

## O que ficou resolvido

| Bloqueador do veredito | Estado | Evidência |
|---|---|---|
| SSRF no importador IA | **Corrigido** | `validateSourceUrl`, `assertPublicHost`, DNS A/AAAA, IPv6 completo (incluindo IPv4 mapeado, NAT64, 6to4 e Teredo), redirecionamentos manuais e ligação fixada ao IP validado. O cliente HTTP próprio impede DNS rebinding; a validação repete-se em cada salto. Teste local com Deno: HTTP, chunked, redirecionamento e HTTPS contra `example.com`; IPv6 validado nos testes unitários. |
| Limite de 1 MB ignorado | **Corrigido** | O importador rejeita páginas acima de 1 MB em vez de truncar. |
| Leitura do corpo sem limite temporal | **Corrigido** | `pinned_fetch` aplica 12 s à ligação, ao TLS e à leitura; `readLimited` tem um segundo limite de 5 s. |
| Jobs do importador sem reivindicação atómica | **Corrigido** | `claim_ad_import_job` usa `processing_token`; o Edge Function só continua se ganhar a reivindicação. |
| Limite por utilizador com corrida | **Corrigido** | `create_ad_import_job` usa `pg_advisory_xact_lock` e conta os jobs na mesma transação. |
| Utilizador podia inserir/atualizar jobs diretamente | **Corrigido** | `INSERT`/`UPDATE` revogados de `authenticated`; só `SELECT` e as RPCs `SECURITY DEFINER`. |
| Duas migrações com a versão `122` | **Corrigido** | O endurecimento do importador passou a `124_importador_ia_seguranca.sql`; `npm run check:migrations` falha se houver versões duplicadas. Ver `docs/RECONCILIACAO_MIGRACOES_2026-12-21.md`. |
| Pacote `starter` abaixo do custo | **Corrigido** | `deactivate_unsafe_ad_packages()` desativou o `starter` (7 590 AOA, 100 views, 9,50 USD de recompensa). O preço mínimo bruto passou a 8 740 AOA. |
| Regra de margem contornável com `p_price_assistant=false` | **Corrigido** | O trigger `trg_validate_ad_package_margin` (migração 125) bloqueia criar, ativar ou atualizar pacotes ativos abaixo do custo bruto. A migração 126 alinha `admin_save_package` com o mesmo mínimo. Testes SQL cobrem criação, edição, reativação e chamada direta do RPC. |
| Contas de QA/teste | **Verificado** | 6 utilizadores, 1 não confirmado; as contas temporárias desta sessão foram apagadas. |
| Migrações 123–127 em produção | **Aplicado** | `schema_migrations` contém `123` a `127`; `deactivate_unsafe_ad_packages()` devolveu 0 e a consulta de pacotes ativos abaixo do custo devolveu vazio. |
| Edge Function `ai-ad-import` endurecida | **Aplicado** | Versão 10, `verify_jwt=true`. QA em produção: `http://127.0.0.1/` → 400, redirecionamento para `http://127.0.0.1/` → 400, `https://example.com/` → 200 com extração. Utilizador, loja e jobs de QA apagados. |

## O que continua pendente

| Bloqueador | Motivo | Ação necessária |
|---|---|---|
| Identidade legal | `company_profile` continua com `legal_name`, `tax_id`, `address`, `email` e `phone` vazios. | Fornecer os dados e validar Termos/Privacidade com apoio jurídico. |
| Conta de recebimento e pagamentos | `platform_bank_accounts=0`, `store_payout_accounts=0`, `package_purchases=0`, `user_withdrawals=0`. | Configurar a conta oficial e testar pagamento → confirmação → entrega → levantamento. |
| Preço do `starter` | O pacote está inativo; a regra absoluta impede ativá-lo abaixo de 8 740 AOA (9,50 USD). | Decidir o preço comercial (≥ 8 740 AOA) ou manter inativo. |
| SMTP e confirmação de email | `mailer_autoconfirm=true`, sem SMTP. | Configurar SMTP e ativar confirmação. |
| Vercel atualizado | O domínio live ainda serve build antigo, sem CSP e com `/downloads/` no fallback. | Fazer deploy do build atual; o `vercel.json` do repositório já tem CSP e a exclusão de `/downloads/`. |
| GitHub | O token disponível continua sem `Contents: write` (403). | Fornecer token com escrita ou aplicar o bundle incremental `TikTok_CashPay_9_commits.bundle` sobre o bundle 8. |

## Testes executados

- `npm run typecheck`: OK.
- `npm run test:unit`: **70/70**.
- `npm run test:component`: **120/120** (37 ficheiros).
- `npm run build`: OK; 21 rotas pré-renderizadas.
- Suite SQL completa em Docker: **OK**, incluindo 085, 123, 124, 125 e 127.
- `npm run check:migrations`: **121 migrações, 121 versões únicas**.
- `npx deno check supabase/functions/ai-ad-import/index.ts`: **OK**.
- `pinned_fetch` com Deno: HTTP, chunked, redirecionamento e HTTPS reais **OK**; IPv6 coberto por testes unitários.
- Teste SSRF no Edge Function de produção: **OK** (`127.0.0.1` e redirecionamento bloquearam; `example.com` completou).
- `npm audit --audit-level=high`: 0 vulnerabilidades (verificação anterior).
