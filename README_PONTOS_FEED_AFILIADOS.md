# TikTok CashPay — Pontos, Feed Pago e Afiliados

**Estado:** implementação inicial em 2026-12-23, fechada na migração `139`. A página `/app/pontos` mostra o catálogo de pacotes de espectador e o comprovativo; o feed `/app` entra em modo pago quando o pacote está ativo e a flag `paid_feed_enabled` está ligada. O fecho diário corre por `pg_cron` às 23:59 de `Africa/Luanda` e também de forma preguiçosa quando o utilizador consulta o resumo. O administrador gere catálogo, compras e limites em `/admin/feed-pago`.

Este documento junta as regras do feed grátis, do feed pago com pacote de espectador, dos pontos, do programa de afiliados e dos levantamentos. O objetivo é evitar misturar dinheiro real, pontos promocionais e comissões, e fechar as proteções antifraude antes de qualquer migração.

---

## 1. Decisões fechadas

- O visitante pode ver anúncios sem conta.
- O utilizador autenticado vê os mesmos anúncios do armazém e ganha apenas pontos no feed grátis.
- O pacote semanal ou mensal é comprado pelo **espectador** para aceder ao feed pago. Não é uma assinatura de loja.
- O feed pago tem limite diário e fecha um extrato diário.
- Os ganhos do feed pago e o bónus de afiliados são origens financeiras separadas.
- Os pontos não são dinheiro disponível para levantamento; servem para qualificar o bónus base.
- O bónus base de 2.000 Kz é recorrente e exige 10.000 pontos + 10 afiliados qualificados.
- A opção de conversão escolhida é a **B**: 1.000 pontos = 200 Kz; 10.000 pontos = 2.000 Kz.

> **Nota de coerência:** a tabela recebida indicava “100 pontos = 200 Kz”. Isso não fecha com “10.000 pontos = 2.000 Kz”. A opção B corrige a aritmética: **1.000 pontos = 200 Kz**. Se a intenção fosse mesmo 100 pontos = 200 Kz, então 10.000 pontos valeriam 20.000 Kz e o bónus base de 2.000 Kz teria de ser revisto.

---

## 2. Conceitos

| Conceito | Definição |
|---|---|
| Feed grátis | Anúncios do administrador e das lojas, sem pagamento por visualização. |
| Feed pago | Anúncios elegíveis para remuneração, acessíveis com pacote de espectador ativo. |
| Pacote de espectador | Pacote semanal ou mensal comprado pelo próprio utilizador para aceder ao feed pago. |
| Pacote de anúncios | Pacote comprado pelo anunciante/loja para distribuir visualizações do seu anúncio. É um produto diferente. |
| Participação | Produto separado de planos de participação e declarações. Não se mistura com o feed pago. |
| Pontos | Unidade promocional interna, não transferível e sem valor monetário automático. |
| Dinheiro do feed pago | Saldo em moeda local gerado por visualizações pagas validadas. |
| Afiliado qualificado | Convidado direto com KYC verificado e pacote pago ativo, de duração mínima semanal. |
| Bónus de afiliados | Bónus base de 2.000 Kz + comissão de 10% ou 5% sobre o resultado elegível. |
| Extrato diário | Fecho imutável das visualizações pagas e valores de um utilizador num dia. |

---

## 3. Feed grátis

### 3.1. Visitante sem conta

- Pode entrar e ver anúncios como num feed normal.
- São apresentados anúncios do administrador e das lojas.
- Depois de três vídeos concluídos, aparece um aviso não bloqueante a convidar a criar conta ou entrar.
- O aviso pode ser fechado; o visitante continua a ver anúncios.
- Não recebe pontos nem dinheiro.
- O contador dos três vídeos é calculado no servidor, não no `localStorage`.
- Recomendação: mostrar o aviso depois do 3.º vídeo e, no máximo, uma vez por sessão.

### 3.2. Utilizador autenticado

- Vê os mesmos anúncios do armazém.
- Ganha **pontos demo**, não dinheiro.
- Os pontos são creditados apenas depois de uma visualização concluída e validada.
- Os pontos ficam pendentes durante 24 horas antes de ficarem disponíveis.
- Os pontos são apresentados na moeda local do perfil, mas continuam a ser uma unidade interna.

Regras iniciais recomendadas:

- 10 pontos por visualização concluída.
- Máximo de 30 visualizações por dia.
- Máximo de 10 por hora.
- No máximo uma conclusão do mesmo anúncio por utilizador em 24 horas.
- Máximo de 300 pontos por dia.
- Só vídeos com conclusão verificável geram pontos. Players externos sem confirmação de fim não geram pontos.

---

## 4. Feed pago com pacote de espectador

### 4.1. Produto

O pacote de espectador é um produto novo, separado de:

