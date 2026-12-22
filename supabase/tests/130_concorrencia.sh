#!/bin/sh
# 130: concorrência real em duas sessões para next_ad e claim_ad_import_job.
# Executado dentro do contentor de testes, depois de todas as migrações.
set -eu

PSQL="psql -U postgres -q -v ON_ERROR_STOP=1"
USER_ID=00000000-0000-0000-0000-000000013001
STORE_ID=00000000-0000-0000-0000-0000000130a1
AD_ID=00000000-0000-0000-0000-0000000130b1
VIEWER=qa-130-viewer
JOB1=
JOB2=

cleanup() {
  $PSQL >/dev/null 2>&1 <<'SQL' || true
delete from public.ad_distributions where viewer_ref = 'qa-130-viewer';
delete from public.package_purchases where ad_id = '00000000-0000-0000-0000-0000000130b1';
delete from public.ads where id = '00000000-0000-0000-0000-0000000130b1';
delete from public.stores where id = '00000000-0000-0000-0000-0000000130a1';
delete from public.ad_import_jobs where created_by = '00000000-0000-0000-0000-000000013001';
delete from public.user_roles where user_id = '00000000-0000-0000-0000-000000013001';
delete from public.profiles where id = '00000000-0000-0000-0000-000000013001';
delete from auth.users where id = '00000000-0000-0000-0000-000000013001';
update public.ads a set status = b.status from public.qa_130_ads_backup b where a.id = b.id;
update public.distribution_rules r set frequency_cap_per_hour = b.frequency_cap_per_hour
from public.qa_130_rule_backup b where r.id = 1;
drop table if exists public.qa_130_ads_backup;
drop table if exists public.qa_130_rule_backup;
SQL
}
trap cleanup EXIT

$PSQL <<'SQL'
drop table if exists public.qa_130_ads_backup;
drop table if exists public.qa_130_rule_backup;
create table public.qa_130_ads_backup as select id, status from public.ads;
create table public.qa_130_rule_backup as
select frequency_cap_per_hour from public.distribution_rules where id = 1;

update public.ads set status = 'archived'
where id <> '00000000-0000-0000-0000-0000000130b1';
update public.distribution_rules set frequency_cap_per_hour = 1 where id = 1;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000013001', 'qa-concurrency-130@example.test', now(),
   '{"full_name":"QA Concurrency 130","country":"Angola","currency":"AOA","terms_accepted":true,"age_confirmed":true}'::jsonb)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000013001', 'admin')
on conflict do nothing;

insert into public.stores
  (id, owner_id, name, slug, description, country, status, ad_limit, daily_start_cap, plan_code, is_house)
values
  ('00000000-0000-0000-0000-0000000130a1', '00000000-0000-0000-0000-000000013001',
   'QA Concurrency 130', 'qa-concurrency-130', 'Loja de teste de concorrência.', 'Angola', 'active',
   10, 100, 'plano_3', false);

insert into public.ads
  (id, store_id, title, description, video_url, category, price, currency, status)
values
  ('00000000-0000-0000-0000-0000000130b1', '00000000-0000-0000-0000-0000000130a1',
   'QA Concurrency 130', 'Anúncio de teste de concorrência.', 'https://youtu.be/aqz-KE-bpKQ',
   'Tecnologia', 1000, 'AOA', 'active');

insert into public.package_purchases
  (buyer_id, store_id, package_id, ad_id, buyer_name, store_name, store_slug,
   package_name, package_code, amount, currency, status, views_total, views_remaining,
   duration_days, starts_at, expires_at)
select
  '00000000-0000-0000-0000-000000013001',
  '00000000-0000-0000-0000-0000000130a1',
  p.id, '00000000-0000-0000-0000-0000000130b1',
  'QA Concurrency 130', 'QA Concurrency 130', 'qa-concurrency-130',
  p.name, p.code, 1000, 'AOA', 'confirmed', 10, 10, 7,
  now() - interval '1 hour', now() + interval '7 days'
