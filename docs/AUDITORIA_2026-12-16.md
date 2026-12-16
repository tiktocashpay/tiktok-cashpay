# PUBLYX — Auditoria prática de 2026-12-16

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
  `PUBLYX 054 VIDEO: OK`.
- Histórico remoto de migrações comparado com os ficheiros locais; 053 estava
  aplicada no schema mas ausente do histórico. 053 e 054 foram registadas.
- Trigger de validação de URL testado com uma tabela temporária: URL YouTube
  aceite; URL não suportada rejeitada.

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

## O que não foi feito e por quê

- **APK Android atualizado:** não há JDK/Android SDK neste ambiente. O APK
  disponível é o build anterior; a PWA e o código-fonte estão atualizados.
- **CAPTCHA e limite por IP no portal público:** exigem infraestrutura/proxy
  confiável para obter o IP e um serviço de CAPTCHA. Não foi implementado um
  mecanismo caseiro que desse falsa sensação de proteção.
- **Teste de concorrência real:** a serialização foi adicionada com
  `for update`, mas não foi executado um teste com duas transações simultâneas.
- **Testes SQL/RLS completos:** o ambiente não tem Docker/PostgreSQL local.
  A migração 054 foi testada diretamente em produção com rollback; as restantes
  suites SQL continuam a exigir o ambiente Docker.
- **Smoke autenticado de produção:** não foram usadas credenciais de
  administrador real nesta sessão.
- **IBAN obrigatório em todos os países:** alterar o registo exige rever o
  fluxo de criação de perfil e os testes; não foi alterado sem validação.

## Decisão

**GO para homologação controlada. NO-GO para lançamento público** enquanto não
existirem provas dos fluxos autenticados de produção, dos testes SQL/RLS
completos e de um APK/AAB de produção assinado e testado.
