# Resposta à auditoria de 22 de dezembro de 2026

## Resumo

Os bloqueadores de código identificados na auditoria foram corrigidos nesta entrega:

- distribuição de anúncios com reserva transacional de inventário e do limite diário;
- importador IA com limite de tentativas, intervalo entre tentativas e um trabalho ativo por utilizador;
- chamada ao OpenRouter com timeout e confirmação de que o PATCH do trabalho atualizou uma linha;
- documentos oficiais alinhados com o ciclo de 5 dias do relatório de pagamentos e o ciclo de 10 dias da declaração;
- CI atualizado para Node 24, versão Android alinhada com a web e backup Android desativado;
- testes SQL específicos para as migrações 126, 127, 128 e 129.

A produção continua a exigir uma verificação independente. As migrações `128` e `129` e a nova versão da Edge Function ainda não foram aplicadas neste ambiente por falta de um token de acesso ao projeto Supabase.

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
| `DOCKER="sudo docker" bash supabase/tests/run.sh` | passou, incluindo 126–129 |
| `node scripts/check_migrations.mjs` | 125 migrações, 125 versões únicas |

## Produção — o que falta provar

Sem token de acesso ao Supabase não foi possível executar nesta sessão:

- `supabase db push` das migrações `128` e `129`;
- deploy da Edge Function `ai-ad-import` atualizada;
- consulta atual a `supabase_migrations.schema_migrations`;
- confirmação das contas bancárias, ofertas ativas, compras, pagamentos e levantamentos reais;
- confirmação da configuração atual de Auth, MFA, HIBP e permissões de staff.

Consultas de verificação a executar com acesso de serviço:

```sql
select version
from supabase_migrations.schema_migrations
where version in ('123','124','125','126','127','128','129')
order by version;

select count(*) as pacotes_ativos_inseguros
from public.deactivate_unsafe_ad_packages();

select status, count(*)
from public.ad_import_jobs
group by status;

select count(*) as jobs_com_mais_de_3_tentativas
from public.ad_import_jobs
where attempts > 3;
```

O veredito de lançamento continua **NO-GO** até estas verificações serem executadas e registadas.
