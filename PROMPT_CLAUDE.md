# Prompt de continuação — TikTok CashPay (modelo do armazém)

Estás a continuar o projeto **TikTok CashPay** (React + Vite + TypeScript + Supabase), versão `1.1.0`.

## Estado atual

- Repositório local: `/workspace/project`
- Branch de trabalho: `modelo-armazem-2026-12-19` (não publicada; `main` continua em `1d37ec5`)
- Produção: Supabase `ojlnkhtclzqmgdhlrmhq`, migrações até `104`
- Site: https://tiktocashpay.github.io/tiktok-cashpay/
- A migração nova é `supabase/migrations/105_modelo_armazem_cofres.sql`. **Ainda não foi aplicada em produção.**
- Teste SQL novo: `supabase/tests/105_auditoria_modelo_armazem.sql`, registado em `supabase/tests/run.sh`.

## Modelo aprovado — não voltar a perguntar

1. Existe um **armazém central de anúncios e planos** gerido pelo admin.
2. O **cliente normal** pode comprar diretamente à plataforma ou comprar uma **oferta de revenda** de uma loja ativa.
3. O **lojista** compra a assinatura, torna-se revendedor e define o preço de revenda em `/app/loja/pacotes`.
4. O cliente paga à loja por **mobile**, envia comprovativo e a loja confirma o pagamento.
5. O retorno-alvo é **2x** o valor pago (`participation_return_multiplier = 2`, configurável). O retorno é variável e não garantido.
6. Cada compra confirmada é repartida em três cofres internos da loja: **declaração 15%**, **clientes 60%**, **lucro 25%**. As percentagens somam sempre 100 e são configuráveis.
7. O cofre de clientes paga os retornos. Sem saldo, o pagamento é bloqueado; não há saldo negativo nem dinheiro criado.
8. A loja tem de configurar o **canal TikTok** antes de vender participações.
9. O dinheiro dos anúncios de empresas pertence à loja.
10. Regras já fechadas: relatório de pagamentos a cada **5 dias**, declaração de **15%** por ciclo de **10 dias**, gatilho de **420%**, **+18%** de capacidade durante **10 dias**, máximo de **2 pacotes ativos**, bloqueio de **30 dias** após conclusão, **20 contas** bancárias por país, confirmação manual.

## O que foi implementado nesta branch

- `105_modelo_armazem_cofres.sql`:
  - `finance_settings.store_vault_*`, `participation_return_multiplier`, `free_ad_fee_usd`;
  - `participation_plans.return_multiplier`;
  - `participation_purchases.store_id/store_name/store_offer_id/resale_amount/resale_currency/commission_pct/payout_multiplier/payout_target`;
  - `participation_payments.store_id`;
  - `stores.tiktok_url`;
  - `store_participation_offers`;
  - `store_vaults` e `store_vault_entries` (razão imutável, saldos derivados);
  - `purchase_participation_from_store`, `store_review_participation_payment`, `store_credit_participation_return`;
  - `store_set_tiktok_channel`, `store_save_participation_offer`, `public_store_participation_offers`;
  - `admin_store_vault_settings`, `admin_update_store_vault_settings`;
  - trigger que preenche `payout_multiplier` e `payout_target` também nas compras diretas.
- Frontend:
  - `/app/participacao` mostra ofertas de lojas e permite comprar à loja ou diretamente à plataforma;
  - `/app/loja/pacotes` mostra o canal TikTok, os três cofres e a gestão de ofertas de participação;
  - `/admin/participacao` mostra a configuração dos cofres e do retorno-alvo;
  - textos públicos de `/participacao` e `/transparencia` alinhados com 2x, ofertas de loja e bónus de 10 dias.
- Backend TypeScript: tipos, interface `TikTokCashPayApi`, `SupabaseBackend` e `LocalBackend` atualizados.

## Verificação já executada

- `npm run typecheck` — passa.
- `npm run test:unit` — 60/60.
- `npm run test:component` — 110/110.
- `npm run build` — 21 rotas pré-renderizadas.
- `DOCKER="sudo docker" npm run test:sql` — suite completa + 105 passa.

## O que falta antes de produção

1. Revisão de segurança/RLS da migração 105.
2. Aplicar `105` no Supabase de produção com `supabase db push`, depois validar funções e permissões.
3. Publicar o frontend no GitHub Pages.
4. Regerar os três ZIPs (fonte, site, app) e o prompt, sem `.env`, `.git`, `node_modules`, ZIPs antigos ou artefactos de teste.
5. Não prometer APK compilado neste ambiente: não há Java/Android SDK configurado.

## Regras

- Não voltar a pedir ao utilizador decisões que já estão acima.
- Não aplicar a migração em produção sem revisão e backup.
- Não apagar dados de produção sem autorização.
- Não criar ficheiros `*_fix`/`*_v2` paralelos; alterar os ficheiros existentes.
- Manter avisos de risco: o retorno é variável e não garantido.
