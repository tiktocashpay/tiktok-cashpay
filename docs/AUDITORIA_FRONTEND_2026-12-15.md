# PUBLYX — Auditoria de atualização do front-end

Data: 2026-12-15  
Âmbito: site, PWA, APK Android e textos de entrega.

## Objetivo

Retirar a identidade Angola do front-end e assumir o projeto com origem em Inglaterra,
mantendo o idioma português e a operação multi-país.

## Alterações aplicadas

- País predefinido: **Reino Unido**.
- Moeda predefinida: **GBP**.
- Angola deixou de aparecer nos seletores de país; o código `AO` continua resolvível
  apenas para leitura de dados históricos.
- `AOA` deixou de aparecer na lista de moedas selecionáveis; a taxa antiga mantém-se
  apenas para compatibilidade de dados de demonstração.
- Registo, perfil, criação de loja, lojas, bancos, planos, pacotes, vendas, pagamentos
  e publicidade externa usam os novos valores por defeito.
- Placeholders de IBAN passaram para `GB…`; telefone passou para `+44`.
- Bancos de demonstração passaram para Barclays, HSBC UK, Lloyds, NatWest, Santander UK,
  Nationwide, TSB e Halifax.
- Textos de landing, meta tags, manifest e documentação deixaram de mencionar Angola.
- App ID Android passou de `ao.publyx.app` para `uk.publyx.app`; pacote Java, Gradle,
  strings e configuração Capacitor sincronizados.
- Service worker atualizado para `publyx-v3` para invalidar caches antigas.

## Verificação

- `npm run typecheck`: OK.
- `npm run test:unit`: 27/27.
- `npm run test:component`: 57/57.
- `npm run build`: OK.
- `npx cap sync android`: OK; assets Android sem referências a Angola.
- Pesquisa em `src/pages`, `index.html`, manifest, configuração Android e documentação:
  sem ocorrências visíveis de Angola, Luanda, Multicaixa, BAI/BFA ou +244.
- Compatibilidade legada: `AO`/`AOA` permanecem apenas em tipos e dados antigos, fora
  dos seletores e dos textos públicos.

## Notas

- A alteração do app ID implica uma instalação nova do APK; não é uma atualização
  incremental da aplicação antiga.
- O APK de produção deve ser gerado com a chave de assinatura da PUBLYX antes de ser
  publicado no bucket `downloads`.
