# Reconciliação das migrações — 2026-12-21

## Problema

O workspace tinha dois ficheiros com a versão `122`:

- `122_nome_pacote_starter.sql`;
- `122_importador_ia_seguranca.sql`.

O segundo foi aplicado manualmente em produção, mas a versão local colidia com a primeira.
O endurecimento do importador passou a ser `124_importador_ia_seguranca.sql`.
As migrações `125` e `126` fecham a regra financeira absoluta; a `127` corrige a validação da data de pagamento da declaração no fuso de Angola.

## Antes de aplicar

Confirmar o histórico real de produção com uma credencial de leitura:

```sql
select version, name
from supabase_migrations.schema_migrations
order by version;
```

Interpretação:

- Se `122` for `nome_pacote_starter`, então `123`, `124`, `125`, `126` e `127` estão por registar.
- Se `122` for o endurecimento do importador, então `122_nome_pacote_starter.sql` está por registar;
  `124` pode ser reaplicada porque é idempotente.

Não inserir linhas manualmente em `supabase_migrations.schema_migrations`.

## Ordem de aplicação

1. `122_nome_pacote_starter.sql`, se ainda não estiver aplicada.
2. `123_preco_minimo_pacotes.sql`.
3. `124_importador_ia_seguranca.sql`.
4. `125_protecao_margem_pacotes.sql`.
5. `126_preco_assistido_custo_bruto.sql`.
6. `127_fuso_declaracao_pagamento.sql`.

As migrações `124`, `125`, `126` e `127` usam `create or replace`, `if not exists` ou `drop trigger if exists`,
por isso podem ser reaplicadas sem duplicar objetos. A `123` também é idempotente.

## Estado em produção (2026-12-21)

As versões `123` a `127` foram aplicadas em produção. `deactivate_unsafe_ad_packages()` devolveu 0
e a consulta de pacotes ativos abaixo do custo devolveu vazio. A Edge Function `ai-ad-import`
foi publicada na versão 10 com `verify_jwt=true`.

## Verificação depois de aplicar

```sql
-- A função de margem e os dois triggers de pacotes devem existir.
select tgname
from pg_trigger
where tgrelid = 'public.ad_packages'::regclass
  and not tgisinternal
order by tgname;

-- Nenhum pacote ativo pode ficar abaixo do custo bruto.
select p.code, p.price_amount, p.currency, p.total_views, p.reward_per_view_usd,
       round(p.price_amount / nullif(r.units_per_usd, 0), 2) as price_usd,
       round(p.total_views * p.reward_per_view_usd, 2) as reward_cost_usd
from public.ad_packages p
left join public.currency_rates r on r.currency = p.currency
where p.is_active
  and p.total_views > 0
  and p.reward_per_view_usd > 0
  and (r.units_per_usd is null or p.price_amount / r.units_per_usd < p.total_views * p.reward_per_view_usd);
```

O resultado da segunda consulta deve ser vazio.

## Verificação funcional

- `admin_save_package(..., p_price_assistant := false)` com preço abaixo do custo e `is_active := true`
  deve falhar com `23514`.
- Guardar o mesmo pacote como inativo deve funcionar; tentar ativá-lo depois deve falhar.
- `admin_save_package` com o assistente ativo deve indicar o mínimo bruto
  (`total_views * reward_per_view_usd`), não a margem depois da cobrança à loja.
