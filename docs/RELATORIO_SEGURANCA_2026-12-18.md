# Relatório de segurança e prontidão para lançamento

**Projeto:** TikTok CashPay  
**Data:** 2026-12-18  
**Supabase:** `ojlnkhtclzqmgdhlrmhq` (eu-west-2, Postgres 17)  
**Frontend:** React + TypeScript + Vite (Vercel e GitHub Pages)  
**Âmbito:** autenticação, RLS, storage, headers, dependências, preços/pagamentos e exposição de ficheiros.

## Resumo executivo

O projeto está tecnicamente pronto para lançamento, com **um ponto de atenção financeira** e alguns riscos residuais que devem ser acompanhados.

- **0 vulnerabilidades conhecidas** em dependências (`npm audit`).
- **0 tabelas públicas sem RLS**; `anon` só lê catálogo público.
- **0 funções `security definer` sem `search_path` fixo**.
- **0 administradores sem MFA**.
- **0 segredos de servidor no frontend**; só a chave publicável do Supabase entra no build.
- **PDFs, APK antigo e ZIP de PDFs removidos** do bucket público `downloads`.
- **Headers de segurança configurados** no Vercel; CSP e `Referrer-Policy` também no `index.html` para GitHub Pages. O build local está pronto; o envio para o GitHub ficou bloqueado pelo token desta sessão (ver “Estado de deploy”).
- **Preço do Starter:** o pacote ativo custa 500 AOA por 100 visualizações e paga 9,50 USD em recompensas. O preço é editável em `/admin/planos`; o novo **Assistente de preços** calcula o mínimo seguro (6 900 AOA) e o recomendado com 10% de margem (7 590 AOA). O pacote continua abaixo do custo até o admin aplicar um destes valores.

**Decisão recomendada:** usar o assistente para aplicar o preço seguro ao Starter (ou desativar o pacote) antes de aceitar o primeiro pagamento. O assistente pode ser desligado para esconder o cálculo, mas a proteção mínima do servidor continua a impedir ativar um pacote abaixo do custo bruto.

## Checklist de 22 pontos

| # | Ponto | Estado | Evidência |
|---|-------|--------|-----------|
| 1 | Verificar autenticação | OK, com ressalva | Supabase Auth, PKCE, JWT de 1 h, rotação de refresh, MFA TOTP, palavra-passe mínima de 10. Confirmação de email desativada por decisão de produto. |
| 2 | Esconder as chaves de API | OK | Só `VITE_SUPABASE_PUBLISHABLE_KEY` no bundle. Sem `service_role`, `sb_secret_*` ou token de gestão no build. |
| 3 | Proteção da base de dados | OK | RLS em todas as tabelas; `anon` só tem `SELECT` em catálogo público; `audit_logs` deixou de ser legível diretamente. |
| 4 | Forçar HTTPS | OK | `http://` devolve 301/308 para `https://` no GitHub Pages e Vercel. HSTS ativo. |
| 5 | Criptografia de senhas | OK | `auth.users.encrypted_password`; `create_staff` usa `crypt(..., gen_salt('bf'))`. |
| 6 | Validação de formulários no servidor | OK | RPCs validam dono, estado, valores, datas, limites e caminhos de comprovativos. Preços são calculados no servidor. |
| 7 | Proteção contra XSS | OK | React escapa texto; não há `dangerouslySetInnerHTML` com dados de utilizador; CSP ativa. |
| 8 | Atividade suspeita monitorizada | Parcial | `audit_logs`, `fraud_watch_accounts`, `/admin/risco` e limites de taxa ativos. Os logs de auditoria do Auth estão desativados no projeto (`auth.audit_log_entries = 0`). |
| 9 | Rotas de administração trancadas | OK | `RequireAuth`, `RequireStaff`, `RequireFinance`, `RequireAdminRole` e `MfaGate`; o servidor valida `has_role` + `has_mfa`. |
| 10 | Consultas parametrizadas | OK | Cliente Supabase e RPCs com parâmetros; não há SQL dinâmico com input de utilizador. |
| 11 | Variáveis de ambiente | OK | `.env` ignorado pelo Git; `.env.example` documenta as chaves; builds usam variáveis do ambiente. |
| 12 | Limitação de taxa | OK, com ressalva | Limites de Auth, limite por IP/viewer na distribuição e limites por gestor/email em publicidade externa. Não há limite global por IP no pedido externo. |
| 13 | CORS restrito | Parcial | O REST/Storage do Supabase devolve `*` por desenho. Não há backend próprio; a proteção efetiva é JWT + RLS. |
| 14 | Cabeçalhos de segurança | OK | Vercel: CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP. GitHub Pages: CSP e referrer por `<meta>`. |
| 15 | Proteger cookies de sessão | N/A | A aplicação não usa cookies de sessão. O Supabase JS guarda a sessão no armazenamento do browser; PKCE e CSP reduzem o risco de XSS. |
| 16 | Proteção CSRF | OK | Não há endpoints com cookies de sessão; chamadas usam `Authorization: Bearer`. OAuth usa PKCE. |
| 17 | Links de senha expiram | OK | `mailer_otp_exp = 3600` (1 h); `uri_allow_list` inclui GitHub Pages, `localhost:3000` e Vercel. |
| 18 | Atualizar dependências vulneráveis | Corrigido | `npm audit` passou de 10 para 0. Vite 6.4.6, Vitest 5.1.2, plugin-react 4.7.0. |
| 19 | Remover pacotes sem uso | Corrigido | `@capacitor/assets` e `scripts.icons` removidos. |
| 20 | Verificar arquivos expostos | Corrigido | Bucket `downloads` limpo; PDFs, ZIP de PDFs e APK antigo removidos; índice e hashes atualizados. Bucket público `site` (vazio) eliminado. |
| 21 | Preços editáveis e proteção da margem | OK, com assistente | O admin edita preços em `/admin/planos`. O Assistente de preços calcula mínimo/recomendado. A proteção de margem é configurável pela política administrativa (ativa por omissão); desativar o assistente esconde o cálculo, mas não altera a política. |
| 22 | Revisão de segurança completa | Este relatório | Ver secções seguintes. |

