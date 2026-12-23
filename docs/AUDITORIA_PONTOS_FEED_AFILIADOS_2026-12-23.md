# Auditoria — Pontos, Feed Pago e Afiliados (2026-12-23)

## Veredito

**Migração `138` aplicada em produção e auditada.** A migração foi validada primeiro numa base PostgreSQL 16 limpa e depois aplicada ao projeto `TikTok CashPay` (`ojlnkhtclzqmgdhlrmhq`). O teste 138 foi executado em produção dentro de uma transação e terminou com `rollback`; as contagens de dados ficaram iguais às iniciais.

## O que foi implementado

- `public.point_ledger` com créditos, reservas, maturação, expiração, consumo e reversão.
- `finance_settings` com pontos por visualização, limites diários, maturação, limiar do bónus, taxas de afiliado e flags.
- Crédito automático de pontos em `ad_distributions` concluídas no feed grátis, idempotente por distribuição.
- Bloqueio do pagamento legado por visualização quando `points_model_enabled = true`.
- `point_bonus_requests` + pedido de bónus de 10.000 pontos com 10 afiliados qualificados, KYC, termos e cooldown.
- O bónus usa o levantamento existente (`user_withdrawals`), mantendo revisão, pagamento, auditoria e reserva financeira no mesmo fluxo.
- Comissões de afiliados v2: 10% sem loja, 5% com loja, retidas para o bónus e não pagas duas vezes.
- Tabelas `viewer_packages`, `viewer_package_purchases`, `paid_feed_daily_statements` e `paid_feed_earnings`.
- Fecho diário calculado a partir de distribuições pagas; não inventa valores sem dados.
- Página `/app/pontos`, aviso não bloqueante após três vídeos para visitantes e ligação na navegação.
- Resumo de afiliados atualizado para mostrar 10%/5%.

## Validação executada

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | OK |
| `npm run test:unit` | 70/70 |
| `npm run test:component` | 121/121 |
| `npm run build` | OK |
| Suite SQL completa (`supabase/tests/run.sh`) | OK, incluindo `138` e `139` |
| Teste 138: pontos, aviso, pacote, bónus, comissão, rejeição e devolução de pontos | OK |
| Teste 139: catálogo, compra, aprovação, entrega paga, limite diário, fecho e idempotência | OK |

## Limitações conhecidas

1. **Migração 139 aplicada em produção; frontend publicado.** O catálogo, a compra, `next_paid_ad`, a entrega no feed e o fecho diário estão ativos no código e na base. O que falta é a ativação controlada da flag.
2. **Pacotes de espectador dependem do catálogo de produção.** A migração cria `viewer_week` a 500 AOA e `viewer_month` a 2.000 AOA apenas se a tabela estiver vazia. O administrador pode ajustar em `/admin/feed-pago`.
3. **Aviso dos três vídeos é local por sessão.** O crédito de pontos é server-side; o contador do aviso usa `sessionStorage` para não bloquear o visitante. Se for exigido contador server-side para anónimos, falta uma RPC pública por `viewer_ref`.
4. **`paid_feed_enabled` continua `false`.** A RPC de compra e o botão de compra recusam novos pacotes enquanto a flag estiver desligada. Ativar apenas depois do smoke test e da confirmação da conta bancária.
5. **O modo `points_cash` não foi ativado.** O catálogo aceita apenas `cash`; o modo misto fica para uma fase posterior.

## Aplicação e auditoria de produção

- Migração `138` aplicada ao projeto `TikTok CashPay` (`ojlnkhtclzqmgdhlrmhq`).
- Registo inserido em `supabase_migrations.schema_migrations` (`version=138`, `name=pontos_feed_pago_afiliados`); histórico com 131 versões únicas.
- Tabelas novas: `point_ledger`, `point_bonus_requests`, `viewer_packages`, `viewer_package_purchases`, `paid_feed_daily_statements`, `paid_feed_earnings`, `affiliate_referral_terms`.
- RLS ativa nas 7 tabelas, com 1 política por tabela e 2 em `viewer_packages`.
- RPCs `my_points`, `my_point_ledger`, `request_point_bonus`, `my_viewer_package`, `purchase_viewer_package`, `my_paid_feed_summary`, `my_affiliate` e `admin_review_viewer_package_purchase`:
  - `security definer` com `search_path=public`;
  - execução revogada para `public` e `anon`;
  - execução concedida apenas a `authenticated`.
- Migração `139` aplicada ao projeto `TikTok CashPay` (`ojlnkhtclzqmgdhlrmhq`) numa transação. Registo inserido em `supabase_migrations.schema_migrations` (`version=139`, `name=feed_pago_catalogo_entrega_fecho`); histórico com 132 versões únicas.
- Coluna `finance_settings.paid_feed_reward_per_view_aoa=4`, pacotes `viewer_week` (500 AOA/7 dias) e `viewer_month` (2.000 AOA/30 dias), RPCs de catálogo/compra/entrega e job `close-paid-feed-daily` (`59 22 * * *`) criados.
- Teste `139` executado em produção dentro de uma transação e terminado com `rollback`: **OK**. Contagens depois: 6 perfis, 2 pacotes, 0 compras, 0 extratos, 0 ganhos pagos e 0 utilizadores de QA. Nenhum dado fictício ficou em produção.
- Frontend publicado no GitHub Pages a partir do commit `e49d54a`:
  - workflow **Deploy GitHub Pages** `51428763959`: sucesso;
  - workflow **CI** `51428764048`: sucesso;
  - URL: `https://tiktocashpay.github.io/tiktok-cashpay/`.
- Rota `/app/pontos` publicada; sem sessão, redireciona para o login com `next=/app/pontos`. A rota `/admin/feed-pago` está no bundle publicado.
- Flags de produção: `points_model_enabled=true`, `affiliate_program_v2_enabled=true`, `paid_feed_enabled=false`.

## Próximos passos

1. Confirmar catálogo, conta bancária e valor por visualização.
2. Ativar `paid_feed_enabled` em `/admin/feed-pago`.
3. Executar smoke test com um utilizador e um pacote de teste.
4. Monitorizar os primeiros créditos de pontos, o feed pago e o bónus de afiliados.

## Ficheiros principais

- `supabase/migrations/138_pontos_feed_pago_afiliados.sql`
- `supabase/migrations/139_feed_pago_catalogo_entrega_fecho.sql`
- `supabase/tests/139_auditoria_feed_pago.sql`
- `src/pages/admin/AdminViewerFeed.tsx`
- `supabase/tests/138_auditoria_pontos_feed_afiliados.sql`
- `src/pages/Points.tsx`
- `src/pages/Audience.tsx`
- `src/lib/supabaseBackend.ts`
- `README_PONTOS_FEED_AFILIADOS.md`
