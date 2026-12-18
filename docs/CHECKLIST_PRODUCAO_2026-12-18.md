# Checklist de produção — versão 1.1.0

## 1. Antes de publicar

- [ ] Confirmar que o projeto Supabase de produção tem backup recente.
- [ ] Aplicar `supabase/migrations/086_indices_distribuicao_escala.sql`.
- [ ] Confirmar que existem `distribution_daily_counters` e os índices `distributions_*`.
- [ ] Executar `select public.next_ad('smoke-producao')` e confirmar que devolve um anúncio ou o motivo esperado.
- [ ] Confirmar que `distribution_daily_counters` tem a linha do dia atual e que o valor cresce após uma chamada a `next_ad`.
- [ ] Confirmar que `086` não foi aplicada duas vezes com dados antigos sem necessidade; a migração é idempotente para tabelas/índices, mas o backfill dos contadores substitui os valores dos últimos 3 dias.

## 2. Publicar

- [ ] `git push origin main` com um token com `contents: write`.
- [ ] Criar a release `v1.1.0` e anexar os quatro ZIPs e `SHA256SUMS.txt`.
- [ ] Confirmar que o workflow do GitHub Pages terminou em `success`.
- [ ] Confirmar que o Vercel fez deploy do commit `main`.
- [ ] Confirmar que `/downloads/` abre e que os quatro links devolvem 200.

## 3. Verificação pós-deploy

- [ ] `curl -I https://<domínio>/` devolve 200 e os headers de segurança.
- [ ] `curl -I https://<domínio>/assets/<ficheiro>.js` devolve `Cache-Control: public, max-age=31536000, immutable`.
- [ ] Abrir a app em janela anónima e completar: registo, login, escolher loja, ver anúncio, concluir view.
- [ ] Confirmar no Supabase que a distribuição foi criada e que o contador diário subiu.
- [ ] Confirmar que `/admin/planos` guarda um pacote com o assistente ativo e rejeita um preço abaixo do custo.
- [ ] Confirmar que o service worker antigo é substituído (`tiktok-cashpay-v2`).

## 4. Monitorização das primeiras 48 horas

- [ ] p95 de `next_ad` abaixo de 100 ms; p99 abaixo de 250 ms.
- [ ] Erros 5xx abaixo de 0,5%.
- [ ] Erros 429 apenas dentro do limite esperado.
- [ ] Ligação ao Postgres abaixo de 70% do pool.
- [ ] CPU do Supabase abaixo de 70% no pico.
- [ ] Nenhuma loja a bater no `daily_start_cap` antes do fim do dia sem explicação.
- [ ] `distribution_daily_counters` sem valores negativos.

## 5. Capacidade

O teste local com 1 milhão de perfis deu 638 sessões/s e 31 ms de latência média
com 20 clientes. Para um pico de 100x a média de 1 milhão de sessões/dia
(~1.157 sessões/s), é preciso:

- [ ] Subir o compute do Supabase e confirmar o pool de ligações.
- [ ] Repetir o teste em staging com `scripts/load_test_1m.sh`.
- [ ] Se houver uma única loja com muito tráfego, separar o contador diário em faixas.
- [ ] Manter CDN à frente do frontend.
- [ ] Definir alertas para p95/p99, 5xx, 429 e saturação do pool.
