begin;

do $$
declare
  v_website text;
  v_source text;
begin
  select website into v_website from public.company_profile where id = 1;
  if v_website <> 'https://tiktocashpay.github.io/tiktok-cashpay' then
    raise exception 'website antigo: %', v_website;
  end if;

  select prosrc into v_source from pg_proc where proname = 'my_affiliate';
  if position('tiktocashpay.github.io' in v_source) = 0 then
    raise exception 'my_affiliate ainda usa o domínio antigo';
  end if;
end $$;

rollback;
