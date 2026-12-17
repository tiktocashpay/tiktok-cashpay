-- Cria (ou atualiza a palavra-passe de) uma conta de equipa TikTok CashPay.
-- Executar no SQL Editor do Supabase com a role postgres/service_role.
-- Exemplo: select public.create_staff('equipa@exemplo.com', 'palavra-passe-forte', 'admin');

create extension if not exists pgcrypto with schema extensions;

create or replace function public.create_staff(
  p_email text,
  p_password text,
  p_role public.app_role default 'admin'
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid;
begin
  if coalesce(trim(p_email), '') = '' or position('@' in p_email) = 0 then
    raise exception 'Email inválido.' using errcode = 'P0001';
  end if;
  if length(coalesce(p_password, '')) < 10 then
    raise exception 'A palavra-passe precisa de pelo menos 10 caracteres.' using errcode = 'P0001';
  end if;

  select id into v_user from auth.users where lower(email) = lower(trim(p_email));

  if v_user is null then
    v_user := gen_random_uuid();
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token,
      raw_app_meta_data, raw_user_meta_data
    )
    values (
      v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      lower(trim(p_email)), crypt(p_password, gen_salt('bf')),
      now(), now(), now(),
      '', '', '', '', '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb
    );

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
    values (
      gen_random_uuid(), v_user, v_user::text, 'email',
      jsonb_build_object('sub', v_user::text, 'email', lower(trim(p_email)), 'email_verified', true),
      now(), now(), now()
    );
  else
    update auth.users
      set encrypted_password = crypt(p_password, gen_salt('bf')),
          email_confirmed_at = coalesce(email_confirmed_at, now()),
          updated_at = now()
      where id = v_user;
  end if;

  insert into public.profiles (id, full_name, email)
  values (v_user, split_part(lower(trim(p_email)), '@', 1), lower(trim(p_email)))
  on conflict (id) do update set email = excluded.email;

  insert into public.user_roles (user_id, role)
  values (v_user, p_role)
  on conflict (user_id, role) do nothing;

  return v_user;
end;
$$;

revoke execute on function public.create_staff(text, text, public.app_role) from public, anon, authenticated;
