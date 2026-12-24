# Modelo financeiro TikTok CashPay

Este documento é a referência única do modelo financeiro. O código, as migrações e a interface devem seguir este documento. Se houver conflito, este README prevalece.

## Princípios

1. A assinatura da loja é receita da plataforma. Não é partilhada com o lojista, com o visualizador ou com empresas.
2. A loja é o centro do negócio. A loja compra a assinatura, vende pacotes de visualização, vende publicidade a empresas e paga aos visualizadores que trouxe pelo seu ID.
3. O visualizador compra o pacote à loja. O dinheiro do pacote entra na loja, não na plataforma.
4. A loja paga a recompensa da visualização com o dinheiro do seu cofre de clientes.
5. A plataforma só recebe a declaração de 15% depois de a loja atingir 420% do valor da assinatura.
6. A loja que declara recebe 18% de capacidade adicional de anúncios no seu plano.
7. O admin também tem lojas próprias e está sujeito ao mesmo modelo. O capital inicial dessas lojas é o fundo de pagamento aos visualizadores.
8. Todos os saldos derivam de lançamentos. Não existe edição manual de saldo.

## Assinatura

```text
Lojista paga a assinatura
  -> conta da plataforma
  -> platform_profit / platform_revenue
```

A assinatura é 100% da plataforma. O valor confirmado é a base dos 420%.

## Receita da loja

Toda a receita operacional da loja entra na loja e é repartida em três cofres:

```text
100% da receita da loja
  -> 15% cofre de declaração
  -> 60% cofre de clientes
  -> 25% cofre de lucro
```

As fontes de receita são:

- pacotes de visualização vendidos ao visualizador;
- publicidade vendida a empresas;
- participação vendida pela loja;
- outras receitas operacionais registadas pela loja.

O split é sempre 15/60/25, salvo alteração explícita da configuração financeira.

### Pacote de visualização

```text
Visualizador escolhe pacote da loja
  -> paga na conta bancária da loja
  -> submete comprovativo
  -> loja confirma o pagamento
  -> 15/60/25 nos cofres da loja
  -> pacote ativo
  -> visualizador conclui anúncio
  -> loja paga recompensa pelo cofre de clientes
```

A plataforma não recebe o dinheiro do pacote e não paga a recompensa.

### Publicidade de empresas

```text
Empresa contrata publicidade à loja
  -> paga diretamente à loja
  -> loja confirma o pagamento
  -> 15/60/25 nos cofres da loja
  -> anúncio entra no feed
```

### Participação vendida pela loja

```text
Cliente paga participação à loja
  -> loja confirma o pagamento
  -> 15/60/25 nos cofres da loja
  -> retornos pagos pelo cofre de clientes
```

## Limiar de 420%

O limiar é calculado sobre o valor confirmado da assinatura:

```text
limiar = valor_da_assinatura × 420%
```

Exemplo com assinatura de 25 USD:

```text
limiar = 25 × 4,20 = 105 USD
```

O acumulado é a receita bruta da loja convertida para USD. Quando o acumulado atinge ou ultrapassa o limiar:

1. a loja passa a estar em declaração;
2. os 15% já reservados no cofre de declaração ficam declarados;
3. as receitas seguintes criam declarações de 15%;
4. a loja recebe +18% no limite total de anúncios;
5. a loja recebe +18% no limite diário de anúncios.

Antes do limiar, os 15% ficam reservados no cofre de declaração. Não são pagos à plataforma.

## Declaração

```text
Receita da loja
  -> 15% cofre de declaração
  -> se loja já atingiu 420%
       -> declaração pendente para a plataforma
       -> admin confirma o pagamento
       -> cofre de declaração é debitado
       -> receita reconhecida na plataforma
```

A declaração é paga pela loja à plataforma. O admin não paga a declaração; recebe-a.

## Bónus de 18%

Depois de começar a declarar, a loja recebe:

```text
novo limite total = limite total anterior × 1,18
novo limite diário = limite diário anterior × 1,18
```

O bónus é aplicado uma única vez, quando a loja entra em declaração.

## Recompensa do visualizador

```text
Visualizador conclui anúncio
  -> loja que vendeu o pacote paga recompensa
  -> débito no cofre de clientes dessa loja
  -> user_earnings do visualizador
  -> user_wallet_liability
```

Se o visualizador não tiver pacote ativo, a recompensa é paga pela loja do anúncio. Se o cofre de
clientes não tiver saldo, a recompensa não é paga. A loja tem de financiar o cofre.

## Lojas do admin

O admin pode criar lojas próprias. Essas lojas:

- pagam assinatura como qualquer loja;
- têm os mesmos cofres 15/60/25;
- entram nos 420%;
- declaram 15% depois do limiar;
- recebem o bónus de 18%;
- usam o capital inicial como fundo do cofre de clientes.

O capital inicial (por exemplo, 1 milhão de Kz ou outra moeda) é transferido para o cofre de clientes da loja do admin. Não é receita da plataforma e não é pago diretamente aos visualizadores fora da loja.

## Regras de responsabilidade

- Cada loja paga as pessoas que vieram pelo seu ID.
- Cada loja paga a declaração à plataforma depois dos 420%.
- Cada loja recebe das pessoas que compram pacotes e das empresas que compram publicidade.
- A plataforma recebe a assinatura e a declaração.
- A plataforma não usa o dinheiro dos pacotes para pagar visualizadores de uma loja.
- A plataforma pode financiar o cofre de clientes de uma loja do admin como capital ou garantia, com registo próprio.

## Contas e cofres

```text
Plataforma
  platform_revenue
  platform_profit
  payment_reserve

Loja
  store_vaults.declaration
  store_vaults.clients
  store_vaults.profit

Utilizador
  user_earnings
  user_wallet_liability
```

## O que não é permitido

- Pagar visualizações com o cofre global de participantes.
- Enviar o dinheiro do pacote do visualizador para a conta da plataforma.
- Contar os 420% sobre uma participação em vez da assinatura da loja.
- Aplicar os 15% antes do limiar como pagamento à plataforma.
- Isentar a loja do admin das regras da assinatura, dos 420%, dos 15% ou dos 18%.
- Alterar saldos manualmente.

## Fórmulas

```text
receita_bruta_usd = soma das receitas da loja convertidas para USD
limiar_usd = assinatura_confirmada_usd × 4,20
declaracao = receita_bruta × 15%
cofre_clientes = receita_bruta × 60%
cofre_lucro = receita_bruta × 25%
bonus_anuncios = 18%
```

## Implementação

```text
supabase/migrations/143_modelo_loja_central.sql
  store_revenues / store_declarations
  _record_store_revenue            split 15/60/25
  _maybe_start_store_declaration   limiar de 420% e bónus de 18%
  _settle_completed_distribution   recompensa paga pela loja do pacote
  store_finance                    resumo, cofres, declarações e obrigações
  admin_pay_store_declaration      recebimento da declaração
  admin_fund_store_clients         capital para o cofre de clientes da loja do admin
  admin_package_finance_report     relatório por período, loja e moeda
```

O frontend usa estas funções em `StoreFinance`, `StorePackagePurchases`, `BuyPackage` e
`AdminFinanceReports`. A loja só pode vender pacotes depois de ter uma conta de recebimento
verificada. O teste `supabase/tests/143_modelo_loja_central.sql` valida o split, o limiar, a
declaração, a recompensa e o financiamento da loja do admin.
