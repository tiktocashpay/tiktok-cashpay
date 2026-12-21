# Resposta ao veredito NO-GO — 2026-12-21

**Commit:** `4d4ef1c`
**Produção:** Supabase `ojlnkhtclzqmgdhlrmhq`
**Estado:** bloqueadores técnicos corrigidos; restam decisões comerciais e dois deploys.

## O que ficou resolvido

| Bloqueador do veredito | Estado | Evidência |
|---|---|---|
| SSRF no importador IA | **Corrigido** | `validateSourceUrl`, `assertPublicHost`, DNS A/AAAA, redirecionamentos manuais e bloqueio de IPv4/IPv6 privados. Teste real em produção: `http://127.0.0.1/` devolveu 400; `https://postman-echo.com/redirect-to?url=http://127.0.0.1/` devolveu 400. |
| Limite de 1 MB ignorado | **Corrigido** | O importador rejeita páginas acima de 1 MB em vez de truncar. |
| Jobs do importador sem reivindicação atómica | **Corrigido** | `claim_ad_import_job` usa `processing_token`; o Edge Function só continua se ganhar a reivindicação. |
| Limite por utilizador com corrida | **Corrigido** | `create_ad_import_job` usa `pg_advisory_xact_lock` e conta os jobs na mesma transação. |
| Utilizador podia inserir/atualizar jobs diretamente | **Corrigido** | `INSERT`/`UPDATE` revogados de `authenticated`; só `SELECT` e as RPCs `SECURITY DEFINER`. |
| Pacote `starter` abaixo do custo | **Mitigado** | `deactivate_unsafe_ad_packages()` desativou o `starter` (7 590 AOA, 100 views, 9,50 USD de recompensa). Não há pacotes ativos neste momento. |
| Contas de QA/teste | **Verificado** | 6 utilizadores, 1 não confirmado; as contas temporárias desta sessão foram apagadas. |

## O que continua pendente

| Bloqueador | Motivo | Ação necessária |
|---|---|---|
| Identidade legal | `company_profile` continua com `legal_name`, `tax_id`, `address`, `email` e `phone` vazios. | Fornecer os dados e validar Termos/Privacidade com apoio jurídico. |
| Conta de recebimento e pagamentos | `platform_bank_accounts=0`, `store_payout_accounts=0`, `package_purchases=0`, `user_withdrawals=0`. | Configurar a conta oficial e testar pagamento → confirmação → entrega → levantamento. |
| Preço do `starter` | O pacote está inativo para não vender abaixo do custo. | Definir preço igual ou superior a 8 740 AOA (9,50 USD) ou manter inativo. |
| SMTP e confirmação de email | `mailer_autoconfirm=true`, sem SMTP. | Configurar SMTP e ativar confirmação. |
| Vercel atualizado | O domínio live ainda serve build antigo, sem CSP e com `/downloads/` no fallback. | Fazer deploy do build atual; o `vercel.json` do repositório já tem CSP e a exclusão de `/downloads/`. |
| GitHub | O token disponível continua sem `Contents: write` (403). | Fornecer token com escrita ou aplicar o bundle `TikTok_CashPay_7_commits.bundle`. |

## Testes executados

- `npm run typecheck`: OK.
- `npm run test:unit`: **70/70**.
- `npm run test:component`: **120/120** (37 ficheiros).
- `npm run build`: OK; 21 rotas pré-renderizadas.
- Suite SQL completa em Docker: **OK**, incluindo 122 e 123.
- Teste SSRF real no Edge Function de produção: **OK** (IP direto e redirecionamento bloqueados).
- `npm audit --audit-level=high`: 0 vulnerabilidades (verificação anterior).
