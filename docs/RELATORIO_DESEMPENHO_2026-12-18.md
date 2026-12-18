# Relatório de desempenho e capacidade — 2026-12-18

## Âmbito

Este relatório cobre o fluxo de distribuição de anúncios e a entrega do frontend.
O objetivo foi medir o comportamento com uma base de **1 milhão de utilizadores**,
encontrar gargalos e deixar uma migração de índices/agregados para produção.

Não foi executado um teste de **1 milhão de utilizadores simultâneos** contra a
produção. Isso exigiria um ambiente de staging dedicado e não deve ser feito no
projeto real, porque poderia esgotar ligações, CPU e limites do Supabase e afetar
utilizadores reais.

## Ambiente

- Postgres 16 em Docker, 2 vCPU efetivas disponíveis no ambiente de teste.
- 1.000.000 de perfis.
- 100 anúncios ativos de uma loja interna.
- 1.000.000 de distribuições históricas.
- `pgbench` com 20 clientes e 5.000 transações por cliente.
- Frontend servido por `vite preview` local, 100 ligações concorrentes.

## Resultados

### Backend — `next_ad`

| Métrica | Resultado |
|---|---:|
| Sessões processadas | 100.000 |
| Transações falhadas | 0 |
| Throughput | **638 transações/s** |
| Latência média | **31,0 ms** |
| Latência com 1 cliente | **3,5 ms** |
| Throughput com 1 cliente | **287 transações/s** |
| Throughput com 5 clientes | **636 transações/s** |

O limite observado com 20 clientes vem da contenção no contador diário da mesma
loja. Com várias lojas, o contador é por loja e a contenção distribui-se. Para
uma única loja muito grande, o próximo passo é separar o contador em faixas
(buckets) por loja.

### Backend — leitura de perfil

| Métrica | Resultado |
|---|---:|
| Consultas | 100.000 |
| Falhas | 0 |
| Throughput | **20.054 consultas/s** |
| Latência média | **0,95 ms** |

### Frontend — entrega estática

| Métrica | Resultado |
|---|---:|
| Pedidos ao index | 1.000.000 |
| Respostas 200 | 1.000.000 |
| Falhas | 0 |
| Throughput médio | **7.576 pedidos/s** |
| Latência média | **12,6 ms** |
| Latência p99 | **18 ms** |
| Bytes servidos | **4,11 GB** |

O build passou a separar `react-vendor` e `supabase-vendor` do chunk principal:

- entrada principal: **435,8 kB** (113,4 kB gzip);
- React: **183,4 kB** (60,3 kB gzip);
- Supabase: **232,0 kB** (60,6 kB gzip).

O total inicial continua semelhante, mas os chunks têm hashes estáveis e podem
ficar em cache imutável. Os assets têm agora `Cache-Control: public, max-age=31536000, immutable`.

## Modelo de capacidade

Com **638 sessões/s** por instância local:

- 1.000.000 de sessões distribuídas ao longo do dia: ~12 sessões/s em média;
- 1.000.000 de sessões num pico de 10x a média: ~116 sessões/s;
- 1.000.000 de sessões num pico de 100x a média: ~1.157 sessões/s.

O teste local já cobre o pico de 10x. Para o pico de 100x é preciso:

1. Supabase com compute superior ao plano atual e connection pooler;
2. contadores por loja e, se necessário, por faixa;
3. CDN para o frontend;
4. monitorização de p95/p99, erros 429/5xx e saturação de ligações;
5. teste de carga em staging, nunca diretamente em produção.

## Alterações de produção

- `086_indices_distribuicao_escala.sql`:
  - índices para `ad_distributions` por evento/data, loja/evento/data,
    anúncio/audiência/evento/data e audiência/evento/data;
  - índice parcial de pacotes disponíveis;
  - índice parcial de anúncios ativos por loja;
  - contador diário por loja mantido por trigger;
  - `next_ad` passou a usar janelas `created_at` sargáveis e o contador diário,
    em vez de varrer as distribuições do dia em cada chamada.
- Frontend:
  - chunks de vendor;
  - cache imutável para `/assets`;
  - service worker com cache `v2`.
- Testes:
  - suite SQL completa com `086`;
  - 57 testes unitários e 81 de componente;
  - `npm audit` sem vulnerabilidades.

## Como reproduzir

```bash
DOCKER="sudo -n docker" bash scripts/load_test_1m.sh
bash scripts/load_test_frontend_1m.sh
```

Os relatórios são escritos em `entrega/perf_backend_1m.txt` e
`entrega/perf_frontend_1m.txt`.
