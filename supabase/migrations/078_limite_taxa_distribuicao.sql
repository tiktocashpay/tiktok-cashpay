-- TikTok CashPay — 078 — Limite de taxa por IP/dispositivo para distribuição.
--
-- next_ad e record_ad_event continuam públicos para a audiência, mas o
-- viewer_ref vem do cliente. Este limite no servidor torna a rotação de
-- identificadores mais cara. O IP vem do proxy do Supabase/Cloudflare; em
-- chamadas SQL diretas não há headers e o limite é ignorado.

create table if not exists public.rpc_rate_limits (
  scope text not null,
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (scope, key, window_start)
);

create index if not exists rpc_rate_limits_window_idx
  on public.rpc_rate_limits (window_start);

alter table public.rpc_rate_limits enable row level security;
revoke all on table public.rpc_rate_limits from anon, authenticated;

create or replace function public._request_ip()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_headers jsonb;
  v_ip text;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return 'unknown';
  end;

  v_ip := coalesce(
    v_headers ->> 'cf-connecting-ip',
    v_headers ->> 'x-real-ip',
    split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)
  );

  return coalesce(nullif(trim(v_ip), ''), 'unknown');
end;
$$;

revoke all on function public._request_ip() from public, anon, authenticated;

create or replace function public._rate_limit_hit(
  p_scope text,
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if coalesce(trim(p_scope), '') = '' or coalesce(trim(p_key), '') = '' then
    return;
  end if;
  if p_limit <= 0 or p_window_seconds <= 0 then
    return;
  end if;

  delete from public.rpc_rate_limits
  where window_start < now() - interval '7 days';

  v_window := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.rpc_rate_limits (scope, key, window_start, hits)
  values (p_scope, left(p_key, 160), v_window, 1)
  on conflict (scope, key, window_start)
  do update set hits = public.rpc_rate_limits.hits + 1
  returning hits into v_hits;

  if v_hits > p_limit then
    raise exception 'Demasiados pedidos. Tente novamente mais tarde.' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public._rate_limit_hit(text, text, integer, integer)
  from public, anon, authenticated;

create or replace function public.trg_rate_limit_ad_distribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text;
begin
  if current_setting('request.headers', true) is null then
    return new;
  end if;

  v_ip := public._request_ip();
  if v_ip = 'unknown' then
    return new;
  end if;

  if new.event = 'start' then
    perform public._rate_limit_hit('ad_start_ip', v_ip, 300, 3600);
    perform public._rate_limit_hit('ad_start_viewer', new.viewer_ref, 60, 3600);
  elsif new.event = 'complete' then
    perform public._rate_limit_hit('ad_complete_ip', v_ip, 300, 3600);
    perform public._rate_limit_hit('ad_complete_viewer', new.viewer_ref, 60, 3600);
  end if;

  return new;
end;
$$;

revoke all on function public.trg_rate_limit_ad_distribution()
  from public, anon, authenticated;

drop trigger if exists trg_rate_limit_ad_distribution on public.ad_distributions;
create trigger trg_rate_limit_ad_distribution
  before insert on public.ad_distributions
  for each row execute function public.trg_rate_limit_ad_distribution();