from public.ad_packages p
where p.code = 'basic';

delete from public.ad_distributions where viewer_ref = 'qa-130-viewer';
SQL

# Duas chamadas next_ad do mesmo espectador. A primeira mantém a transação
# aberta; a segunda tem de esperar pelo advisory lock e receber null.
$PSQL -At -c "select set_config('request.jwt.claim.sub', '$USER_ID', false); select set_config('request.jwt.claims', '{\"aal\":\"aal2\"}', false); begin; select public.next_ad('$VIEWER'); select pg_sleep(1.5); commit;" \
  > /tmp/qa_130_next_a.out 2> /tmp/qa_130_next_a.err &
A_PID=$!
sleep 0.4
$PSQL -At -c "select set_config('request.jwt.claim.sub', '$USER_ID', false); select set_config('request.jwt.claims', '{\"aal\":\"aal2\"}', false); select public.next_ad('$VIEWER');" \
  > /tmp/qa_130_next_b.out 2> /tmp/qa_130_next_b.err
wait "$A_PID"

if ! grep -q '"ad": {' /tmp/qa_130_next_a.out; then
  echo "130: a primeira chamada next_ad não entregou anúncio" >&2
  cat /tmp/qa_130_next_a.out /tmp/qa_130_next_a.err >&2
  exit 1
fi
if ! grep -q '"ad": null' /tmp/qa_130_next_b.out; then
  echo "130: a segunda chamada next_ad ultrapassou a frequência" >&2
  cat /tmp/qa_130_next_b.out /tmp/qa_130_next_b.err >&2
  exit 1
fi
COUNT=$($PSQL -At -c "select count(*) from public.ad_distributions where viewer_ref = '$VIEWER' and event = 'start';")
if [ "$COUNT" != "1" ]; then
  echo "130: esperava 1 distribuição, obteve $COUNT" >&2
  exit 1
fi

# Dois jobs do mesmo utilizador. A primeira sessão reivindica e mantém a
# transação aberta; a segunda tem de esperar e falhar com o limite por utilizador.
JOB1=$($PSQL -At -c "insert into public.ad_import_jobs (created_by, source_url) values ('$USER_ID', 'https://example.com/qa-130-1') returning id;")
JOB2=$($PSQL -At -c "insert into public.ad_import_jobs (created_by, source_url) values ('$USER_ID', 'https://example.com/qa-130-2') returning id;")

$PSQL -At -c "select set_config('request.jwt.claim.sub', '$USER_ID', false); select set_config('request.jwt.claims', '{\"aal\":\"aal2\"}', false); begin; select public.claim_ad_import_job('$JOB1'); select pg_sleep(1.5); commit;" \
  > /tmp/qa_130_claim_a.out 2> /tmp/qa_130_claim_a.err &
A_PID=$!
sleep 0.4
set +e
$PSQL -At -c "select set_config('request.jwt.claim.sub', '$USER_ID', false); select set_config('request.jwt.claims', '{\"aal\":\"aal2\"}', false); select public.claim_ad_import_job('$JOB2');" \
  > /tmp/qa_130_claim_b.out 2> /tmp/qa_130_claim_b.err
B_STATUS=$?
set -e
wait "$A_PID"

if [ "$B_STATUS" -eq 0 ] || ! grep -q 'Já tem uma importação em processamento' /tmp/qa_130_claim_b.err; then
  echo "130: a segunda reivindicação não foi bloqueada" >&2
  cat /tmp/qa_130_claim_b.out /tmp/qa_130_claim_b.err >&2
  exit 1
fi
ACTIVE=$($PSQL -At -c "select count(*) from public.ad_import_jobs where created_by = '$USER_ID' and status = 'processing';")
if [ "$ACTIVE" != "1" ]; then
  echo "130: esperava 1 job em processamento, obteve $ACTIVE" >&2
  exit 1
fi

echo "TikTok CashPay 130 CONCORRÊNCIA: OK"
