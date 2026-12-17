-- TikTok CashPay — 078 — Verifica o limitador de taxa.

do $$
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.77, 10.0.0.1"}', false);
  assert public._request_ip() = '203.0.113.77', 'IP deve vir do primeiro X-Forwarded-For';

  perform public._rate_limit_hit('test_078', 'chave-unica', 2, 3600);
  perform public._rate_limit_hit('test_078', 'chave-unica', 2, 3600);

  begin
    perform public._rate_limit_hit('test_078', 'chave-unica', 2, 3600);
    raise exception 'o terceiro pedido devia ser bloqueado';
  exception
    when sqlstate 'P0001' then
      assert sqlerrm like 'Demasiados pedidos%', 'mensagem de limite esperada';
  end;

  perform set_config('request.headers', '', false);
  assert public._request_ip() = 'unknown', 'sem headers não deve inventar IP';
end
$$;
