# TikTok CashPay

Marketplace de publicidade com lojas independentes, inventário central e distribuição auditada. A venda é fechada e paga **diretamente à loja**; a plataforma cobra uma **assinatura semestral** por loja e coordena a distribuição dos anúncios aprovados.

O **site no browser** apresenta a plataforma, o catálogo público e permite entrar, criar conta e gerir a loja. A aplicação Android/PWA é opcional e usa a mesma conta, as mesmas rotas e as mesmas operações.

## Estado atual

- Site público, marketplace, páginas de loja, detalhe de anúncio, planos, participação e transparência.
- Área do utilizador com feed, atividade, perfil, carteira, compras, afiliados, KYC e segurança.
- Área da loja com anúncios, vendas, recebimentos, relatórios, pacotes, finanças e pagamentos a utilizadores.
- Painel administrativo com lojas, assinaturas, bancos, moderação, distribuição, qualidade, participação, comunidade/cupões, KYC, recebimentos, carteira, obrigações, relatórios e auditoria.
- **Módulo de risco e fraude** em `/admin/risco`, com pontuação, liquidez, runway, série diária e contas sob vigilância guardadas apenas por hash SHA-256.
- Backend Supabase com RLS, funções `security definer`, auditoria e migrações versionadas.
- Modo demo local (`VITE_DEMO_MODE=true`) para desenvolvimento sem Supabase.

## Áreas e rotas

| Área | Rotas principais | Quem usa |
| --- | --- | --- |
| Site público | `/`, `/mercado`, `/lojas`, `/loja/:slug`, `/anuncio/:id`, `/publicidade/:slug`, `/tabelas`, `/transparencia`, `/como-funciona`, `/planos`, `/participacao`, `/aplicativo`, `/politica-pagamentos` | Qualquer visitante |
| Autenticação | `/entrar`, `/registar`, `/recuperar-password`, `/redefinir-password`, `/termos`, `/privacidade` | Visitantes e contas |
| Área do utilizador | `/app`, `/app/visao-geral`, `/app/atividade`, `/app/compras`, `/app/participacao`, `/app/carteira`, `/app/afiliados`, `/app/perfil`, `/app/seguranca`, `/app/verificacao`, `/app/publicidade-externa` | Conta autenticada |
| Área da loja | `/app/criar-loja`, `/app/assinatura`, `/app/loja`, `/app/loja/anuncios`, `/app/loja/vendas`, `/app/loja/recebimentos`, `/app/loja/pagar-utilizadores`, `/app/loja/relatorios`, `/app/loja/pacotes`, `/app/loja/compras`, `/app/loja/financas` | Proprietário ou membro da loja |
| Administração | `/admin`, `/admin/lojas`, `/admin/pagamentos`, `/admin/bancos`, `/admin/planos`, `/admin/comunidade-cupoes`, `/admin/participacao`, `/admin/moderacao`, `/admin/distribuicao`, `/admin/qualidade`, `/admin/auditoria`, `/admin/recebimentos`, `/admin/carteira`, `/admin/obrigacoes`, `/admin/relatorios-financeiros`, `/admin/relatorios`, `/admin/kyc`, `/admin/risco`, `/admin/seguranca`, `/admin/site`, `/admin/videos`, `/admin/empresa`, `/admin/publicidade-externa` | `admin`, `finance`, `moderator` ou `support`, conforme a rota |
| Gestão de acessos | `/admin/utilizadores` | Apenas `admin` |
| Audiência | `/ver` | Público que consome anúncios |

O catálogo público é só de leitura. As rotas operacionais funcionam no browser; o aplicativo é reconhecido por `Capacitor.isNativePlatform()` (APK) ou por `display-mode: standalone` / `navigator.standalone` (PWA instalada) e apenas ajusta a navegação.

## Regras de negócio

