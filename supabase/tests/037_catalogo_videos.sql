-- TikTok CashPay — teste do catálogo de vídeos (executar depois de 999_smoke.sql)

\set ON_ERROR_STOP on

-- Administração lê o catálogo da plataforma e os vídeos das lojas.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
declare
  v_catalog jsonb;
begin
  v_catalog := public.admin_video_catalog();
  assert jsonb_typeof(v_catalog -> 'platform') = 'array', 'plataforma devolve uma lista';
  assert jsonb_typeof(v_catalog -> 'store') = 'array', 'lojas devolvem uma lista';
  assert jsonb_array_length(v_catalog -> 'platform') >= 1, 'catálogo da plataforma tem o vídeo de teste';
  assert jsonb_array_length(v_catalog -> 'store') >= 1, 'catálogo das lojas tem o anúncio de teste';
  assert (v_catalog -> 'platform' -> 0 ->> 'youtube_url') is not null, 'link do vídeo da plataforma';
  assert (v_catalog -> 'store' -> 0 ->> 'video_url') is not null, 'link do vídeo da loja';
  assert (v_catalog -> 'store' -> 0 ->> 'store_name') is not null, 'nome da loja incluído';
end
$$;

-- Financeiro e moderador não administram o catálogo.
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
do $$
begin
  perform public.admin_video_catalog();
  assert false, 'financeiro não devia consultar o catálogo de vídeos';
exception when sqlstate '42501' then
  null;
end
$$;

select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
do $$
begin
  perform public.admin_video_catalog();
  assert false, 'moderador não devia consultar o catálogo administrativo';
exception when sqlstate '42501' then
  null;
end
$$;

select 'TikTok CashPay 037 VÍDEOS: OK' as resultado;