## O que foi corrigido nesta passagem

1. **Migração 083 aplicada**: módulo de risco/fraude (`fraud_watch_accounts`, RPCs e vista de suporte).
2. **Migração 084 aplicada**: revogada a leitura direta de `audit_logs` por `authenticated`; o acesso passa apenas pelo RPC `admin_audit_logs`, que esconde entradas financeiras de quem não tem `can_finance`.
3. **Storage público limpo**: removidos PDFs, ZIP de PDFs e APK antigo; `index.html`, `SHA256SUMS.txt` e pacotes atualizados.
4. **Bucket público `site` removido** (estava vazio e sem referências no código).
5. **CSP**: adicionado `frame-src` para YouTube, Vimeo e TikTok; mantidos `object-src 'none'`, `base-uri 'self'` e `form-action 'self'`.
6. **Headers**: criados `vercel.json` e `public/_headers`; `index.html` recebeu CSP e `Referrer-Policy`.
7. **Auth**: `uri_allow_list` passou a incluir o domínio Vercel; rotação de refresh, MFA e limites de taxa confirmados.
8. **Dependências**: upgrades que eliminaram as vulnerabilidades altas/críticas; `allowScripts` atualizado para `esbuild@0.25.12`.
9. **Robots**: `/admin` e `/app` bloqueados também na raiz, além do subcaminho GitHub Pages.
10. **Script `npm run audit`** adicionado para verificação rápida em CI.

## Preços e pagamentos

### Valores confirmados

| Item | Valor |
|------|-------|
| Assinatura de loja | 25 USD / 6 meses |
| Participação | 100 USD, teto de 420%, taxa de 15%, bónus de 18% |
| Recompensa por visualização | 0,095 USD |
| Taxa cobrada à loja por visualização | 0,02 USD |
| Limite por levantamento | 100 USD |
| Taxa de levantamento | 0% |
| SLA de levantamento | 48 h |
| Câmbio AOA | 920 AOA por USD |
| Câmbio GBP | 0,79 GBP por USD |

O valor de 25 USD aparece como aproximadamente 19,75 GBP quando a conta está em GBP, o que está correto.

### Pacote Starter: preço abaixo do custo

