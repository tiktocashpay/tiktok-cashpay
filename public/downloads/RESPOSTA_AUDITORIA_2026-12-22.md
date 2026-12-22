# Resposta à auditoria de 22 de dezembro de 2026

## Resumo

Os bloqueadores de código identificados na auditoria foram corrigidos nesta entrega:

- distribuição de anúncios com reserva transacional de inventário e do limite diário;
- importador IA com limite de tentativas, intervalo entre tentativas e um trabalho ativo por utilizador;
- chamada ao OpenRouter com timeout e confirmação de que o PATCH do trabalho atualizou uma linha;
- documentos oficiais alinhados com o ciclo de 5 dias do relatório de pagamentos e o ciclo de 10 dias da declaração;
- CI atualizado para Node 24, versão Android alinhada com a web e backup Android desativado;
- testes SQL específicos para as migrações 126 a 137, incluindo concorrência real em duas sessões, atribuição de recompensa por UID e aportes de capital.

As migrações `128` a `137` foram aplicadas no projeto de produção e a Edge Function `ai-ad-import` foi publicada como versão 11. A verificação de produção encontrou, no entanto, configurações de Auth que mantêm o veredito **NO-GO** para lançamento público. As exigências de palavra-passe atual e reautenticação foram ativadas; a proteção HIBP foi recusada pela API por exigir plano Pro.

## Correções

### P1 — concorrência no `next_ad`

Migração `128_reserva_atomica_distribuicao.sql`.

O `next_ad` passou a:

1. selecionar um candidato;
2. bloquear a linha da loja com `FOR UPDATE`;
3. reler o limite diário e o contador do dia;
4. bloquear a linha da compra de pacote com `FOR UPDATE`;
5. reler `views_remaining`, datas e limite diário do pacote;
6. só depois inserir a distribuição e decrementar o saldo.

Se outra transação consumiu o saldo ou o limite, o candidato é excluído e a seleção repete. O teste `128_auditoria_reserva_atomica.sql` verifica que uma compra com uma visualização não é servida duas vezes e que o limite diário da loja não é ultrapassado.

### P1 — concorrência residual no `next_ad` e no importador

Migração `130_serializacao_concorrencia.sql`.

A auditoria seguinte encontrou duas corridas residuais que os testes sequenciais não detetavam:

- o `next_ad` verificava a frequência antes de bloquear loja/pacote e não a revalidava depois; dois pedidos do mesmo espectador podiam ultrapassar `frequency_cap_per_hour`;
- o `claim_ad_import_job` contava trabalhos ativos antes de bloquear o trabalho pedido; duas chamadas do mesmo utilizador podiam contar zero e reivindicar jobs diferentes.

A migração 130 adiciona:

1. `pg_advisory_xact_lock(hashtextextended('next_ad:' || p_viewer_ref, 0))` no início do `next_ad`, serializando todos os pedidos do mesmo espectador;
2. revalidação da frequência depois dos bloqueios de loja e pacote, imediatamente antes do `INSERT`;
3. `pg_advisory_xact_lock(hashtextextended(v_user::text, 0))` no `claim_ad_import_job`, antes da contagem de trabalhos ativos.

O teste `130_concorrencia.sh` abre duas sessões `psql` verdadeiramente concorrentes. A primeira mantém a transação aberta; a segunda tem de esperar pelo lock. O teste confirma uma única distribuição para o mesmo espectador e um único job em processamento para o mesmo utilizador.

### P1 — política de preços coerente

A proteção de margem passou a ser uma política administrativa explícita na migração `132`. O assistente de preços apenas calcula o mínimo e mostra o aviso. A política `finance_settings.package_margin_enforced` decide se o trigger bloqueia pacotes ativos abaixo do custo; começa ativa e cada alteração é registada na auditoria.

Em `/admin/planos` existem dois interruptores separados: **Assistente de preços** e **Política de margem dos pacotes**. Um pacote inseguro pode ser guardado como inativo; com a política ativa, a ativação continua bloqueada.

### P1 — identidade de audiência

Migração `131_identidade_audiencia_servidor.sql`.

