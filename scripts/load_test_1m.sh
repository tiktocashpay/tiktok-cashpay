#!/usr/bin/env bash
# Teste de capacidade com uma base de 1 milhão de utilizadores.
# Não aponta para produção: cria um Postgres local isolado em Docker.
#
# Uso:
#   bash scripts/load_test_1m.sh
#   DOCKER="sudo -n docker" bash scripts/load_test_1m.sh
#
# O teste executa 100 mil sessões de distribuição (5 mil por cliente, 20 clientes)
# contra 1 milhão de perfis e 1 milhão de distribuições históricas. O resultado
# serve para medir o custo por sessão e estimar a capacidade; não é uma prova de
# 1 milhão de utilizadores simultâneos numa única máquina.
set -euo pipefail

DOCKER=${DOCKER:-docker}
CONTAINER=${CONTAINER:-tiktok-cashpay-load-1m}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${OUT:-$ROOT/entrega}
REPORT=$OUT/perf_backend_1m.txt
mkdir -p "$OUT"

cleanup() {
  $DOCKER rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "→ a iniciar Postgres local"
$DOCKER run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=postgres \
  postgres:16-alpine >/dev/null

for _ in $(seq 1 30); do
  if $DOCKER exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

$DOCKER cp "$ROOT/supabase/tests/000_bootstrap.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/migrations/." "$CONTAINER":/tmp/migrations/

$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/000_bootstrap.sql
for path in $(find "$ROOT/supabase/migrations" -maxdepth 1 -name '*.sql' | sort); do
  $DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f "/tmp/migrations/$(basename "$path")" >/dev/null
done

echo "→ a criar 1 milhão de utilizadores, anúncios e distribuições"
$DOCKER exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 <<'SQL' >/tmp/load_1m_seed.log
\timing on
set maintenance_work_mem = '512MB';
set synchronous_commit = off;

alter table auth.users disable trigger on_auth_user_created;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('00000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid,
       'user' || g || '@example.com',
       now(),
       jsonb_build_object('full_name', 'User ' || g, 'country', 'Angola')
from generate_series(1, 1000000) g;
alter table auth.users enable trigger on_auth_user_created;

insert into public.profiles (id, full_name, email, country, viewer_ref)
select u.id, u.raw_user_meta_data->>'full_name', u.email, 'Angola', 'viewer-' || u.email
from auth.users u;

insert into public.stores
  (owner_id, name, slug, description, country, status, ad_limit, is_house, daily_start_cap, subscription_expires_at)
select p.id, 'Perf Store', 'perf-store', 'Loja de teste de carga com um milhão de utilizadores.', 'Angola',
       'active', 100, true, 100000, null
from public.profiles p
where p.email = 'user1@example.com';

alter table public.ads disable trigger enforce_ad_limit;
insert into public.ads
  (store_id, title, description, video_url, category, price, currency, status, approved_at)
select s.id, 'Anúncio ' || g, 'Anúncio de teste de carga.', 'https://cdn.example.com/perf/' || g || '.mp4',
       'Tecnologia', 1000, 'AOA', 'active', now()
from public.stores s, generate_series(1, 100) g
where s.slug = 'perf-store';
alter table public.ads enable trigger enforce_ad_limit;

insert into public.ad_metrics (ad_id, impressions, starts, completions, abandonments, complaints, avg_watched_seconds)
select a.id, 10000, 5000, 4000, 800, 20, 12
from public.ads a
join public.stores s on s.id = a.store_id
where s.slug = 'perf-store';

-- Distribuições históricas: o dia atual começa vazio para o teste de 100 mil
-- sessões não bater no limite diário de 100 mil antes do fim.
alter table public.ad_distributions disable trigger apply_ad_event;
alter table public.ad_distributions disable trigger trg_rate_limit_ad_distribution;
alter table public.ad_distributions disable trigger bump_distribution_daily_counter;

create temp table perf_ads as
select id, store_id, row_number() over (order by id) as rn
from public.ads a
where a.store_id = (select id from public.stores where slug = 'perf-store');

insert into public.ad_distributions (ad_id, store_id, event, watched_seconds, viewer_ref, created_at)
select p.id, p.store_id, 'start', 0, 'viewer-user' || g || '@example.com',
       now() - interval '2 days' - (random() * interval '28 days')
from generate_series(1, 1000000) g
join perf_ads p on p.rn = (g % 100) + 1;

alter table public.ad_distributions enable trigger apply_ad_event;
alter table public.ad_distributions enable trigger trg_rate_limit_ad_distribution;
alter table public.ad_distributions enable trigger bump_distribution_daily_counter;

insert into public.distribution_daily_counters (day, store_id, starts)
select (d.created_at at time zone 'Africa/Luanda')::date, d.store_id, count(*)
from public.ad_distributions d
where d.event = 'start'
group by 1, 2
on conflict (day, store_id) do update set starts = excluded.starts;

analyze auth.users;
analyze public.profiles;
analyze public.stores;
analyze public.ads;
analyze public.ad_metrics;
analyze public.ad_distributions;
analyze public.distribution_daily_counters;

select (select count(*) from public.profiles) as profiles,
       (select count(*) from public.ads) as ads,
       (select count(*) from public.ad_distributions) as distributions;
SQL

cat >/tmp/next_ad_bench.sql <<'SQL'
\set v random(1, 1000000)
select public.next_ad('bench-' || :client_id || '-' || :v);
SQL

cat >/tmp/profile_bench.sql <<'SQL'
\set v random(1, 1000000)
select id from public.profiles where viewer_ref = 'viewer-user' || :v || '@example.com';
SQL

$DOCKER cp /tmp/next_ad_bench.sql "$CONTAINER":/tmp/next_ad_bench.sql
$DOCKER cp /tmp/profile_bench.sql "$CONTAINER":/tmp/profile_bench.sql

{
  echo "TikTok CashPay — teste de capacidade"
  echo "Data: $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  echo "Base: 1.000.000 perfis, 100 anúncios ativos, 1.000.000 distribuições históricas"
  echo
  echo "== next_ad: 100.000 sessões, 20 clientes =="
  $DOCKER exec "$CONTAINER" pgbench -n -c 20 -j 4 -t 5000 -P 10 \
    -f /tmp/next_ad_bench.sql -U postgres postgres 2>&1
  echo
  echo "== leitura de perfil: 100.000 consultas, 20 clientes =="
  $DOCKER exec "$CONTAINER" pgbench -n -c 20 -j 4 -t 5000 -P 10 \
    -f /tmp/profile_bench.sql -U postgres postgres 2>&1
  echo
  echo "== estado final =="
  $DOCKER exec "$CONTAINER" psql -U postgres -Atc \
    "select 'profiles='||count(*) from public.profiles union all select 'distributions='||count(*) from public.ad_distributions union all select 'today_counter='||coalesce(sum(starts),0) from public.distribution_daily_counters where day=(now() at time zone 'Africa/Luanda')::date;"
} | tee "$REPORT"

echo
echo "Relatório: $REPORT"
