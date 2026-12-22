-- 131: identidade de audiência calculada no servidor.
\set ON_ERROR_STOP on

do $$
declare
  v_anon_a text;
  v_anon_b text;
  v_anon_other text;
  v_user_a text;
  v_user_b text;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.10","user-agent":"QA-131"}', false);
  v_anon_a := public._audience_ref('client-a');
  v_anon_b := public._audience_ref('client-b');
  assert v_anon_a = v_anon_b, 'o viewer_ref do browser não pode mudar a audiência anónima';
  assert v_anon_a like 'anon:%', 'audiência anónima deve ser marcada';

  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.11","user-agent":"QA-131"}', false);
  v_anon_other := public._audience_ref('client-a');
  assert v_anon_other <> v_anon_a, 'IP diferente deve produzir audiência diferente';

  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000013101', false);
  perform set_config('request.jwt.claims', '{"aal":"aal2"}', false);
  v_user_a := public._audience_ref('client-a');
  v_user_b := public._audience_ref('client-b');
  assert v_user_a = 'user:00000000-0000-0000-0000-000000013101', 'utilizador autenticado deve usar o uid';
  assert v_user_b = v_user_a, 'o cliente não pode trocar a identidade autenticada';
end $$;

select 'TikTok CashPay 131 IDENTIDADE DE AUDIÊNCIA: OK' as resultado;