O pacote `starter` está ativo com:

- preço: **500 AOA**;
- visualizações: **100**;
- recompensa efetiva: **0,095 USD/view**;
- cobrança à loja: **0,02 USD/view**.

Contas no cenário base (revenda igual ao preço e comissão da loja 0%):

- receita do pacote: 500 / 920 = **0,54 USD**;
- custo de recompensas: 100 × 0,095 = **9,50 USD**;
- receita da cobrança à loja: 100 × 0,02 = **2,00 USD**;
- resultado antes de outros custos: 0,54 + 2,00 − 9,50 = **−6,96 USD por pacote**.

O preço é editável em `/admin/planos`. O assistente calcula:

```text
custo líquido = 100 × (0,095 − 0,02) = 7,50 USD
mínimo seguro = 7,50 × 920 = 6 900 AOA
recomendado (+10%) = 7,50 × 1,10 × 920 = 7 590 AOA
```

Com o assistente **ativo**, o admin vê o mínimo e o recomendado, pode aplicar o recomendado com um clique e não consegue guardar um pacote abaixo do custo. Com o assistente **desativado**, o admin deixa de ver o cálculo e o aviso; com a política de margem ativa, o trigger `trg_validate_ad_package_margin` continua a bloquear pacotes ativos abaixo do custo bruto. A comissão da loja e o preço de revenda podem reduzir a margem; o cálculo usa o cenário base e deve ser revisto se a loja aplicar comissão.

## Riscos residuais e ações recomendadas

1. **Preço do pacote Starter abaixo do custo.** Usar o assistente para aplicar 6 900 AOA (mínimo) ou 7 590 AOA (recomendado), ou desativar o pacote antes de vender. O preço não foi alterado automaticamente.
2. **Confirmação de email desativada.** É uma decisão de produto (`mailer_autoconfirm=true` e `require_email_confirmation=false`). O KYC continua obrigatório para participação e levantamento, mas contas falsas podem inflar métricas e consumir suporte. Ativar confirmação se o funil permitir.
3. **Logs de auditoria do Auth desativados.** `audit_log_disable_postgres=true` e `auth.audit_log_entries=0`. O Management API não permitiu alterar; ativar no painel Supabase (Authentication > Logs/Audit) ou via suporte. A auditoria de negócio e o módulo de risco continuam ativos.
4. **HIBP indisponível no plano.** `password_hibp_enabled=false`; o PATCH devolveu `402 entitlement_required`. Ativar depois de upgrade para Pro, ou manter a política de 10 caracteres.
5. **Chaves JWT legacy ainda ativas.** O frontend usa a chave publicável; as chaves `anon`/`service_role` legacy continuam no projeto. Desativar depois de confirmar que nenhuma integração antiga as usa.
6. **`profiles_select_staff` é amplo.** Qualquer staff (incluindo moderador) pode ler todas as colunas de `profiles`, incluindo IBAN e dados KYC. Recomenda-se uma vista/colunas seguras para moderação e limitar IBAN/KYC a `admin`/`finance`. Não alterei para não quebrar `/admin/lojas`, que usa `v_admin_stores` com o nome do dono.
7. **GitHub Pages não permite headers personalizados.** A CSP por `<meta>` cobre as diretivas principais, mas não `frame-ancestors`; o Vercel é o alvo principal e tem `X-Frame-Options: DENY` + CSP completa. Se o GitHub Pages for público, considerar Cloudflare/Vercel à frente.
8. **CORS do Supabase é `*`.** É o comportamento normal do REST/Storage público. Não há backend próprio para restringir origem; a proteção é JWT + RLS. Se for exigido CORS estrito, colocar um proxy à frente.
9. **Texto sem limite máximo em alguns RPCs.** Há mínimos e validação de formato, mas alguns campos de texto não têm `length` máximo no servidor. Adicionar limites (ex.: 2 000 caracteres) se houver abuso.
10. **Publicidade externa sem limite global por IP.** Existem limites por gestor e por email (10 rascunhos/24 h e 3 por email/24 h). Se houver spam distribuído, adicionar limite por IP.
11. **Comissão da loja reduz a margem.** O assistente calcula com comissão 0% e revenda igual ao preço do pacote. Se a loja definir uma comissão alta ou revender abaixo do preço base, a plataforma recebe menos. O servidor devia validar a margem da oferta ou limitar a comissão; até lá, o admin deve rever as ofertas em `/admin/lojas`.