- `ad_packages` / ofertas das lojas, que são para anunciantes;
- `participation_plans`, que são planos de participação e declarações.

O pacote deve ter, no mínimo:

- código e nome;
- preço e moeda;
- duração em dias (semanal ou mensal);
- limite diário de anúncios pagos;
- estado ativo/inativo;
- condições comerciais e versão dos termos.

Recomendação: catálogo próprio `viewer_packages`, com compras em `viewer_package_purchases`. Não reutilizar `ad_packages` para evitar confundir o comprador com o anunciante.

### 4.2. Acesso

- O feed pago exige um pacote ativo.
- Pacote ativo: `status = active`, `starts_at <= agora < expires_at`, sem reembolso ou cancelamento.
- O limite diário de anúncios pagos é controlado no servidor.
- O limite reinicia à meia-noite de `Africa/Luanda`.
- Se não houver anúncios pagos elegíveis, o utilizador continua no feed grátis.
- O pacote expira por calendário; visualizações não usadas não transitam para o dia seguinte, salvo regra comercial explícita.

### 4.3. Remuneração

A configuração pode prever dois modos:

- `cash` — crédito em moeda local no saldo do feed pago. **Recomendado.**
- `points_cash` — crédito num saldo separado de pontos-cash, com conversão definida.

O modo `points_cash` não deve ser confundido com os pontos demo do feed grátis. São ledgers diferentes.

### 4.4. Fecho diário

No fim do dia, o sistema cria um extrato diário com:

- data;
- utilizador;
- pacote;
- visualizações pagas validadas;
- valor bruto;
- custo diário do pacote, apenas para apresentação;
- ajustes;
- valor a creditar;
- estado.

O extrato fechado é imutável. Correções fazem-se com movimentos compensatórios auditados, nunca com alteração direta do extrato.

Recomendação:

- fecho às 23:59:59 de `Africa/Luanda`;
- eventos tardios são rejeitados ou passam para o dia seguinte;
- o valor bruto é creditado ao utilizador; o custo do pacote é mostrado à parte, porque já foi pago na compra;
- o saldo do feed pago fica pendente até ao fecho e só depois fica disponível.

### 4.5. Implementação (migração 139)

- `next_paid_ad` escolhe inventário pago com pacote de anunciante confirmado, aplica o limite diário do pacote e o limite global, regista a linha `start` e reserva uma visualização.
- `record_ad_event` conclui a linha; o trigger de pontos ignora-a e o pagamento legado por visualização fica bloqueado.
- `_close_paid_feed_day` cria o extrato, o `paid_feed_earnings` e o `user_earnings` com chave de idempotência; o valor é pago pelo cofre de participantes quando o modelo de empresa está ativo.
- `close_paid_feed_days` é agendado por `pg_cron`; sem `pg_cron`, o resumo do utilizador fecha os dias anteriores quando consultado.
- O catálogo inicial (`viewer_week` a 500 Kz e `viewer_month` a 2.000 Kz) e a recompensa de 4 Kz por visualização são configuráveis em `/admin/feed-pago`.

---

## 5. Pontos

### 5.1. Natureza

- Os pontos não são criptomoeda.
- Não são transferíveis entre utilizadores.
- Não podem ser comprados, vendidos ou trocados fora da plataforma.
- Não são automaticamente dinheiro disponível.
- Servem para qualificar o bónus base e para mostrar progresso.

### 5.2. Conversão

| Regra | Valor |
|---|---|
| 1.000 pontos | 200 Kz |
| 10.000 pontos | 2.000 Kz |
| 1 ponto | 0,20 Kz |

Para outras moedas, usar o equivalente cambial publicado pela plataforma. O valor local é apenas de apresentação; a unidade de pontos é global.

### 5.3. Estados

- `pending` — crédito ainda em maturação.
- `available` — pode ser usado para qualificar.
- `locked` — reservado para um pedido de bónus.
- `consumed` — usado num bónus pago.
- `reversed` — anulado por fraude, reclamação ou erro.
- `expired` — expirado.

Recomendação: expirar pontos 12 meses após o crédito, com aviso prévio.

---

## 6. Programa de afiliados

### 6.1. Regras

| Regra | Condição |
|---|---|
| Conversão de pontos | 1.000 pontos = 200 Kz |
| Bónus base | 2.000 Kz |
| Afiliados necessários | 10 |
| Pacote mínimo dos afiliados | Semanal ativo |
| Pontos necessários | 10.000 |
| Comissão do programa | 10% |
| Comissão quando o afiliado tem loja | 5% |
| Duração da relação de afiliado | Até 12 meses |

### 6.2. Afiliado qualificado

- É convidado direto do utilizador.
- Tem conta ativa e KYC verificado.
- Tem pelo menos um pacote pago confirmado, com duração mínima de 7 dias.
- O pacote está ativo no momento do pedido.
- O pacote não foi reembolsado, cancelado ou objeto de chargeback.
- Não há auto-referência, ciclo de referências ou fraude conhecida.

