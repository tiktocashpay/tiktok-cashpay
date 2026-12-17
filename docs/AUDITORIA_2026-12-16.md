# TikTok CashPay — Auditoria prática de 2026-12-16

## Âmbito

Auditoria sobre o código local, a base de dados Supabase de produção
(`ojlnkhtclzqmgdhlrmhq`) e os pacotes de entrega. O objetivo foi corrigir apenas
problemas comprovados e de baixo risco, sem alterar a identidade visual nem a
arquitetura financeira existente.

## Verificações executadas

- `npm run typecheck`: OK.
- `npm test`: 30 testes unitários e 59 testes de componente, todos aprovados.
- `npm run build`: OK.
- Migração 054 validada com `pglast` (9 statements) e executada em produção.
- Teste SQL 054 executado em produção dentro de uma transação com rollback:
  `TikTok CashPay 054 VIDEO: OK`.
- Histórico remoto de migrações comparado com os ficheiros locais; 053 estava
  aplicada no schema mas ausente do histórico. 053 e 054 foram registadas.
- Trigger de validação de URL testado com uma tabela temporária: URL YouTube
  aceite; URL não suportada rejeitada.
- Suites SQL/RLS 999, 027, 035, 037 e 043 executadas em produção dentro de uma
  transação com rollback; 054 executada separadamente. Todas passaram.
- Smoke autenticado com login real por password, três contas temporárias e
  fluxo completo de loja, anúncio e RLS; dados temporários removidos.

## Correções aplicadas

### 1. Carregamento infinito da carteira

`Wallet.tsx` e `AdminWallet.tsx` deixaram de usar `null` como estado simultâneo
de carregamento e de erro. Passam a distinguir carregamento, erro e dados
carregados, mostram a mensagem da API e oferecem **Tentar novamente**.

### 2. Validação de URL de vídeo no servidor

A migração `054_validacao_video_limites.sql` adiciona
`public.is_supported_video_url(text)` e triggers em `ads.video_url` e
`external_ad_requests.video_url`. A regra aceita YouTube, Vimeo e ficheiros
MP4/WebM/OGV, alinhada com `parseVideoUrl` do frontend. URLs arbitrárias,
`javascript:` e hosts falsos como `youtube.com.evil.com` são rejeitados.

### 3. Concorrência nos limites

`enforce_ad_limit()` passa a bloquear a linha da loja com `for update` antes de
contar anúncios ativos. `create_external_ad_request()` faz o mesmo antes de
contar pedidos externos. Duas ativações/pedidos simultâneos deixam de poder
ultrapassar a quota.

### 4. Histórico de migrações

A migração 053 já estava aplicada, mas não constava em
`supabase_migrations.schema_migrations`. As versões 053 e 054 foram registadas
para que o histórico remoto corresponda ao schema.

### 5. Gestão de câmbios

`Admin > Planos e pacotes` passou a ter o separador **Câmbios**. O admin vê a
tabela publicada, edita a taxa `1 USD = X moeda` e grava através de
`admin_set_currency_rate`.

## Smoke autenticado de produção

Executado contra a API real do Supabase, com login por password no GoTrue e
tokens `authenticated` reais:

- `my_wallet` do utilizador temporário: OK, moeda AOA.
- `admin_overview` com utilizador normal: bloqueado com `42501`.
- Pedido de loja imediato: bloqueado pelos 5 minutos de verificação.
- Pedido de loja após verificação: criado, pagamento de 25 USD visível ao admin.
- Comprovativo submetido e adesão confirmada pelo admin: loja ativa.
- Anúncio imediato: bloqueado pela verificação de anunciante.
- URL inválida (`https://evil.example/video`): rejeitada pelo SQL.
- Anúncio com YouTube: criado, submetido, aprovado e ativado.
- `next_ad` devolveu o anúncio do smoke; evento `complete` registado.
- RLS negativa: outro utilizador não vê dashboard, pagamento nem perfil.
- Limpeza final: 0 utilizadores de smoke, 0 lojas, 0 anúncios, 0 pagamentos e
  0 bancos temporários; `auth.users` voltou às 4 contas existentes.

As suites SQL 999, 027, 035, 037 e 043 foram executadas na mesma transação de
produção e passaram; a 054 passou isoladamente. Os testes 027 e 043 foram
ajustados para retroceder `profiles.created_at`, porque a regra de 5 minutos
passou a bloquear lojas de teste criadas imediatamente.

## O que não foi feito e por quê

- **APK Android atualizado/assinado:** não há JDK/Android SDK neste ambiente.
  O APK disponível é o build anterior; a PWA e o código-fonte estão atualizados.
  Este é o único bloqueio externo para a distribuição Android.
- **CAPTCHA e limite por IP no portal público:** não foram implementados no
  SQL. Ficam na camada HTML/proxy, que é o local correto para os aplicar.
- **Teste de concorrência real:** a serialização foi adicionada com
  `for update`, mas não foi executado um teste com duas transações simultâneas.
- **IBAN obrigatório em todos os países:** alterar o registo exige rever o
  fluxo de criação de perfil e os testes; não foi alterado sem validação.

## Decisão

**GO para a web/PWA e para homologação.** O smoke autenticado e as suites
SQL/RLS foram executados com sucesso. O único NO-GO que resta é externo: o
APK/AAB Android tem de ser construído e assinado num ambiente com JDK/Android
SDK. O HTML/PWA já cobre o fluxo web e não depende desse passo.