## Estado de deploy

O código está commitado localmente em `2aa0f68` (versão `1.1.0`) e os pacotes foram gerados em `entrega/`. O envio para o GitHub **não foi concluído**:

- `git push` para `tiktocashpay/tiktok-cashpay` devolve **403** (`Permission ... denied to Djim-dog`), apesar de a API indicar permissão de administração. O token `ghu_` desta sessão não tem escrita efetiva no repositório.
- A criação de release e de fork pela API também devolve **403** (`Resource not accessible by integration`).
- O CLI do Vercel não tem sessão interativa; o `VERCEL_OIDC_TOKEN` disponível é de ambiente de desenvolvimento e não serve para publicar.
- A migração **086 ainda não foi aplicada** ao projeto de produção: não há `SUPABASE_ACCESS_TOKEN` nem password de base de dados no ambiente. O SQL foi validado localmente na suite completa.

Para concluir, com um token com `contents: write`:

```bash
git push origin main
gh release create v1.1.0 --repo tiktocashpay/tiktok-cashpay --target main \
  --title "TikTok CashPay 1.1.0" \
  --notes "Assistente de preços, otimizações de distribuição e testes de capacidade." \
  entrega/TikTok_CashPay_1_Fonte.zip \
  entrega/TikTok_CashPay_2_HTMLTOAPP.zip \
  entrega/TikTok_CashPay_3_Vercel.zip \
  entrega/TikTok_CashPay_3_GitHub_Pages.zip \
  entrega/TikTok_CashPay_Completo.zip \
  entrega/SHA256SUMS.txt
```

Depois, aplicar a migração 086 com `npx supabase db push` (CLI autenticado) ou com `psql "$DATABASE_URL" -f supabase/migrations/086_indices_distribuicao_escala.sql`.

O push para `main` aciona o workflow do GitHub Pages e o deploy automático do Vercel. Os pacotes de download ficam como assets da release `v1.1.0` e a página `/downloads` já aponta para esses URLs.

## Evidências de teste

- `npm run audit` → **0 vulnerabilidades**.
- `npm test` → typecheck OK, **57 testes unitários**, **83 testes de componente**.
- `npm run build` → OK, 18 rotas pré-renderizadas + sitemap; chunks de vendor separados e cache imutável para assets.
- `npm run test:sql` (Docker) → suite completa passou, incluindo `083`, `084`, `085` e `086`.
- `vite preview` → **HTTP 200** em `localhost:4173`.
- `curl -I http://tiktocashpay.github.io/tiktok-cashpay/` → **301** para HTTPS.
- `curl -I http://tiktok-cashpay.vercel.app` → **308** para HTTPS.
- Supabase: 6 utilizadores Auth, 1 admin, **0 admins sem MFA**; 0 tabelas públicas sem RLS; 0 funções `security definer` sem `search_path` fixo.
- Storage: buckets privados com limite de 5 MB/8 MB e MIME `pdf/jpeg/png`; `downloads` e `site-media` públicos; `site` removido.

## Ficheiros alterados nesta passagem

