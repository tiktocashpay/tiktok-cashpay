-- TikTok CashPay — 052 — Verificação de conta em 5 minutos e câmbios públicos
-- A conta normal passa a ter 5 minutos de verificação. O perfil de anunciante
-- mantém os 5 minutos definidos na criação da primeira loja.

create or replace function public.account_verification_state()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'account_until', p.created_at + interval '5 minutes',
    'advertiser_until', p.advertiser_verification_until,
    'account_seconds', greatest(0, floor(extract(epoch from (p.created_at + interval '5 minutes' - now())))::int),
    'advertiser_seconds', greatest(0, floor(extract(epoch from (coalesce(p.advertiser_verification_until, now()) - now())))::int)
  )
  from public.profiles p
  where p.id = auth.uid();
$$;

grant execute on function public.account_verification_state() to authenticated;

create or replace function public.enforce_store_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_remaining int;
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'finance') then
    return new;
  end if;

  select * into v_profile from public.profiles where id = new.owner_id;
  if not found then
    return new;
  end if;

  if now() < v_profile.created_at + interval '5 minutes' then
    v_remaining := ceil(extract(epoch from (v_profile.created_at + interval '5 minutes' - now())) / 60)::int;
    raise exception 'Conta em verificação interna. Faltam % minuto(s).', v_remaining
      using errcode = 'P0001';
  end if;

  update public.profiles
    set advertiser_verification_until = coalesce(advertiser_verification_until, now() + interval '5 minutes')
    where id = new.owner_id;

  return new;
end;
$$;

drop trigger if exists enforce_store_verification on public.stores;
create trigger enforce_store_verification
  before insert on public.stores
  for each row execute function public.enforce_store_verification();

create or replace function public.enforce_ad_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_remaining int;
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'moderator') then
    return new;
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if not found then
    return new;
  end if;

  if v_profile.advertiser_verification_until is not null
     and now() < v_profile.advertiser_verification_until then
    v_remaining := ceil(extract(epoch from (v_profile.advertiser_verification_until - now())) / 60)::int;
    raise exception 'Perfil de anunciante em verificação. Faltam % minuto(s).', v_remaining
      using errcode = 'P0001';
  end if;

  if v_profile.advertiser_verification_until is null
     and now() < v_profile.created_at + interval '5 minutes' then
    v_remaining := ceil(extract(epoch from (v_profile.created_at + interval '5 minutes' - now())) / 60)::int;
    raise exception 'Conta em verificação interna. Faltam % minuto(s).', v_remaining
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_ad_verification on public.ads;
create trigger enforce_ad_verification
  before insert on public.ads
  for each row execute function public.enforce_ad_verification();

-- O default da plataforma é Reino Unido/GBP. Angola/AOA continua disponível
-- quando o utilizador escolhe esse país.
drop trigger if exists sync_profile_currency on public.profiles;
drop function if exists public.sync_profile_currency();
alter table public.profiles alter column country set default 'Reino Unido';
alter table public.profiles alter column currency set default 'GBP';

-- Mantém a moeda escolhida no registo; só o país por omissão muda para o Reino Unido.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country text := coalesce(new.raw_user_meta_data ->> 'country', 'Reino Unido');
  v_currency text := upper(nullif(trim(coalesce(new.raw_user_meta_data ->> 'currency', '')), ''));
  v_iban text := nullif(upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'iban', ''), '\s', '', 'g')), '');
  v_bank text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'bank_name', '')), '');
  v_holder text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'iban_holder', '')), '');
  v_ref_code text := upper(nullif(trim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')), ''));
  v_affiliate uuid;
begin
  insert into public.profiles (id, full_name, email, country, currency, iban, iban_holder, bank_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    v_country,
    coalesce(v_currency, public.currency_for_country(v_country)),
    v_iban,
    v_holder,
    v_bank
  )
  on conflict (id) do update set
    iban = coalesce(excluded.iban, profiles.iban),
    iban_holder = coalesce(excluded.iban_holder, profiles.iban_holder),
    bank_name = coalesce(excluded.bank_name, profiles.bank_name);

  if v_ref_code is not null then
    select ap.user_id into v_affiliate
    from public.affiliate_profiles ap
    where ap.code = v_ref_code
      and ap.user_id <> new.id;

    if v_affiliate is not null
       and (select count(*) from public.affiliate_referrals r where r.affiliate_id = v_affiliate and r.status = 'active') < 30
       and not exists (select 1 from public.affiliate_referrals r where r.referred_id = new.id) then
      insert into public.affiliate_referrals (affiliate_id, referred_id, status)
      values (v_affiliate, new.id, 'active')
      on conflict (referred_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

-- A política pública não pode chamar can_finance(): o papel anon não tem
-- permissão para executar essa função e a leitura dos planos falhava.
drop policy if exists plans_select_public on public.subscription_plans;
create policy plans_select_public on public.subscription_plans
  for select to anon, authenticated
  using (is_active);

-- Os planos são públicos; o preço base é em USD. Para apresentar o equivalente
-- na moeda do país do utilizador, o front-end precisa de ler os câmbios sem
-- expor a tabela administrativa.
create or replace function public.public_currency_rates()
returns table (currency text, units_per_usd numeric)
language sql
stable
security definer
set search_path = public
as $$
  select r.currency, r.units_per_usd
  from public.currency_rates r
  where r.units_per_usd > 0
  order by r.currency;
$$;

revoke all on function public.public_currency_rates() from public;
grant execute on function public.public_currency_rates() to anon, authenticated;

notify pgrst, 'reload schema';
