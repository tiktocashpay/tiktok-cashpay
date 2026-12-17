# TikTok CashPay — Auditoria de atualização do front-end

Data: 2026-12-15  
Âmbito: site, PWA, APK Android e textos de entrega.

## Objetivo

Atualizar a referência do projeto para Inglaterra/Reino Unido sem eliminar Angola.
Angola continua disponível como qualquer outro país (Brasil, EUA, etc.); apenas
deixa de ser o país e a moeda predefinidos.

## Alterações aplicadas

- País predefinido: **Reino Unido**.
- Moeda predefinida: **GBP**.
- Angola (`AO`) continua nos seletores de país, com a moeda **AOA**.
- `AOA` continua na lista de moedas selecionáveis.
- `Multicaixa Express` continua disponível como método de conta bancária no admin.
- Registo, perfil, criação de loja, lojas, bancos, planos, pacotes, vendas, pagamentos
  e publicidade externa usam Reino Unido/GBP por defeito.
- Placeholders de IBAN passaram para `GB…`; telefone passou para `+44` como exemplo.
- Bancos de demonstração passaram para Barclays, HSBC UK, Lloyds, NatWest, Santander UK,
  Nationwide, TSB e Halifax.
- Textos de landing, meta tags, manifest e documentação usam Inglaterra/Reino Unido
  como origem, sem tratar Angola como país de referência.
- App ID Android passou de `ao.tiktokcashpay.app` para `uk.tiktokcashpay.app`; pacote Java, Gradle,
  strings e configuração Capacitor sincronizados.
- Service worker atualizado para `tiktok-cashpay-v1` para invalidar caches antigas.

## Verificação

- `npm run typecheck`: OK.
- `npm run test:unit`: 27/27.
- `npm run test:component`: 57/57.
- `npm run build`: OK.
- `npx cap sync android`: OK.
- `COUNTRY_OPTIONS` contém `AO`; `currencyForCountry('Angola')` devolve `AOA`.
- `CURRENCIES` contém `AOA`; `Multicaixa Express` continua no formulário de admin.
- APK Android compilado com `uk.tiktokcashpay.app`, minSdk 26.
- Verificação visual: landing mostra “REINO UNIDO”; registo abre com Reino Unido/GBP,
  mantendo Angola selecionável na lista de países.

## Notas

- A alteração do app ID implica uma instalação nova do APK; não é uma atualização
  incremental da aplicação antiga.
- O APK de produção deve ser gerado com a chave de assinatura da TikTok CashPay antes de ser
  publicado no bucket `downloads`.