- `ad_distributions.audience_ref` passa a ser a chave de frequência.
- Utilizadores autenticados usam `user:<uid>`.
- Anónimos usam `anon:<hash(IP + user-agent)>`.
- O `viewer_ref` do browser fica apenas como referência de dispositivo/reconciliação.
- O `record_ad_event` usa a mesma identidade de servidor para localizar o início e contar conclusões.

Validação de fronteira (22/12/2026): três chamadas reais ao RPC `next_ad` com `x-forwarded-for` `203.0.113.10`/`.11` e `x-real-ip` `203.0.113.20` devolveram o mesmo `audience_ref`; `cf-connecting-ip` foi rejeitado pelo Cloudflare com HTTP 403. O gateway normaliza ou ignora os cabeçalhos do cliente, pelo que o P1 fica fechado. Os dados temporários foram removidos.

### P0 — ciclo financeiro completo

O teste `134_ciclo_financeiro_completo.sql` executa, numa transação com rollback: compra de pacote, confirmação, distribuição, recompensa, carteira, pedido de levantamento, aprovação, financiamento da reserva, pagamento e histórico. Passou na suite local e foi executado contra a produção a 22/12/2026, com rollback e resultado `TikTok CashPay 134 CICLO FINANCEIRO: OK`; não deixou dados. A demonstração em staging com dados operacionais reais continua pendente.

### P1 — recompensa ligada ao UID autenticado (migração 135)

A migração `135_recompensa_uid_autenticado.sql` acrescenta `ad_distributions.user_id` e um trigger que o preenche com `auth.uid()` no servidor. A liquidação passou a procurar o perfil por esse UID, nunca por `viewer_ref`. O `viewer_ref` continua guardado para reconciliação de dispositivo, mas já não escolhe quem recebe. Distribuições anónimas ficam registadas para métricas e não geram recompensa.

O teste `135_auditoria_recompensa_uid.sql` cobre o caso de uma conta autenticada que inicia uma visualização com a referência de outra conta: a recompensa fica na conta autenticada e a outra conta não recebe nada. Cobre também uma distribuição anónima sem recompensa. O teste foi executado com rollback contra as funções publicadas em produção.

### P1 — perfis e staff

Migração `133_restringe_perfis_staff.sql`.

A política `profiles_select_staff` foi removida. Cada utilizador lê o próprio perfil; as funções administrativas continuam a aceder aos dados através de RPCs `security definer` com verificações próprias. Staff deixou de conseguir ler IBAN/KYC de todos os perfis por `select` direto.

### P1 — reprocessamento do importador IA

Migração `129_limite_reprocessamento_importador.sql`.

- máximo de 3 tentativas por trabalho;
- intervalo mínimo de 30 segundos entre tentativas falhadas;
- apenas um trabalho em processamento por utilizador;
- trabalhos concluídos continuam bloqueados;
- o contador de tentativas é incrementado no servidor.

A Edge Function `ai-ad-import` passou a usar `AbortSignal.timeout(30_000)` na chamada ao OpenRouter e o `finishJob` exige que o PATCH devolva uma linha. Uma execução antiga com token substituído recebe `409` em vez de sucesso falso.

### P1 — documentação comercial

Os DOC-02, DOC-03, DOC-05, DOC-07 e DOC-08 foram regenerados a partir de `scripts/generate_tiktok_documents.py`. O texto deixou de descrever o ciclo de 7–10 dias e passou a distinguir:

- relatório de pagamentos aos utilizadores a cada 5 dias;
- declaração de manutenção de 15% em ciclo de 10 dias;
- Certificado de Manutenção e bónus de 18% de capacidade durante 10 dias.

### P1/P2 — CI, Android e testes

- `.github/workflows/ci.yml` e `pages.yml`: Node 24.
- `android/app/build.gradle`: `versionCode 2`, `versionName 1.1.0`.
- `AndroidManifest.xml`: `android:allowBackup="false"`.
- novos testes SQL `126`, `127`, `128` e `129`, incluídos em `supabase/tests/run.sh`.

