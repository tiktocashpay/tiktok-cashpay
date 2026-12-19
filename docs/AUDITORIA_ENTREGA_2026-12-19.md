# Auditoria de entrega — TikTok CashPay

Data: 2026-12-19 (UTC)

## Âmbito

Auditoria de todos os pedidos feitos ao longo da produção: feed, pré-carregamento,
som, reprodução TikTok/YouTube, restrição de fornecedores de vídeo, feed apenas com
anúncios pagos, fallback para o Marketplace e preparação para pagamentos/monetização.

## Estado do código

- Projeto: `/workspace/project`
- Branch: `main`
- Versão da aplicação: `1.1.0`.
- Alterações desta auditoria no commit `66669b9`.
- Migração nova: `supabase/migrations/090_video_tiktok_youtube_e_feed_pago.sql`.

## Alterações verificadas

### 1. Feed e reprodução

- O feed pré-carrega o anúncio seguinte antes de o utilizador chegar lá.
- O botão de som está na barra inferior de ações.
- TikTok: `seekTo(0)` + `play()` ao ativar; YouTube: `seekTo(0)` + `playVideo()`.
- O YouTube pré-carregado é reiniciado no início quando passa a ativo.
- O atraso de autoplay foi encurtado.
- O TikTok reproduz automaticamente, sem botão de play e sem controlos.
- A CSP permite `https://www.youtube.com`, `https://www.youtube-nocookie.com` e
  `https://www.tiktok.com` em `frame-src`; o Vimeo foi removido.

### 2. Apenas TikTok e YouTube

- `VideoProvider` passou a `'youtube' | 'tiktok' | 'file'`.
- `parseVideoUrl`, `tiktokId`, `VideoEmbed`, `VideoThumbnail`, catálogo de vídeos e
  formulários rejeitam o Vimeo.
- Textos do portal externo, banco de anúncios, transparência, README e documentos
  oficiais dizem explicitamente **TikTok e YouTube** (mais ficheiros MP4/WebM/OGV).
- A landing page mostra o selo “Vídeos: TikTok e YouTube”.
- O Vimeo continua apenas em relatórios históricos e em testes negativos.

### 3. Feed só com anúncios pagos

A função `next_ad` foi endurecida em `090`:

```sql
and (pkg.id is not null or a.is_external or s.is_house)
```

Consequências:

- Um anúncio de loja comum só entra no feed se tiver uma compra de pacote
  confirmada, dentro da validade e com visualizações restantes.
- Campanhas externas entram se o pedido estiver aprovado e o pagamento confirmado
  (o próprio fluxo externo só cria o anúncio nesse estado).
- Anúncios da loja da plataforma (`is_house`) continuam elegíveis como inventário
  próprio.
- Anúncios legados de loja sem pacote deixam de ser distribuídos.
- O estado vazio do feed diz “Ainda não há anúncios pagos elegíveis” e oferece
  **Explorar Marketplace** (`/mercado`); o fim do feed também oferece o Marketplace.

### 4. Preparação para pagamentos e monetização

- O feed já separa inventário pago de inventário legado.
- A cobrança da loja (`0,02 USD` por conclusão) e a recompensa do utilizador
  (`0,095 USD`) continuam no razão financeiro.
- Não foi adicionada nenhuma nova forma de pagamento nesta alteração; o caminho
  fica pronto para a fase seguinte.

## Produção

- Supabase: projeto `ojlnkhtclzqmgdhlrmhq` (`eu-west-2`), `ACTIVE_HEALTHY`.
- Migrações `089_banco_anuncios.sql` e `090_video_tiktok_youtube_e_feed_pago.sql`
  aplicadas com `supabase db push`.
- Verificação em produção: `is_supported_video_url` rejeita Vimeo, aceita TikTok e
  YouTube, mantém `search_path` fixo; `next_ad` contém a condição de inventário pago.
- Produção tem 1 anúncio ativo, da loja da plataforma (`is_house`); 0 pacotes pagos
  confirmados com saldo. O feed entrega esse anúncio próprio e, sem mais inventário,
  encaminha para o Marketplace.
- Sem dados de teste nesta auditoria.

## Validação

- `npm run typecheck` — passou.
- `npm run test:unit` — 58/58.
- `npm run test:component` — 107/107, em 32 ficheiros.
- `npm run test:sql` — 19/19 suites, incluindo `090 VIDEO/FEED`.
- `npm run build` — passou; 20 rotas pré-renderizadas.
- `npm audit --omit=dev` — 0 vulnerabilidades.
- Teste novo: feed sem anúncios pagos mostra o estado vazio e o link para `/mercado`.
- Teste SQL novo: `090` confirma rejeição de Vimeo, aceitação de TikTok/YouTube e
  a condição de inventário pago em `next_ad`.

## Riscos e notas

- A migração `090` já está aplicada em produção; o comportamento de feed pago está
  ativo.
- A prioridade de distribuição mantém pacotes pagos e campanhas externas à frente
  do inventário próprio; a quota de inventário próprio continua a rodar.
- O APK Android não foi compilado neste ambiente por falta de Java/Android SDK; a
  fonte Android foi mantida e validada estruturalmente.

## Como reconstruir

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run package:releases
```