1. **Assinatura semestral.** O lojista cria a loja, recebe uma conta de destino por rotação diária, transfere o equivalente do plano na moeda da conta e envia o comprovativo. A loja só fica `active` depois de um administrador confirmar a evidência. A confirmação abre um período de seis meses. Cupões de isenção substituem o pagamento e ficam registados como resgate.
2. **Comunidade.** Quando a plataforma exige comunidade, o pedido inclui link de WhatsApp/Telegram e número de membros; a loja só ativa depois da verificação.
3. **Anúncios.** A loja cria em `draft`, submete para revisão e o administrador decide (`approved`, `changes_requested` ou `rejected`). Só depois da aprovação a loja ativa o anúncio, respeitando o limite e a assinatura válida.
4. **Distribuição.** O motor escolhe anúncios aprovados e ativos de lojas ativas, com controlo de frequência por espectador, limite diário por loja e prioridade por qualidade/menos exposição. A recompensa por conclusão é 0,095 USD; o encargo à loja é 0,02 USD. A quota de inventário próprio é configurável e nunca é exposta nas vistas públicas.
5. **Qualidade.** Impressões, conclusões, abandonos e reclamações alimentam o score usado na distribuição e na moderação.
6. **Vendas.** Registadas pela loja com estado próprio (`created`, `awaiting_payment`, `payment_reported`, `confirmed`, `cancelled`, `disputed`). O pagamento é feito diretamente à loja; a plataforma mantém o registo para auditoria.
7. **Finanças.** Dois cofres separados (`platform_profit` e `payment_reserve`), razão de lançamentos imutável e obrigações por loja. Os saldos são derivados dos lançamentos, nunca editados manualmente. A loja consulta vendas, assinaturas e obrigações em `/app/loja/financas`.
8. **Conta imediata e KYC.** A conta pode ser usada logo após o registo. O KYC é obrigatório antes do primeiro levantamento e pode ser exigido antes da compra de participação.
9. **País e moeda.** O país do registo define a moeda sugerida e a bandeira; o utilizador pode ajustar a moeda. O front-end converte planos, taxas e recompensas para essa moeda. Angola/AOA continua disponível, mas o default é Reino Unido/GBP.
10. **Participação e declaração.** Produto separado da assinatura de loja. O participante compra um plano, acumula retornos variáveis e, ao atingir o limite de referência de 420% do valor do plano, declara os rendimentos do período. A declaração semanal tem taxa de 15% sobre os rendimentos aprovados; depois da confirmação é emitido um selo verificável e é aplicado um bónus de 18% à capacidade de anúncios da loja ativa durante 30 dias.

## Risco e fraude

A rota `/admin/risco` exige `admin` ou `finance`.

- **Pontuação 0–100** calculada a partir do rácio entradas/saídas, pressão de levantamentos nas últimas 24 horas, reserva disponível, runway, contas sob vigilância e levantamentos suspeitos.
- **Estados**: `low`, `medium`, `high`, `critical` e `SEM_DADOS` quando ainda não há movimentos suficientes. A ausência de dados não é apresentada como insolvência.
- **Série diária** dos últimos 7 dias com entradas, saídas, novos utilizadores e contas de destino.
- **Contas sob vigilância**: o número completo nunca é guardado. O browser normaliza o identificador (apenas letras e números, maiúsculas), calcula SHA-256 e envia o hash. A RPC faz a mesma normalização ao comparar com levantamentos.
- **Auditoria**: criar, editar e ativar/desativar uma conta gera registo em `audit_logs`.
- **Migração**: `supabase/migrations/083_modulo_risco_fraude.sql`.

## Stack

- React 18 + TypeScript + Vite + Tailwind + React Router.
- Supabase (Postgres + RLS + RPC `security definer`, Auth e Storage).
- Capacitor 9 para Android. O `applicationId` e o `namespace` predefinidos são `uk.tiktokcashpay.app`.
- Vitest para componentes e `node:test` para unidades.

## Estrutura

```
src/
  pages/            site público, área do utilizador, loja, admin e audiência
  components/       UI partilhada, Shell, formulários e tabelas
  lib/              cliente Supabase, backend tipado, demo local, regras e utilitários
supabase/
  migrations/       esquema, RLS, funções RPC, seed e correções versionadas
  admin/            criação de contas de equipa
  tests/            smoke SQL e testes de migrações
docs/
  documentos_tiktok_cashpay/  documentos oficiais em PDF e TXT
tests/
  unit/             regras puras com node:test
  component/        testes de interface com Vitest
android/            projeto Capacitor Android
scripts/            pré-render, empacotamento e geração de documentos
```

## Desenvolvimento

```bash
npm install
cp .env.example .env
npm run dev
```

Variáveis Vite:

```env
VITE_SUPABASE_URL=https://<projeto>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<chave-publicavel>
VITE_PUBLIC_URL=https://<dominio>
VITE_DEMO_MODE=false
VITE_FACEBOOK_AUTH_ENABLED=false
VITE_FORCE_APP=false
```