## Evidência local

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | passou |
| `npm run test:unit` | 70/70 |
| `npm run test:component` | 120/120 |
| `npm run build` | passou |
| `DOCKER="sudo docker" bash supabase/tests/run.sh` | suite completa não reproduzida nesta sessão (Docker indisponível); o teste 135 foi executado com rollback contra as funções de produção |
| `node scripts/check_migrations.mjs` | 128 migrações, 128 versões únicas |

## Produção — verificação executada

Aplicado no projeto `TikTok CashPay` (`ojlnkhtclzqmgdhlrmhq`):

| Item | Resultado |
| --- | --- |
| Migrações remotas | `086` confirmada; `123` a `135` presentes em `supabase_migrations.schema_migrations` |
| Recompensa por UID | `ad_distributions.user_id`, trigger `trg_set_ad_distribution_user_id` e liquidação por `auth.uid()` publicados; teste 135 executado com rollback |
| `next_ad` | `FOR UPDATE`, advisory lock por `audience_ref` e revalidação de frequência |
| `claim_ad_import_job` | definição contém limite `v_max_attempts` e advisory lock por utilizador |
| Permissões | `next_ad` para `anon`/`authenticated`; `claim_ad_import_job`, política de margem e perfis staff apenas `authenticated` |
| RLS | 66 tabelas públicas, 0 sem RLS, 90 políticas |
| Edge Function | `ai-ad-import` ACTIVE, versão 11, `verify_jwt=false` |
| Smoke test | `POST` sem sessão devolve `400 {"error":"Sessão necessária."}` |
| Conta bancária | 1 conta ativa (Angola/AOA, Multicaixa); `public_join_bank_availability('Angola')=true`; `ready_for_store_adhesion=true` |
| Prontidão | `ready_for_store_adhesion=true`, `ready_for_withdrawals=true`, `company_legal_complete=false`, `pending_kyc=0`, `admins_without_mfa=0` |
| Ciclo 134 | executado em produção com rollback; `TikTok CashPay 134 CICLO FINANCEIRO: OK` |
| Fronteira de IP | `x-forwarded-for`/`x-real-ip` não alteraram `audience_ref`; `cf-connecting-ip` devolveu 403 |
| Modelo de cofres | `company_model_enabled=true`; empresa 20/60/20, comissão de parceiro 10%, loja 15/60/25 |
| Dados | 6 utilizadores, 6 perfis, 1 loja, 1 anúncio, 0 compras, 0 levantamentos, 17 distribuições históricas, 0 dados QA |
| Função de limpeza | `deactivate_unsafe_ad_packages()` existe; 0 pacotes ativos, 0 compras confirmadas |
| Staff | 1 papel `admin` |

## Bloqueadores de Auth em produção

A configuração atual não cumpre o nível de segurança exigido para lançamento:

- `mailer_autoconfirm=true` — contas ficam ativas sem confirmar o email;
- `password_hibp_enabled=false` — a API devolve `402 entitlement_required`; a proteção HIBP exige plano Pro ou superior;
- `security_update_password_require_current_password=true` — ativado;
- `security_update_password_require_reauthentication=true` — ativado;
- `security_captcha_enabled=false`;
- `site_url=https://tiktocashpay.github.io/tiktok-cashpay` — o domínio de produção ainda é o GitHub Pages.

O MFA TOTP está ativo (`mfa_totp_enroll_enabled=true`, `mfa_totp_verify_enabled=true`) e `mfa_allow_low_aal=false`.

Estas alterações de Auth são decisões de operação e não foram aplicadas sem confirmação. O veredito de lançamento continua **NO-GO** até serem revistas e até existir validação com dados reais.

## Modelo de cofres ativado

A 22/12/2026 o modelo empresa → cofres foi ativado em produção com os valores já configurados:

- empresa: 20% imposto, 60% participantes, 20% lucro;
- comissão de parceiro: 10% do valor da compra, debitada ao lucro da empresa e creditada ao lucro da loja;
- loja: 15% declaração, 60% clientes, 25% lucro.

