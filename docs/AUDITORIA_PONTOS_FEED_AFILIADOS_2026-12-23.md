# Auditoria — Pontos, Feed Pago e Afiliados (2026-12-23)

## Veredito

**Implementação local aprovada; produção não aplicada.** A migração `138` foi validada numa base PostgreSQL 16 limpa, mas a auditoria de produção ficou bloqueada porque o token Supabase fornecido (`sbp_...`) devolve `401 Invalid access token` na API de gestão. Não houve alteração de esquema em produção.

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
| `npm run test:component` | 120/120 |
| `npm run build` | OK |
| Suite SQL completa (`supabase/tests/run.sh`) | OK, incluindo `138` |
| Teste 138: pontos, aviso, pacote, bónus, comissão, rejeição e devolução de pontos | OK |

## Limitações conhecidas

1. **Feed pago não está ligado ao frontend.** Existem tabelas e fecho diário, mas ainda falta:
   - catálogo de pacotes de espectador no marketplace;
   - RPC `next_paid_ad` / seleção de anúncios pagos;
   - entrega do feed pago e registo de `paid_reward_amount`;
   - ecrã de compra com upload de comprovativo.
2. **Pacotes de espectador não têm preços seed.** Não foram inventados preços; o catálogo fica vazio até o administrador criar linhas em `viewer_packages`.
3. **Aviso dos três vídeos é local por sessão.** O crédito de pontos é server-side; o contador do aviso usa `sessionStorage` para não bloquear o visitante. Se for exigido contador server-side para anónimos, falta uma RPC pública por `viewer_ref`.
4. **`points_model_enabled` fica `true` por omissão.** Ao aplicar em produção, o pagamento legado por visualização deixa de ser criado e os utilizadores autenticados passam a receber pontos. Confirmar esta decisão antes do deploy.
5. **`paid_feed_enabled` fica `false` por omissão.** O feed pago não deve ser ativado antes de existir catálogo, preço, valor por visualização e auditoria de produção.

## Bloqueio de produção

Tentativas efetuadas com o token recebido:

```text
GET https://api.supabase.com/v1/profile
GET https://api.supabase.com/v1/organizations
GET https://api.supabase.com/v1/projects
→ HTTP 401 {"message":"Invalid access token"}
```

Não existe `SUPABASE_ACCESS_TOKEN` válido nem password de base de dados no ambiente. Para concluir:

1. Enviar um token Supabase válido com acesso ao projeto (ou `DATABASE_URL`/password).
2. Aplicar `supabase/migrations/138_pontos_feed_pago_afiliados.sql`.
3. Confirmar o histórico de migrações e as contagens de `point_ledger`, `viewer_packages`, `point_bonus_requests`.
4. Criar o catálogo de pacotes e decidir `paid_feed_enabled`.
5. Repetir a auditoria de produção e só depois publicar o frontend.

## Ficheiros principais

- `supabase/migrations/138_pontos_feed_pago_afiliados.sql`
- `supabase/tests/138_auditoria_pontos_feed_afiliados.sql`
- `src/pages/Points.tsx`
- `src/pages/Audience.tsx`
- `src/lib/supabaseBackend.ts`
- `README_PONTOS_FEED_AFILIADOS.md`
