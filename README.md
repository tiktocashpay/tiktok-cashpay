# TikTok CashPay

Marketplace de publicidade com origem em Inglaterra. A TikTok CashPay tem inventário próprio e lojas
independentes anunciam, com exposição diária limitada. A venda é fechada e paga **diretamente à loja**; a
plataforma cobra uma **assinatura semestral** por loja; o preço de referência é 25 USD e é apresentado na moeda do país da conta.

O **site no browser** apresenta a plataforma, o catálogo público e permite entrar, criar
conta e gerir a loja. A aplicação (APK Android ou PWA instalada) é opcional: usa a mesma conta
e as mesmas operações.

## Áreas

| Área | Rotas | Onde | Quem usa |
| --- | --- | --- | --- |
| Site público | `/`, `/mercado`, `/lojas`, `/loja/:slug`, `/anuncio/:id`, `/planos`, `/participacao`, `/como-funciona`, `/aplicativo` | Browser | Qualquer visitante |
| Área do utilizador | `/app` (feed), `/app/visao-geral`, `/app/atividade`, `/app/perfil`, `/app/participacao` | Browser ou aplicativo | Qualquer conta autenticada |
| Área da loja | `/app/criar-loja`, `/app/assinatura`, `/app/loja/*`, `/app/loja/financas` | Browser ou aplicativo | Conta proprietária ou membro da loja |
| Painel de administração | `/admin`, `/admin/lojas`, `/admin/pagamentos`, `/admin/comunidade-cupoes`, `/admin/participacao`, `/admin/bancos`, `/admin/moderacao`, `/admin/distribuicao`, `/admin/qualidade`, `/admin/auditoria`, `/admin/recebimentos`, `/admin/relatorios` | Browser ou aplicativo | Equipa TikTok CashPay |
| Segurança e acessos | `/admin/utilizadores` | Browser ou aplicativo | Apenas `admin` |
| Audiência | `/ver` | Browser ou aplicativo | Público que consome anúncios |

O catálogo público é só de leitura: não cria conta, não abre loja e não altera dados. As
rotas operacionais funcionam no browser; o aplicativo é reconhecido por
`Capacitor.isNativePlatform()` (APK) ou por `display-mode: standalone` /
`navigator.standalone` (PWA instalada) e apenas ajusta a navegação.

## Regras de negócio

1. **Assinatura semestral**: o lojista cria a loja, recebe uma conta de destino atribuída
   automaticamente por rotação diária, transfere o equivalente do plano na moeda da conta e envia o comprovativo. A loja só fica
   `active` depois de um administrador confirmar a evidência. A confirmação abre um período de
   seis meses; a renovação é registada no histórico da loja. Quando a plataforma exige comunidade,
   o pedido inclui um link de WhatsApp/Telegram e o número de membros; a loja só ativa depois da
   verificação. Cupões de isenção emitidos em `/admin/comunidade-cupoes` substituem o pagamento,
   ficam registados como resgate e não geram receita de assinatura.
2. **Anúncios**: criados em `draft` pela loja, submetidos para `submitted`, revistos pelo
   administrador (`approved` / `changes_requested` / `rejected`). Só depois da aprovação a loja
   ativa o anúncio (`active`), respeitando o limite da loja e a assinatura válida.
3. **Distribuição**: `next_ad` escolhe anúncios aprovados e ativos de lojas ativas, com
   controlo de frequência por espectador, limite diário de inícios por loja e prioridade por
   qualidade/menos exposição. A recompensa por conclusão é 0,095 USD; o encargo à loja é
   0,02 USD. A plataforma reserva uma quota diária configurável entre 50% e 95% para o seu
   inventário próprio; essa quota e o marcador de loja interna nunca são expostos nas vistas
   públicas.
4. **Qualidade**: impressões, conclusões, abandonos e reclamações alimentam o score usado na
   distribuição e nas páginas de moderação.
5. **Vendas**: registadas pela loja (`store_create_sale`) com estado próprio; a TikTok CashPay não
   intermedeia o pagamento.
6. **Finanças**: dois cofres separados (`platform_profit` e `payment_reserve`), razão de
   lançamentos imutável e obrigações por loja. A receita de uma assinatura confirmada entra
   automaticamente no cofre de lucro; o administrador financeiro pode transferir lucro para a
   reserva e registar obrigações por loja. Os saldos são sempre derivados dos lançamentos, nunca
   editados manualmente. A loja consulta as suas vendas, assinaturas e obrigações em
   `/app/loja/financas`.
7. **Verificação automática**: a conta fica 5 minutos em verificação interna e o perfil de
   anunciante 5 minutos após a criação da primeira loja. Os limites são aplicados por gatilhos
   no servidor; a UI mostra a contagem e não permite contornar o bloqueio.