O teste `134_ciclo_financeiro_completo.sql` foi atualizado para o modelo empresa e voltou a passar em produção com rollback (`TikTok CashPay 134 CICLO FINANCEIRO: OK`). O teste confirma imposto de 12.000 AOA, participantes de 36.000 AOA, lucro da empresa de 6.000 AOA e comissão de parceiro de 6.000 AOA numa compra de 60.000 AOA.

## Reserva inicial financiada

A migração `136_aportes_capital_reserva.sql` separa capital de receita: cria a conta `owner_capital`, a tabela `capital_contributions` e a RPC `admin_record_capital_contribution`. O capital entra no lucro da plataforma com contrapartida de capital e só depois é transferido para a reserva.

A 22/12/2026 foram registados os aportes declarados pelo operador e transferidos para a reserva:

| Moeda | Aporte | Reserva |
|---|---:|---:|
| AOA | 5.000.000,00 | 5.000.000,00 |
| USD | 6.000,00 | 6.000,00 |
| BRL | 1.000.000,00 | 1.000.000,00 |
| GBP | 1.000.000,00 | 1.000.000,00 |
| MZN | 3.000.000,00 | 3.000.000,00 |

Referência usada: `Aporte inicial 2026-12-22 — declaração do operador`. Os extratos bancários devem ser conciliados com estes valores. `platform_launch_readiness()` passou a devolver `reserve_funded_currencies=5` e `ready_for_withdrawals=true`.

O teste `136_aportes_capital_reserva.sql` passou em produção com rollback (`TikTok CashPay 136 APORTES DE CAPITAL: OK`).

## Dados societários registados

A migração `137_perfil_legal_empresa.sql` acrescentou ao `company_profile` os campos `company_type`, `registered_office`, `sic_code` e `director_name`, e atualizou o formulário administrativo.

A 22/12/2026 foi gravado:

| Campo | Valor |
|---|---|
| Razão social | TIK TOK CASHPAY LTD |
| Tipo | Private company limited by shares |
| Sede registada | Terrace, London, ZZ1 1ZZ, England |
| SIC | 73110 — Advertising agencies |
| Diretor | Michael Kim |
| Email | info@cashpay.uk |
| Telefone | +44 20 7946 0018 |

O teste `137_perfil_legal_empresa.sql` passou em produção com rollback (`TikTok CashPay 137 PERFIL LEGAL: OK`).

`company_legal_complete` continua `false` porque falta o número de registo/identificação fiscal da empresa no `company_profile`. A pesquisa pública da Companies House por `TIK TOK CASHPAY LTD` e `TITIK CASHPAY LTD` não devolveu correspondência exata a 22/12/2026; o nome e o número de registo têm de ser confirmados antes do lançamento.

## Pendentes operacionais após a conta bancária

A conta bancária ativa resolve a adesão de lojas, mas não fecha sozinha o lançamento:

- **Dados legais da empresa** — razão social, tipo, sede, SIC, diretor, email e telefone já estão preenchidos; falta o número de registo/identificação fiscal. Confirmar também se “Terrace, London, ZZ1 1ZZ” é a morada completa da sede registada e se o nome registado é `TIK TOK CASHPAY LTD`.
- **Contas bancárias por moeda** — só existe registo ativo da conta AOA em `platform_bank_accounts`; as contas USD, BRL, GBP e MZN ainda não estão registadas para adesão de lojas nessas moedas.
- **Titular da conta** — o titular atual é um nome de utilizador e a etiqueta é “Conta secundária AIRTM”; confirmar se é a conta da empresa, o IBAN/telemóvel correto e marcar `is_preferred` quando aplicável.
- **Email e captcha** — o operador decidiu adiar SMTP, captcha e HIBP nesta fase. `mailer_autoconfirm` continua ativo; fica como risco aceite e documentado. HIBP exige plano Pro.
- **Domínio** — `site_url` ainda aponta para GitHub Pages; migrar para o domínio final antes de produção.
- **Staging** — o ciclo 134 passou em produção com rollback, mas falta a demonstração com dados operacionais reais em staging.