Recomendação: exigir também `views_remaining > 0` para provar que o pacote ainda tem inventário ativo. Se o negócio preferir contar apenas o prazo, a regra tem de ser explícita.

### 6.3. Resultado elegível

O resultado do programa é o **valor líquido das compras de pacotes** feitas pelos afiliados qualificados durante os 12 meses da relação.

- 10% se o afiliado convidado não tiver loja.
- 5% se o afiliado convidado tiver loja ativa.
- Substitui os 5% atuais; não soma.
- Só conta o resultado novo desde o último pagamento de bónus.
- Reembolsos e chargebacks revertem a comissão.

### 6.4. Prazo

- 12 meses por cada afiliado.
- Começa no registo do convidado.
- Não renova automaticamente.
- Comissões já apuradas ficam no saldo.
- Após 12 meses, não há novas comissões para esse convidado.

### 6.5. Bónus base

- 2.000 Kz sempre que o utilizador cumpra:
  - 10.000 pontos disponíveis;
  - 10 afiliados qualificados ativos;
  - KYC aprovado;
  - termos e idade confirmados;
  - sem pedido pendente;
  - cooldown de 30 dias.
- Os 10.000 pontos são debitados no pedido.
- Se o pedido for rejeitado, os pontos voltam a disponíveis.
- Se for pago, os pontos ficam consumidos.
- O bónus é recorrente: o utilizador pode voltar a qualificar-se.

---

## 7. Levantamentos

### 7.1. Origens separadas

| Origem | O que é | Requisitos |
|---|---|---|
| Feed pago | Dinheiro gerado por visualizações pagas validadas | KYC, extrato diário fechado, sem fraude |
| Bónus de afiliados | 2.000 Kz + 10%/5% do resultado elegível | 10.000 pontos, 10 afiliados, KYC, 30 dias |

Os pontos não são convertidos automaticamente em dinheiro disponível. Só o bónus base consome pontos.

### 7.2. Regras comuns

- KYC aprovado.
- 18 anos e termos aceites.
- Dados de pagamento em nome do titular.
- Sem levantamento pendente.
- Reserva financeira suficiente.
- Primeiro levantamento com revisão manual.
- Limite de velocidade e revisão de risco.
- Histórico e auditoria completos.

### 7.3. Feed pago

- O saldo só fica disponível depois do fecho diário.
- O utilizador pode pedir levantamento do saldo disponível.
- O bónus de afiliados não é necessário para levantar o feed pago.
- Recomendação: manter um mínimo de levantamento configurável e uma revisão manual no primeiro pedido.

### 7.4. Bónus de afiliados

- O bónus base e a comissão são calculados separadamente.
- A comissão usa um “watermark”: só conta o resultado novo desde o último pagamento.
- Reembolsos, chargebacks e fraude geram clawback.
- Se o afiliado deixar de estar ativo antes do pagamento, a elegibilidade é revalidada.

---

## 8. Antifraude

### 8.1. Identidade

- Uma conta por pessoa.
- Email e telefone verificados.
- KYC antes de qualquer levantamento.
- Device fingerprint, IP e user-agent.
- Bloqueio de contas duplicadas com o mesmo dispositivo, telefone, IBAN ou carteira móvel.
- Análise de grafo de referências.

### 8.2. Visualizações

- Token de sessão emitido pelo servidor.
- Tempo mínimo de visualização no servidor.
- Verificação do tempo real decorrido.
- Uma sessão ativa por utilizador.
- Idempotência por distribuição.
- Limites por hora e por dia.
- Uma visualização paga por anúncio/utilizador/dia.
- Reversão de pontos ou dinheiro em reclamação.
- Sem recompensa para players externos não verificáveis.

### 8.3. Pacotes

- Verificar `status`, `starts_at`, `expires_at` e propriedade do pacote.
- Verificar limite diário no servidor.
- Não confiar no cliente para calcular visualizações restantes.
- Reembolso/cancelamento revoga o acesso e pode reverter ganhos.

### 8.4. Afiliados

- Proibir auto-referência.
- Proibir ciclos.
- Exigir KYC do convidado.
- Confirmar pacote pago e não reembolsado.
- Verificar dispositivo/IP/pagamento partilhados.
- Limitar a 30 convidados por conta.
- 12 meses por convidado.
- Clawback em fraude.

### 8.5. Fecho diário

- Extrato imutável.
- Correções apenas por movimentos compensatórios.
- Auditoria de quem corrigiu, quando e porquê.
- Separação entre pendente, disponível, reservado e pago.

---

## 9. Modelo de dados proposto

### 9.1. Tabelas novas

