# PUBLYX

Marketplace de publicidade para Angola. Lojas independentes anunciam, a PUBLYX verifica,
modera e distribui. A venda é fechada e paga **diretamente à loja**; a plataforma cobra
apenas a adesão de **25 USD**.

O **site no browser é informativo**: apresenta a plataforma, o catálogo público e a
aplicação. Entrar, criar loja, gerir anúncios, vendas, audiência e administração são
operações do **aplicativo** (APK Android ou PWA instalada).

## Áreas

| Área | Rotas | Onde | Quem usa |
| --- | --- | --- | --- |
| Site informativo | `/`, `/mercado`, `/lojas`, `/loja/:slug`, `/anuncio/:id`, `/como-funciona`, `/aplicativo` | Browser | Qualquer visitante |
| Área do utilizador | `/app`, `/app/atividade`, `/app/perfil` | Aplicativo | Qualquer conta autenticada |
| Área da loja | `/app/criar-loja`, `/app/adesao`, `/app/loja/*` | Aplicativo | Conta proprietária ou membro da loja |
| Painel de administração | `/admin`, `/admin/lojas`, `/admin/pagamentos`, `/admin/bancos`, `/admin/moderacao`, `/admin/distribuicao`, `/admin/qualidade`, `/admin/auditoria`, `/admin/recebimentos`, `/admin/relatorios` | Aplicativo | Equipa PUBLYX |
| Segurança e acessos | `/admin/utilizadores` | Aplicativo | Apenas `admin` |
| Audiência | `/ver` | Aplicativo | Público que consome anúncios |

O catálogo público é só de leitura: não cria conta, não abre loja e não altera dados. As
rotas operacionais abertas num browser normal mostram a página **“Este site é informativo”**
com instruções para instalar o aplicativo. O aplicativo é reconhecido por
`Capacitor.isNativePlatform()` (APK) ou por `display-mode: standalone` /
`navigator.standalone` (PWA instalada).

## Regras de negócio

1. **Adesão**: o lojista cria a loja, recebe os dados bancários da PUBLYX, transfere 25 USD e
   envia o comprovativo. A loja só fica `active` depois de um administrador confirmar a
   evidência no painel. O comprovativo nunca equivale a pagamento confirmado.
2. **Anúncios**: criados em `draft` pela loja, submetidos para `submitted`, revistos pelo
   administrador (`approved` / `changes_requested` / `rejected`). Só depois da aprovação a loja
   ativa o anúncio (`active`), respeitando o limite da loja.
3. **Distribuição**: `next_ad` escolhe anúncios aprovados e ativos de lojas ativas, com
   controlo de frequência por espectador e prioridade por qualidade/menos exposição. Cada
   entrega fica registada em `ad_distributions` com evento e tempo visto.
4. **Qualidade**: impressões, conclusões, abandonos e reclamações alimentam o score usado na
   distribuição e nas páginas de moderação.
5. **Vendas**: registadas pela loja (`store_create_sale`) com estado próprio; a PUBLYX não
   intermedeia o pagamento.

## Stack

- React 18 + TypeScript + Vite + Tailwind, React Router.
- Supabase (Postgres + RLS + RPC `security definer`, Auth, Storage).
- Capacitor 9 para o APK Android (`ao.publyx.app`).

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
`005_seed.sql` cria apenas as regras de distribuição. As contas bancárias da plataforma
**não** são criadas por seed: um administrador configura-as em `/admin/bancos` antes de
qualquer adesão. `007_auto_confirm_signup.sql` confirma o email no registo (fluxo sem
servidor de email).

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

O smoke SQL aplica todas as migrações por ordem, testa permissões, adesão, moderação,
distribuição e isolamento entre lojas, e termina com `PUBLYX SQL SMOKE: OK`.

## Deploy do site e da PWA

O site e a PWA usam a mesma SPA (BrowserRouter): o servidor tem de devolver `index.html` em
rotas desconhecidas. No browser normal o site fica informativo; instalado como PWA
(`start_url: /app`, `display: standalone`) abre a aplicação e liberta as operações.
`VITE_FORCE_APP` deve ficar `false` em produção.

- **Vercel**: `vercel.json` já inclui o rewrite.
- **Netlify**: `public/_redirects` é copiado para o build.
- **Nginx**: `try_files $uri $uri/ /index.html;`

Para alojar no Supabase Storage é necessário um servidor/edge function que devolva os MIME
corretos; Vercel, Netlify ou Nginx são mais simples.

## Pacotes de entrega

```bash
npm run package:releases
```

Gera em `entrega/`:

- `PUBLYX_1_Fonte.zip` — código-fonte completo (via `git archive`, portanto o commit atual
  tem de estar feito).
- `PUBLYX_2_HTMLTOAPP.zip` — build de ficheiro único, com `HashRouter` e modo aplicativo,
  pronto para o HTML to App. Inclui instruções.
- `PUBLYX_3_Vercel_PWA.zip` — build estático com `vercel.json`, ícones, manifest e service
  worker, pronto para a Vercel e para instalar como PWA no Windows/Android/iOS.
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

O ficheiro servido em `/aplicativo` vem de `appDownloadUrl`
(`<SUPABASE_URL>/storage/v1/object/public/downloads/publyx.apk`). Substituir o objeto no bucket
`downloads` sempre que sair uma versão nova.

## Segurança

- Toda a lógica sensível está em funções `security definer` com verificação de permissões e
  `search_path` fixo; RLS activo em todas as tabelas de negócio.
- Decisões de adesão, moderação e recebimentos ficam em `audit_logs` com autor, motivo e data.
- O painel nunca pede credenciais bancárias: apenas dados públicos de transferência.
