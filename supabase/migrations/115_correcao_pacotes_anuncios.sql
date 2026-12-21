-- 115: corrige a compra de pacotes e a capacidade dos pacotes ativos.
-- A migração 113 substituiu purchase_package_v2 e perdeu a guarda da 097:
-- a compra podia ficar sem anúncio ou com um anúncio não ativo.
-- Também impede ativar pacotes com zero views ou capacidade diária insuficiente.

-- O starter prometia 100 views em 4 dias com 20/dia (máximo 80).
-- Mantém os 4 dias e sobe para 25/dia, perfazendo as 100 views.
update public.ad_packages
set daily_views = 25,
    updated_at = now()
where code = 'starter'
  and total_views = 100
  and duration_days = 4
  and daily_views = 20;

do $$
declare
  v_row record;
begin
  for v_row in
    select code, total_views, daily_views, duration_days
    from public.ad_packages
    where is_active
      and (
        total_views <= 0
        or (daily_views > 0 and daily_views * duration_days < total_views)
      )
  loop
    raise exception 'Pacote ativo inválido: % (% views, %/dia, % dias). Corrija antes de aplicar a migração.',
      v_row.code, v_row.total_views, v_row.daily_views, v_row.duration_days
      using errcode = 'P0001';
  end loop;
end
$$;

alter table public.ad_packages
  drop constraint if exists ad_packages_active_views_check;
alter table public.ad_packages
  add constraint ad_packages_active_views_check
  check (not is_active or total_views > 0);

alter table public.ad_packages
  drop constraint if exists ad_packages_active_capacity_check;
alter table public.ad_packages
  add constraint ad_packages_active_capacity_check
  check (
    not is_active
    or daily_views = 0
    or daily_views * duration_days >= total_views
  );

alter table public.ad_packages
  drop constraint if exists ad_packages_daily_not_above_total_check;
alter table public.ad_packages
  add constraint ad_packages_daily_not_above_total_check
  check (daily_views = 0 or daily_views <= total_views);

create or replace function public._validate_ad_package_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active and new.total_views <= 0 then
    raise exception 'Um pacote ativo tem de ter pelo menos uma visualização.'
      using errcode = 'P0001';
  end if;
  if new.is_active and new.daily_views > 0 and new.daily_views * new.duration_days < new.total_views then
    raise exception 'Capacidade insuficiente: % visualizações/dia × % dias = %, mas o total é %.',
      new.daily_views, new.duration_days, new.daily_views * new.duration_days, new.total_views
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_ad_package_capacity on public.ad_packages;
create trigger trg_validate_ad_package_capacity
before insert or update of is_active, total_views, daily_views, duration_days
on public.ad_packages
for each row execute function public._validate_ad_package_capacity();

create or replace function public._validate_package_purchase_ad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ad public.ads;
begin
  if new.ad_id is null then
    raise exception 'Escolha um anúncio ativo para promover.' using errcode = 'P0001';
  end if;

  select * into v_ad from public.ads where id = new.ad_id;
  if v_ad.id is null then
    raise exception 'O anúncio escolhido não existe.' using errcode = 'P0001';
  end if;
  if not public.is_store_member(v_ad.store_id, new.buyer_id) then
    raise exception 'O anúncio escolhido não pertence à sua loja.' using errcode = 'P0001';
  end if;
  if v_ad.status <> 'active' then
    raise exception 'O anúncio escolhido tem de estar ativo.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_package_purchase_ad on public.package_purchases;
create trigger trg_validate_package_purchase_ad
before insert or update of ad_id, buyer_id
on public.package_purchases
for each row execute function public._validate_package_purchase_ad();

notify pgrst, 'reload schema';