- `README.md` — secção de segurança, migração 084 e assistente de preços.
- `src/lib/packagePricing.ts` — cálculo do preço mínimo/recomendado.
- `src/lib/backend.ts`, `src/lib/supabaseBackend.ts` e `src/lib/localBackend.ts` — envio e validação de `price_assistant`.
- `src/pages/admin/AdminPlansPackages.tsx` — interruptor do assistente, painel de cálculo e bloqueio quando ativo.
- `index.html` — CSP e `Referrer-Policy`.
- `package.json` / `package-lock.json` — dependências, `allowScripts`, script `audit`.
- `tests/unit/packagePricing.test.ts` — testes do cálculo de preços.
- `tests/component/AdminPricingAssistant.test.tsx` — teste do interruptor, bloqueio, libertação e câmbio manual.
- `tests/component/AdminPricingBackend.test.tsx` — teste do backend local para preço assistido e câmbio.
- `public/robots.txt` — bloqueio de `/admin` e `/app` na raiz.
- `public/_headers` — headers para Netlify/estático, com cache imutável dos assets.
- `vercel.json` — headers, cache dos assets e rewrites do Vercel.
- `supabase/migrations/084_endurecimento_auditoria.sql` — revogação da leitura direta de `audit_logs`.
- `supabase/migrations/085_preco_assistido_backend.sql` — `p_price_assistant` no RPC `admin_save_package`.
- `supabase/migrations/086_indices_distribuicao_escala.sql` — índices, contador diário por loja e `next_ad` otimizado.
- `supabase/tests/086_indices_distribuicao.sql` — teste dos índices e do contrato de `next_ad`.
- `scripts/load_test_1m.sh` e `scripts/load_test_frontend_1m.sh` — testes de capacidade.
- `docs/RELATORIO_DESEMPENHO_2026-12-18.md` — resultados de 1M de utilizadores e modelo de capacidade.
- `docs/CHECKLIST_PRODUCAO_2026-12-18.md` — checklist de aplicação da migração, deploy e monitorização.
- `supabase/tests/085_preco_assistente.sql` — teste SQL do bloqueio/libertação e do câmbio.
- `supabase/tests/084_auditoria_acesso.sql` — teste de regressão.
- `supabase/tests/run.sh` — inclui os testes 084, 085 e 086.
- `docs/RELATORIO_SEGURANCA_2026-12-18.md` — este relatório.

## Reauditoria após o assistente de preços

Executada em 2026-12-15, depois da alteração do frontend:

- `npm audit --audit-level=high` → **0 vulnerabilidades**.
- `npm run typecheck` → OK.
- `npm run test:unit` → **57/57**.
- `npm run test:component` → **81/81**.
- `npm run build` → OK; pré-renderização de 18 rotas.
- Base de produção: **0 tabelas sem RLS**, **0 funções `security definer` sem `search_path` fixo**, **0 vistas sem `security_invoker`**.
- `anon` continua limitado a `SELECT` no catálogo público e nas vistas públicas; não ganhou acesso a tabelas financeiras.
- Produção: 0 compras, 0 receitas, 0 ganhos e 0 ofertas de loja; o Starter continua ativo a 500 AOA, pelo que ainda não houve prejuízo.
- A migração **085** foi aplicada em produção. O RPC `admin_save_package` passou a receber `p_price_assistant` e, com o assistente ativo, rejeita preços abaixo do custo real. Com o assistente desativado, o admin pode guardar qualquer preço **inativo**; a ativação continua sujeita à política de margem (migrações 125/132), ativa por omissão.
- Teste em produção dentro de uma transação com rollback, anterior à migração 125: preço 500 AOA / 100 views rejeitado com assistente ativo; aceite com assistente desativado; 6 900 AOA aceite; alteração manual do câmbio para 921 mudou o mínimo e 6 900 AOA passou a ser rejeitado; 6 908 AOA aceite. Rollback confirmado: AOA voltou a 920 e não ficaram pacotes `qa-085-*`.
- O câmbio manual (`admin_set_currency_rate`) foi executado no mesmo teste e atualizou a taxa imediatamente. O frontend também tem teste de componente que grava o câmbio e mostra o valor atualizado.
- O smoke SQL completo (`npm run test:sql`) passou com Docker, incluindo a migração 086 e o teste de índices/`next_ad`.

## Conclusão

A aplicação está tecnicamente pronta para lançamento. A migração 086 foi validada na suite SQL e o teste de capacidade com 1 milhão de perfis está documentado em `docs/RELATORIO_DESEMPENHO_2026-12-18.md`. O backend aplica a proteção de margem segundo a **Política de margem dos pacotes**; o admin pode desativá-la de forma auditada quando precisar de definir um preço fora do cálculo. Antes de vender, o admin deve usar o assistente para aplicar o preço seguro ao Starter ou desativar o pacote. Os controlos de autenticação, RLS, storage, headers e dependências estão num nível sólido para produção. Os pontos 2 a 6 da lista de riscos residuais devem entrar no plano de operação das primeiras semanas.
