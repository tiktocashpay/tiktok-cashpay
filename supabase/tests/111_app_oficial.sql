-- 111: operações financeiras exigem a app instalada.
\set ON_ERROR_STOP on

begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values (
  '00000000-0000-0000-0000-000000000611',
  'app-gate@example.test',
  now(),
  '{"full_name":"App Gate","country":"Angola","currency":"CVE","terms_accepted":true,"age_confirmed":true}'::jsonb
)
on conflict (id) do nothing;

update public.profiles
set terms_accepted_at = now(),
    age_confirmed_at = now(),
    kyc_status = 'verified'
where id = '00000000-0000-0000-0000-000000000611';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000611', false);
select set_config('request.headers', '{}', true);

do $$
declare
  v_blocked boolean := false;
begin
  begin
    insert into public.user_withdrawals
      (user_id, amount, currency, amount_usd, payout_method, payout_details, due_at)
    values
      ('00000000-0000-0000-0000-000000000611', 1, 'CVE', 0.01, 'Teste', 'Conta de teste', now() + interval '1 day');
  exception when sqlstate '42501' then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'operação financeira foi aceite no browser';
  end if;
end
$$;

select set_config('request.headers', '{"x-app-runtime":"installed"}', true);

do $$
begin
  insert into public.user_withdrawals
    (user_id, amount, currency, amount_usd, payout_method, payout_details, due_at)
  values
    ('00000000-0000-0000-0000-000000000611', 1, 'CVE', 0.01, 'Teste', 'Conta de teste', now() + interval '1 day');
end
$$;

rollback;
