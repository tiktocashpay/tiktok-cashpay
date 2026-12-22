-- 132: a política de margem dos pacotes passa a ser uma decisão
-- administrativa explícita, com leitura e alteração auditadas.
-- O valor por omissão continua a ser proteção ativa.

alter table public.finance_settings
  add column if not exists package_margin_enforced boolean not null default true;

update public.finance_settings
set package_margin_enforced = true
where package_margin_enforced is null;

create or replace function public.enforce_ad_package_margin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rate numeric;
  v_enforced boolean;
begin
  select coalesce(package_margin_enforced, true)
  into v_enforced
  from public.finance_settings
  where id = 1;

  if not coalesce(v_enforced, true) then
    return new;
  end if;
  if not coalesce(new.is_active, false) then
    return new;
  end if;
  if coalesce(new.total_views, 0) <= 0 or coalesce(new.reward_per_view_usd, 0) <= 0 then
    return new;
  end if;

  select r.units_per_usd into v_rate
  from public.currency_rates r
  where r.currency = new.currency;

  if v_rate is null or v_rate <= 0 then
    raise exception 'Câmbio não configurado para %.', new.currency using errcode = '23514';
  end if;

  if new.price_amount / v_rate < new.total_views * new.reward_per_view_usd then
    raise exception
      'O pacote % não pode ficar ativo: o preço não cobre o custo bruto das recompensas.',
      new.code using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_ad_package_margin() from public, anon, authenticated;

create or replace function public.admin_package_margin_policy()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enforced boolean;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  select coalesce(package_margin_enforced, true)
  into v_enforced
  from public.finance_settings
  where id = 1;
  return coalesce(v_enforced, true);
end;
$$;

revoke all on function public.admin_package_margin_policy() from public, anon;
grant execute on function public.admin_package_margin_policy() to authenticated;

create or replace function public.admin_set_package_margin_policy(p_enforced boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  if not public.can_finance(auth.uid()) then
    raise exception 'Sem permissão financeira.' using errcode = '42501';
  end if;
  if p_enforced is null then
    raise exception 'Indique se a proteção de margem fica ativa.' using errcode = 'P0001';
  end if;

  select to_jsonb(s) into v_before
  from public.finance_settings s
  where id = 1;

  update public.finance_settings
  set package_margin_enforced = p_enforced,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;

  select to_jsonb(s) into v_after
  from public.finance_settings s
  where id = 1;

  perform public.write_audit(
    'finance.package_margin_policy',
    'finance_settings',
    null,
    'Política de margem dos pacotes',
    v_before,
    v_after
  );
end;
$$;

revoke all on function public.admin_set_package_margin_policy(boolean) from public, anon;
grant execute on function public.admin_set_package_margin_policy(boolean) to authenticated;

comment on column public.finance_settings.package_margin_enforced is
  'Quando true, o trigger impede ativar pacotes abaixo do custo bruto das recompensas.';
comment on function public.admin_set_package_margin_policy(boolean) is
  'Altera a política de margem com auditoria; requer can_finance e MFA.';

notify pgrst, 'reload schema';