- `viewer_packages` — catálogo de pacotes de espectador.
- `viewer_package_purchases` — compras e estado dos pacotes.
- `point_settings` — regras de pontos.
- `point_ledger` — créditos, débitos, reversões e expirações.
- `paid_feed_daily_statements` — fecho diário.
- `paid_feed_earnings` — saldo do feed pago.
- `affiliate_referral_terms` — 12 meses por convidado.
- `affiliate_result_ledger` — resultado elegível.
- `affiliate_bonus_payouts` — bónus base e comissões pagos.
- `risk_events` — sinais de fraude.

### 9.2. Alterações

- `ad_distributions` — `feed_type`, `viewer_package_id`, `daily_statement_id`, `point_ledger_id`.
- `affiliate_commissions` — `term_id`, `bonus_pct`, `bonus_paid_at`.
- `finance_settings` — flags `points_enabled`, `cash_per_view_enabled`, `paid_feed_enabled`, `affiliate_bonus_enabled`.

### 9.3. RPCs

- `my_points()`
- `my_point_ledger(limit)`
- `point_withdrawal_eligibility()`
- `request_point_bonus()`
- `my_paid_feed_statement(date)`
- `request_paid_feed_withdrawal()`
- `_award_points_for_distribution()`
- `_close_paid_feed_day()`
- `_qualify_affiliate_referral()`
- `_accrue_affiliate_result()`
- `_expire_affiliate_terms()`
- `admin_review_point_bonus()`
- `admin_pay_point_bonus()`
- `admin_review_paid_feed_withdrawal()`
- `admin_pay_paid_feed_withdrawal()`

Todas as decisões de elegibilidade e valores ficam no servidor. O frontend apenas apresenta o estado.

---

## 10. Regras de integridade

- Nenhum saldo é editado à mão; tudo passa por ledger.
- Cada crédito tem chave de idempotência.
- Cada débito tem origem e autor.
- Extratos diários fechados não são alterados.
- Pontos, dinheiro do feed e bónus de afiliados têm ledgers separados.
- O mesmo evento não pode gerar pontos e dinheiro ao mesmo tempo.
- O mesmo pacote não pode ser usado por duas contas.
- O mesmo afiliado não pode contar para dois utilizadores.
- O mesmo pagamento não pode gerar duas comissões.

---

## 11. Riscos e pontos a validar

1. **Económico:** com o pacote mais barato atual de 500 Kz, 10 afiliados geram 5.000 Kz de receita; 2.000 Kz de bónus + 10% de comissão + pontos podem tornar a operação deficitária. É preciso definir o pacote semanal mínimo e o custo máximo por visualização paga.
2. **Legal:** exigir 10 pessoas com pacotes pagos para o utilizador receber pode ser qualificado como esquema em pirâmide em algumas jurisdições. Necessita revisão jurídica.
3. **Financeiro:** os pontos são uma responsabilidade contingente. O bónus base só deve ser pago se existir reserva financeira.
4. **Operacional:** o feed pago precisa de inventário pago suficiente; caso contrário, o utilizador paga o pacote e não tem anúncios elegíveis.
5. **Antifraude:** o modelo de pacote de espectador cria incentivo a contas múltiplas, dispositivos virtuais e redes de afiliados artificiais. A revisão manual do primeiro levantamento é obrigatória.

---

## 12. Parâmetros iniciais recomendados

| Parâmetro | Valor inicial |
|---|---|
| Pontos por visualização grátis | 10 |
| Máximo de visualizações grátis por dia | 30 |
| Máximo de pontos por dia | 300 |
| Maturação dos pontos | 24 horas |
| Pontos para bónus base | 10.000 |
| Valor do bónus base | 2.000 Kz |
| Afiliados qualificados | 10 |
| Duração da relação de afiliado | 12 meses |
| Comissão sem loja | 10% |
| Comissão com loja | 5% |
| Cooldown do bónus base | 30 dias |
| Limite diário do feed pago | Configurável por pacote |
| Modo de recompensa do feed pago | `cash` |
| Fecho diário | 23:59:59 em `Africa/Luanda` |
| Expiração dos pontos | 12 meses |

---

## 13. Fora de âmbito

- Não altera os planos de loja.
- Não altera os planos de participação e declarações.
- Não converte automaticamente dinheiro antigo em pontos.
- Não permite transferência de pontos entre contas.
- Não implementa pagamentos diretos da loja ao utilizador sem passar pelo ledger da plataforma.

---

## 14. Próximo passo

1. Aprovar este README.
2. Fixar o preço, duração e limite diário dos pacotes de espectador.
3. Fixar o valor por visualização paga e o modo `cash` ou `points_cash`.
4. Confirmar a regra de “pacote ativo” dos afiliados (`views_remaining > 0` ou apenas prazo).
5. Só depois criar a migração, os RPCs, os ecrãs e os testes.