8. **País e moeda**: o país indicado no registo define a moeda sugerida e a bandeira
   apresentada; o utilizador pode ajustar a moeda no registo. O front-end converte planos,
   taxas e recompensas para essa moeda. Angola/AOA continua disponível, mas o default é
   Reino Unido/GBP.
9. **Participação e declaração de rendimentos**: produto separado da assinatura de loja. O
   participante compra um plano, acumula retornos variáveis e, ao atingir o limite de referência
   de 420% do valor do plano, fica obrigado a declarar os rendimentos do período. A declaração
   semanal tem taxa de 15% sobre os rendimentos aprovados no período; depois da confirmação é
   emitido um selo verificável e é aplicado um bónus de 18% à capacidade de anúncios da loja
   ativa durante 30 dias. Sem loja ativa, o bónus fica pendente e é aplicado quando a loja for
   ativada. KYC pode ser exigido antes da compra. A configuração de comunidade (obrigatória ou
   não, e mínimo de membros) é feita em `/admin/comunidade-cupoes`; os planos e a ativação do
   produto são geridos em `/admin/participacao`.


## Stack

- React 18 + TypeScript + Vite + Tailwind, React Router.
- Supabase (Postgres + RLS + RPC `security definer`, Auth, Storage).
- Capacitor 9 para o APK Android. O `appId` `uk.tiktokcashpay.app` identifica a aplicação Android.

## Estrutura

```
src/
  pages/            site informativo, área da loja, admin, audiência
  components/       UI partilhada
  lib/              cliente Supabase, backend tipado, config
supabase/
  migrations/       esquema, RLS, funções RPC, seed, auto-confirmação
  admin/            criação de contas de equipa
tests/              vitest (componentes) e node:test (unidades)
android/            projeto Capacitor Android
```

## Desenvolvimento

```bash
npm install
cp .env.example .env      # preencher as variáveis
npm run dev
```

Variáveis (Vite):

```
VITE_SUPABASE_URL=https://<projeto>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<chave publicável>
VITE_PUBLIC_URL=https://<dominio>
```

Sem URL e chave a aplicação mostra um aviso de configuração em falta. Para desenvolvimento
sem Supabase, defina `VITE_DEMO_MODE=true`; o modo local guarda dados apenas no navegador.
Para testar as operações num browser normal, defina `VITE_FORCE_APP=true` apenas no ambiente
de desenvolvimento. Em produção deve ficar `false`.

### Base de dados

Aplicar as migrações por ordem em `supabase/migrations/` (SQL Editor ou `supabase db push`).
`005_seed.sql` cria apenas as regras de distribuição. `017_assinaturas_rotacao_distribuicao.sql`
introduz o plano semestral, a rotação de contas e os limites diários;
`018_protecao_lojas_plataforma.sql` impede remover o marcador de loja interna, eliminá-la ou
atribuir-lhe uma assinatura; `019_resumo_financeiro_restrito.sql` retira os valores financeiros do resumo
para perfis que não sejam administradores ou financeiros; `020_limites_fora_das_vistas_da_loja.sql`
reforça essa remoção nas respostas já criadas por migrações anteriores; `021_relatorios_auditoria_financeiros.sql`
retira valores de assinaturas e recebimentos dos relatórios e da auditoria para moderadores;
`022_financas_base.sql` cria o razão financeiro, os dois cofres e as obrigações por loja;
`023_carteira_utilizadores.sql` mantém a moeda do perfil e as estruturas financeiras históricas;
`024_site_media_verificacao.sql` acrescenta o conteúdo editável do site, o bucket `site-media`
e a verificação temporizada; `025_site_stats.sql` cria os números públicos editáveis
(lojas, anúncios, downloads e assinatura); `026_site_video.sql` permite ao administrador
adicionar um vídeo do YouTube à página inicial. `071_participacao_declaracoes.sql` cria os planos
de participação, compras, retornos, declarações, pagamentos, selos e bónus;
`073_participacao_config_e_beneficios.sql` fecha a configuração de comunidade, a aplicação e
expiração do bónus e as leituras de resumo; `074_recompensa_por_view.sql` fixa a recompensa
por visualização/conclusão em 0,095 USD na configuração global e nos pacotes. `052_verificacao_5min_moeda_local.sql` reduz a
verificação normal para 5 minutos e expõe os câmbios públicos; `053_moeda_local_confirmacoes_ajustes.sql`
guarda o valor e a moeda local no pedido de adesão; `054_validacao_video_limites.sql` aplica no SQL
a mesma validação de links de vídeo do frontend e serializa a verificação de quota por loja.
A carteira e os levantamentos estão disponíveis em `/app/carteira` e `/admin/carteira`.
Os limites diários e a quota de inventário próprio ficam apenas nas vistas administrativas,
nunca nas vistas da loja ou públicas. As contas bancárias da
plataforma **não** são criadas por seed: um administrador configura-as em `/admin/bancos` antes
de qualquer assinatura. A conta de destino de cada pedido é atribuída por rotação diária e só
essa conta é devolvida ao lojista. `007_auto_confirm_signup.sql` e
`075_confirmacao_email_desativada.sql` mantêm o registo sem confirmação de email; o Supabase Auth
está com `mailer_autoconfirm=true`.

