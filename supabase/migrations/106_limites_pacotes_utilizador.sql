-- 106: alinhamento com o histórico de produção.
-- O limite de 30 dias por utilizador e pacote já está aplicado em 096/097.
-- Este ficheiro mantém o nome usado em produção e falha se a proteção desaparecer.
do $$
begin
  if to_regprocedure('public.purchase_package_v2(uuid,uuid,text,date,text,uuid)') is null then
    raise exception 'purchase_package_v2 em falta';
  end if;
  if position('30 days' in pg_get_functiondef('public.purchase_package_v2(uuid,uuid,text,date,text,uuid)'::regprocedure)) = 0 then
    raise exception 'O limite de 30 dias dos pacotes não está aplicado.';
  end if;
end
$$;