- Sem URL e chave, a aplicação mostra um aviso de configuração em falta.
- Para desenvolvimento sem Supabase, use `VITE_DEMO_MODE=true`. O modo demo guarda os dados no `localStorage` do navegador.
- `VITE_FORCE_APP=true` serve apenas para testar operações no browser em desenvolvimento. Em produção deve ficar `false`.
- `VITE_APK_URL` define o link do APK em `/aplicativo`. Sem essa variável, o botão fica oculto.

### Login com Facebook (opcional)

1. Crie uma app em `developers.facebook.com` e adicione **Facebook Login**.
2. Defina o URI de redirecionamento `https://<projeto>.supabase.co/auth/v1/callback`.
3. No Supabase, ative o provider Facebook em **Authentication > Providers**.
4. Confirme o **Site URL** e adicione `https://<dominio>/app` às redirect URLs.
5. Coloque a app Meta em modo **Live** e defina `VITE_FACEBOOK_AUTH_ENABLED=true`.
6. Reconstrua o site.

As permissões usadas são `email` e `public_profile`, que não exigem App Review.

## Base de dados e migrações

As migrações estão em `supabase/migrations/` e devem ser aplicadas por ordem. A mais recente é `086_indices_distribuicao_escala.sql`.

Com Supabase CLI ligado ao projeto:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

Ou, com uma ligação Postgres:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/086_indices_distribuicao_escala.sql
```

Pontos importantes:

- `005_seed.sql` cria apenas as regras de distribuição.
- As contas bancárias da plataforma **não** são criadas por seed: um administrador configura-as em `/admin/bancos` antes de qualquer assinatura.
- A conta de destino de cada pedido é atribuída por rotação diária e só essa conta é devolvida ao lojista.
- `007_auto_confirm_signup.sql` e `075_confirmacao_email_desativada.sql` mantêm o registo sem confirmação de email; o Supabase Auth deve ter `mailer_autoconfirm=true`.
- `082_remover_verificacao_5min.sql` remove a verificação temporizada; a conta fica utilizável imediatamente.
- `083_modulo_risco_fraude.sql` cria `fraud_watch_accounts`, as RPCs de risco e a vista de retrato usada por `/admin/risco`.
- `084_endurecimento_auditoria.sql` revoga a leitura direta de `audit_logs`; a auditoria passa apenas pelo RPC `admin_audit_logs`, que esconde entradas financeiras de quem não tem `can_finance`.
- `085_preco_assistido_backend.sql` acrescenta `p_price_assistant` ao RPC `admin_save_package`; com o assistente ativo, o backend rejeita pacotes abaixo do custo real de recompensas. Com o assistente desativado, o admin pode guardar qualquer preço.
- `086_indices_distribuicao_escala.sql` acrescenta índices para o fluxo de distribuição, um contador diário por loja e otimiza `next_ad` para não varrer as distribuições do dia em cada pedido. O relatório está em `docs/RELATORIO_DESEMPENHO_2026-12-18.md`.
- Em `/admin/planos`, o interruptor **Assistente de preços** calcula o mínimo seguro dos pacotes a partir da recompensa e da cobrança por visualização. Ativo, impede guardar um pacote abaixo do custo; desativado, o admin escolhe qualquer preço sem cálculos nem bloqueios.
- O KYC e os comprovativos usam buckets privados. Nunca coloque a `service_role` no frontend.

### Conta de administração

```sql
-- supabase/admin/create_staff.sql
select public.create_staff('equipa@exemplo.com', 'palavra-passe-forte', 'admin');
```

Perfis em `user_roles`: `admin`, `finance`, `moderator` e `support`. As áreas financeiras exigem `admin` ou `finance`; a moderação exige `admin` ou `moderator`; a gestão de acessos exige `admin`. As restrições são aplicadas no servidor, não apenas na navegação.

## Testes

```bash
npm run typecheck
npm run test:unit
npm run test:component
npm test                  # typecheck + unit + componentes
npm run test:sql          # smoke SQL com Docker
npm run audit             # npm audit --audit-level=high
```

Estado atual:

- 57 testes unitários.
- 81 testes de componente.
- Smoke SQL aplica as migrações por ordem e testa permissões, assinatura, moderação, distribuição, isolamento entre lojas e o módulo de risco.

## Deploy do site e da PWA

O site e a PWA usam a mesma SPA com `BrowserRouter`; o servidor deve devolver `index.html` em rotas desconhecidas. O browser dá acesso completo à conta e à loja; a PWA (`start_url: ./app`, `display: standalone`) é opcional.

O deployment oficial é **GitHub Pages**, através de `.github/workflows/pages.yml`:

- O workflow constrói com `VITE_BASE=/<nome-do-repositorio>/`.
- `dist/index.html` é copiado para `dist/404.html`.
- `public/.nojekyll` impede o Jekyll de ignorar os assets.
- O URL público é `https://<owner>.github.io/<repositorio>/`.