### Conta de administração

```sql
-- supabase/admin/create_staff.sql
select public.create_staff('equipa@exemplo.com', 'palavra-passe-forte', 'admin');
```

Perfis em `user_roles` (`admin`, `finance`, `moderator`, `support`) vêem `/admin`. As áreas
financeiras (`/admin/pagamentos`, `/admin/bancos`, `/admin/recebimentos`) exigem `admin` ou
`finance`; a moderação exige `admin` ou `moderator`. A gestão de acessos
(`/admin/utilizadores`) exige `admin`. Todas as restrições são aplicadas no servidor, não só
na navegação. A área `/app` só mostra lojas onde a conta é
proprietária ou membro (`v_my_stores`), mesmo para contas de equipa.

O histórico em `/app/atividade` lê `my_activity`, que devolve apenas eventos do `viewer_ref`
associado à conta em `profiles.viewer_ref` (ligado pelo player quando há sessão iniciada).

## Testes

```bash
npm run typecheck
npm run test:unit
npm run test:component
npm run test          # typecheck + unit + componentes
DOCKER="sudo docker" bash supabase/tests/run.sh   # migrações + smoke SQL
```

O smoke SQL aplica todas as migrações por ordem, testa permissões, assinatura, moderação,
distribuição e isolamento entre lojas, e termina com `TikTok CashPay SQL SMOKE: OK`.
Estado atual: 38 testes unitários, 74 testes de componente e smoke SQL até à migração 074.

## Deploy do site e da PWA

O site e a PWA usam a mesma SPA (BrowserRouter): o servidor tem de devolver `index.html` em
rotas desconhecidas. O browser dá acesso completo à conta e à loja; a PWA
(`start_url: ./app`, `display: standalone`) é opcional e acrescenta o ícone no ecrã inicial.
`VITE_FORCE_APP` deve ficar `false` em produção.

O deployment oficial é **GitHub Pages**, através de `.github/workflows/pages.yml`:

- O workflow constrói com `VITE_BASE=/<nome-do-repositorio>/`.
- `dist/index.html` é copiado para `dist/404.html` para as rotas da SPA funcionarem.
- `public/.nojekyll` impede o Jekyll de ignorar os assets.
- O URL público é `https://<owner>.github.io/<repositorio>/`.

Para testar localmente com o mesmo subcaminho:

```bash
VITE_BASE=/tiktok-cashpay/ VITE_PUBLIC_URL=https://tiktocashpay.github.io/tiktok-cashpay npm run build
```

Também funciona em Netlify (`public/_redirects`) e Nginx (`try_files $uri $uri/ /index.html;`).

## Pacotes de entrega

```bash
npm run package:releases
```

Gera em `entrega/`:

- `TikTok_CashPay_1_Fonte.zip` — código-fonte completo (via `git archive`, portanto o commit atual
  tem de estar feito).
- `TikTok_CashPay_2_HTMLTOAPP.zip` — build de ficheiro único, com `HashRouter` e modo aplicativo,
  pronto para o HTML to App. Inclui instruções.
- `TikTok_CashPay_3_GitHub_Pages.zip` — build estático com ícones, manifest e service worker,
  pronto para GitHub Pages e para instalar como PWA no Windows/Android/iOS.
- `SHA256SUMS.txt` — hashes dos três pacotes.

Para gerar manualmente o pacote HTML-to-app:

```bash
VITE_APP_TARGET=htmltoapp VITE_BASE=./ npx vite build --outDir dist-htmltoapp
```

O pacote HTML-to-app usa um único `index.html` (JS/CSS inline) e rotas `#/...`, sem
depender de reescrita de rotas no servidor.

## App Android

```bash
npm run android:sync     # build web + cap sync
npm run android:apk      # gera app-debug.apk
```

O APK de debug sai em `android/app/build/outputs/apk/debug/app-debug.apk`. Para publicar,
criar um keystore, configurar `android/key.properties` e correr `npm run android:aab`.

O ficheiro servido em `/aplicativo` vem de `appDownloadUrl`, definido pela variável `VITE_APK_URL`
(por exemplo, `<SUPABASE_URL>/storage/v1/object/public/downloads/tiktok-cashpay.apk`). Sem essa
variável, o botão de APK fica oculto até existir uma versão publicada.

## Segurança

- Toda a lógica sensível está em funções `security definer` com verificação de permissões e
  `search_path` fixo; RLS activo em todas as tabelas de negócio.
- Decisões de assinatura, moderação, renovação e recebimentos ficam em `audit_logs` com autor, motivo e data.
- O painel nunca pede credenciais bancárias: apenas dados públicos de transferência.
