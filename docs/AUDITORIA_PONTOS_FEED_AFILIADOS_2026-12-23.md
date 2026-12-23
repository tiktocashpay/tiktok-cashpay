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

1. **Fecho local da migração 139, sem aplicação em produção.** A migração `139` implementa catálogo, compra, `next_paid_ad`, entrega no feed e fecho diário, mas não foi aplicada ao projeto Supabase neste ambiente por falta de credenciais de gestão.
2. **Pacotes de espectador dependem do catálogo de produção.** A migração cria `viewer_week` a 500 AOA e `viewer_month` a 2.000 AOA apenas se a tabela estiver vazia. O administrador pode ajustar em `/admin/feed-pago`.
3. **Aviso dos três vídeos é local por sessão.** O crédito de pontos é server-side; o contador do aviso usa `sessionStorage` para não bloquear o visitante. Se for exigido contador server-side para anónimos, falta uma RPC pública por `viewer_ref`.
4. **`paid_feed_enabled` continua `false` por omissão.** Ativar apenas depois de aplicar a migração 139, publicar o frontend e executar o smoke test de produção.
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
- Frontend publicado no GitHub Pages a partir do commit `4b43828`:
  - workflow **Deploy GitHub Pages** `51390645892`: sucesso;
  - workflow **CI** `51390646180`: sucesso;
  - URL: `https://tiktocashpay.github.io/tiktok-cashpay/`.
- Rota `/app/pontos` publicada; sem sessão, redireciona para o login com `next=/app/pontos`.
- Flags de produção: `points_model_enabled=true` (ativado após o deploy), `affiliate_program_v2_enabled=true`, `paid_feed_enabled=false`.
- Teste 138 executado em produção dentro de uma transação e terminado com `rollback`: **OK**.
- Contagens depois do teste: 6 perfis, 1 loja, 1 anúncio, 0 pontos, 0 pacotes de espectador, 0 compras, 0 pedidos de bónus, 0 extratos pagos, 0 comissões e 0 utilizadores de QA. Nenhum dado fictício ficou em produção.
- O catálogo `viewer_packages` continua vazio; não foram inventados preços.

## Próximos passos

1. Aplicar `139_feed_pago_catalogo_entrega_fecho.sql` em produção.
2. Publicar o frontend com `/app/pontos`, modo pago no feed e `/admin/feed-pago`.
3. Confirmar catálogo, conta bancária e valor por visualização.
4. Ativar `paid_feed_enabled` e executar smoke test com um utilizador e um pacote de teste.
5. Monitorizar os primeiros créditos de pontos e o bónus de afiliados.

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