Para testar localmente com subcaminho:

```bash
VITE_BASE=/tiktok-cashpay/ VITE_PUBLIC_URL=https://tiktocashpay.github.io/tiktok-cashpay npm run build
```

Também funciona em Vercel, Netlify (`public/_redirects`) e Nginx (`try_files $uri $uri/ /index.html;`).

## Pacotes de entrega

```bash
npm run package:releases
```

Gera em `entrega/`:

- `TikTok_CashPay_1_Fonte.zip` — código-fonte completo, migrações, testes e configuração.
- `TikTok_CashPay_2_HTMLTOAPP.zip` — build de ficheiro único, com `HashRouter` e modo aplicativo, pronto para HTML to App.
- `TikTok_CashPay_3_Vercel.zip` — build estático com base `/`, pronto para Vercel.
- `TikTok_CashPay_3_GitHub_Pages.zip` — build estático com base `/tiktok-cashpay/`, pronto para GitHub Pages/PWA.
- `TikTok_CashPay_Completo.zip` — pacotes, APK quando gerado, auditoria e hashes.
- `SHA256SUMS.txt` — hashes dos pacotes.

O pacote HTML-to-app usa um único `index.html` (JS/CSS inline) e rotas `#/...`, sem depender de reescrita de rotas no servidor.

## App Android

```bash
npm run android:sync     # build web + cap sync
npm run android:apk      # gera app-debug.apk
```

O APK de debug sai em `android/app/build/outputs/apk/debug/app-debug.apk`. Para publicar, criar um keystore, configurar `android/key.properties` e correr `npm run android:aab`.

## Segurança

O relatório de lançamento, com evidências e riscos residuais, está em [`docs/RELATORIO_SEGURANCA_2026-12-18.md`](docs/RELATORIO_SEGURANCA_2026-12-18.md).

- Toda a lógica sensível está em funções `security definer` com verificação de permissões e `search_path` fixo; RLS ativo em todas as tabelas de negócio.
- Decisões de assinatura, moderação, renovação, recebimentos e risco ficam em `audit_logs` com autor, motivo e data. A leitura direta da tabela está revogada; o RPC `admin_audit_logs` aplica o filtro financeiro.
- O painel nunca pede credenciais bancárias: apenas dados públicos de transferência.
- Contas sob vigilância guardam apenas o hash SHA-256 e uma máscara; o número completo não é persistido.
- Comprovativos e documentos KYC ficam em buckets privados, com limites de tipo/tamanho e URLs assinados de curta duração.
- O frontend só recebe a chave publicável do Supabase. `service_role`, chaves secretas e tokens de gestão nunca entram no build.
- CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` e `X-Content-Type-Options` estão definidos em `vercel.json` e `public/_headers`; o `index.html` inclui CSP e `Referrer-Policy` para GitHub Pages.
- O registo sem confirmação de email é uma decisão de produto. O KYC continua obrigatório para participação e levantamentos, e o MFA é obrigatório para todas as contas de equipa.
- Não coloque `service_role`, palavras-passe de base de dados ou segredos de Auth no frontend.

## Limitações e operação

- As migrações `083`, `084`, `085` e `086` têm de estar aplicadas no projeto Supabase antes de abrir `/admin/risco`, `/admin/auditoria` e o assistente de preços.
- A confirmação de pagamentos exige evidência verificável; uma imagem de comprovativo não equivale a pagamento confirmado.
- O APK de produção tem de ser assinado com uma chave própria. A alteração do `applicationId` implica instalação nova, não atualização incremental.
- O modo demo não substitui o Supabase em produção: serve para desenvolvimento e QA local.
