# TikTok CashPay

> **Nome oficial: TikTok CashPay.** "PUBLYX" é o nome antigo do projeto. Não é um produto, módulo ou projeto separado. O nome pode existir apenas em registos históricos da base de dados; não deve ser usado em código, interface, documentação, novos ficheiros, issues ou comunicação.

Marketplace de publicidade com lojas independentes, inventário central e distribuição auditada. A venda é fechada e paga **diretamente à loja**; o lojista paga **diretamente aos utilizadores do seu país** pelas visualizações concluídas, por mobile. A plataforma cobra a **taxa de manutenção/declaração de 15% por ciclo de 10 dias** e a assinatura de loja prevista no plano, e coordena a distribuição dos anúncios aprovados.

O **site no browser** apresenta a plataforma, o catálogo público e permite entrar, criar conta e gerir a loja. A aplicação Android/PWA é opcional e usa a mesma conta, as mesmas rotas e as mesmas operações.

> **Nota de alinhamento documental (2026-12-22).** Os DOC-02, DOC-03, DOC-07 e DOC-08 foram alinhados com o modelo deste README: relatório de pagamentos de 5 dias, declaração de 15% em ciclo de 10 dias e Certificado de Manutenção.
>
> **Estado de implementação.** O ciclo de pagamentos está na migração `091_pagamentos_mobile_e_ciclos.sql`. O armazém, a revenda de participações, o retorno-alvo 2x e os três cofres por loja estão na migração `105_modelo_armazem_cofres.sql`, com UI em `/app/participacao` e `/app/loja/pacotes`. Os documentos oficiais foram alinhados em 2026-12-22.

## Estado atual

- Site público, marketplace, páginas de loja, detalhe de anúncio, planos, participação e transparência.
- Área do utilizador com feed, atividade, perfil, carteira, compras, afiliados, KYC e segurança.
- Área da loja com anúncios de empresas, vendas, recebimentos, relatórios, pacotes, finanças e pagamentos a utilizadores.
- Ciclo do utilizador com no máximo 2 pacotes ativos, bloqueio de 30 dias para repetir o mesmo pacote e relatório de pagamentos da loja a cada 5 dias.
- Painel administrativo com lojas, banco de anúncios, assinaturas, bancos, moderação, distribuição, qualidade, participação, feed pago, comunidade/cupões, KYC, recebimentos, carteira, obrigações, relatórios e auditoria.
- **Módulo de risco e fraude** em `/admin/risco`, com pontuação, liquidez, runway, série diária e contas sob vigilância guardadas apenas por hash SHA-256.
- Backend Supabase com RLS, funções `security definer`, auditoria e migrações versionadas.
- Modo demo local (`VITE_DEMO_MODE=true`) para desenvolvimento sem Supabase.

## Áreas e rotas

| Área | Rotas principais | Quem usa |
| --- | --- | --- |
| Site público | `/`, `/mercado`, `/lojas`, `/loja/:slug`, `/anuncio/:id`, `/publicidade/:slug`, `/tabelas`, `/transparencia`, `/como-funciona`, `/planos`, `/participacao`, `/aplicativo`, `/politica-pagamentos` | Qualquer visitante |
| Autenticação | `/entrar`, `/registar`, `/recuperar-password`, `/redefinir-password`, `/termos`, `/privacidade` | Visitantes e contas |
| Área do utilizador | `/app`, `/app/visao-geral`, `/app/atividade`, `/app/compras`, `/app/participacao`, `/app/carteira`, `/app/pontos`, `/app/afiliados`, `/app/perfil`, `/app/seguranca`, `/app/verificacao`, `/app/publicidade-externa` | Conta autenticada |
| Área da loja | `/app/criar-loja`, `/app/assinatura`, `/app/loja`, `/app/loja/anuncios`, `/app/loja/vendas`, `/app/loja/recebimentos`, `/app/loja/pagar-utilizadores`, `/app/loja/relatorios`, `/app/loja/pacotes`, `/app/loja/compras`, `/app/loja/financas` | Proprietário ou membro da loja |
| Administração | `/admin`, `/admin/lojas`, `/admin/banco-anuncios`, `/admin/pagamentos`, `/admin/bancos`, `/admin/planos`, `/admin/feed-pago`, `/admin/comunidade-cupoes`, `/admin/participacao`, `/admin/moderacao`, `/admin/distribuicao`, `/admin/qualidade`, `/admin/auditoria`, `/admin/recebimentos`, `/admin/carteira`, `/admin/obrigacoes`, `/admin/relatorios-financeiros`, `/admin/relatorios`, `/admin/kyc`, `/admin/risco`, `/admin/seguranca`, `/admin/site`, `/admin/videos`, `/admin/empresa`, `/admin/publicidade-externa` | `admin`, `finance`, `moderator` ou `support`, conforme a rota |
| Gestão de acessos | `/admin/utilizadores` | Apenas `admin` |
| Audiência | `/ver` | Público que consome anúncios |

O catálogo público é só de leitura. As rotas operacionais funcionam no browser; o aplicativo é reconhecido por `Capacitor.isNativePlatform()` (APK) ou por `display-mode: standalone` / `navigator.standalone` (PWA instalada) e apenas ajusta a navegação.

## Regras de negócio

1. **Assinatura semestral.** O lojista cria a loja, recebe uma conta de destino por rotação diária, transfere o equivalente do plano na moeda da conta e envia o comprovativo. A loja só fica `active` depois de um administrador confirmar a evidência. A confirmação abre um período de seis meses. Cupões de isenção substituem o pagamento e ficam registados como resgate.
2. **Comunidade.** Quando a plataforma exige comunidade, o pedido inclui link de WhatsApp/Telegram e número de membros; a loja só ativa depois da verificação.
3. **Anúncios e vídeo.** O admin cria os anúncios iniciais na loja da plataforma. As lojas adicionam anúncios de empresas pelo portal de publicidade externa; a plataforma revê o criativo e a loja confirma o recebimento. Anúncios antigos criados diretamente por lojas ficam apenas para consulta e arquivo. **Plataformas de vídeo suportadas: TikTok e YouTube**; também são aceites ficheiros MP4/WebM/OGV diretos. O Vimeo não é aceite.
4. **Distribuição e feed pago.** O motor só serve inventário pago: pacotes com compra confirmada, campanhas externas com pagamento/comprovativo confirmado e anúncios da casa (`is_house`). Anúncios legados de loja sem pacote não entram no feed. Há controlo de frequência por espectador, limite diário por loja e prioridade por qualidade/menos exposição. A recompensa por conclusão é 0,095 USD; o encargo à loja é 0,02 USD. A quota de inventário próprio é configurável e nunca é exposta nas vistas públicas.
5. **Qualidade.** Impressões, conclusões, abandonos e reclamações alimentam o score usado na distribuição e na moderação.
6. **Vendas.** Registadas pela loja com estado próprio (`created`, `awaiting_payment`, `payment_reported`, `confirmed`, `cancelled`, `disputed`). O pagamento é feito diretamente à loja; a plataforma mantém o registo para auditoria.
7. **Finanças.** Dois cofres globais (`platform_profit` e `payment_reserve`) e três cofres internos por loja (`declaration`, `clients`, `profit`), razão de lançamentos imutável e obrigações por loja. Os saldos são derivados dos lançamentos, nunca editados manualmente. A loja consulta vendas, assinaturas, obrigações e cofres em `/app/loja/financas` e `/app/loja/pacotes`.
8. **Conta imediata e KYC.** A conta pode ser usada logo após o registo. O KYC é obrigatório antes do primeiro levantamento e pode ser exigido antes da compra de participação.
9. **País e moeda.** O país do registo define a moeda sugerida e a bandeira; o utilizador pode ajustar a moeda. O front-end converte planos, taxas e recompensas para essa moeda. Angola/AOA continua disponível, mas o default é Reino Unido/GBP.
10. **Participação, declaração e ciclos.** Produto separado da assinatura de loja. O participante compra um plano e acumula retorno variável. O limite de **420%** continua a ser um gatilho de acompanhamento e de obrigação, não um teto; o retorno não é bloqueado ao chegar aos 420%. A declaração é uma **taxa de referência de 15%** sobre o total de rendimentos aprovados no **ciclo de 10 dias**, configurável pelo admin. Depois da confirmação é emitido o **Certificado de Manutenção**, obrigatório para comprar e manter anúncios ativos, e é aplicado um bónus de **+18% de capacidade de anúncios** durante **10 dias**. O relatório de pagamentos aos utilizadores corre a cada **5 dias**: o lojista paga por mobile e entrega o relatório; o admin aprova. O utilizador pode ter no máximo **2 pacotes ativos** e só pode repetir o mesmo pacote **30 dias após a conclusão**; abandonos contam para o bloqueio.
11. **Publicidade externa — o dinheiro é da loja.** O valor pago pela empresa/anunciante pertence à loja que geriu o pedido. A plataforma não retém esse valor; o gestor da loja confirma o recebimento no portal e a plataforma apenas aprova o criativo e a campanha. A receita da plataforma vem da assinatura/plano e dos pacotes, não de uma comissão sobre o valor da empresa.
12. **Banco de anúncios.** O admin cria os primeiros anúncios na loja da plataforma (`is_house`). As lojas adicionam anúncios de empresas pelo portal de publicidade externa; esses anúncios entram no mesmo banco (`ads`) e no site. O admin cria o catálogo de pacotes; a loja apenas define a oferta de revenda e não cria pacotes.

## Ciclo do utilizador, pagamento pelo lojista e ciclos de controlo

Este é o modelo operacional aprovado em 2026-12-19. Complementa as regras de negócio acima e deve ser lido antes de alterar o feed, os pacotes ou os pagamentos.

### Quem paga a quem

- A **empresa/anunciante** paga ao **lojista** pelo anúncio externo. Esse dinheiro pertence ao lojista.
- O **lojista** paga diretamente aos **utilizadores do seu próprio país** pelas visualizações concluídas, por **mobile**.
- A **plataforma** cobra ao lojista a **taxa de manutenção/declaração** e os pacotes de loja.
- A plataforma **não paga aos utilizadores nesta fase** e não retém o dinheiro dos anúncios externos.

### Armazém, revenda e cofres da loja

O **armazém central** é o catálogo de planos e anúncios gerido pelo admin. O cliente normal pode comprar diretamente à plataforma ou comprar uma **oferta de revenda** publicada por uma loja ativa.

- O lojista define o preço de revenda e a comissão em `/app/loja/pacotes`; a loja tem de ter o **canal TikTok** configurado.
- O cliente paga à loja por **mobile** e envia o comprovativo; a loja confirma o pagamento antes de a participação ficar ativa.
- O retorno-alvo é **2x** o valor pago, configurável em `participation_return_multiplier` e por plano. O retorno continua a ser variável e depende de receita real.
- Cada compra confirmada é repartida em três cofres internos: **declaração** (15%), **clientes** (60%) e **lucro** (25%). As percentagens somam sempre 100 e são configuráveis pelo admin.
- O cofre de clientes financia os pagamentos ao cliente. Se não tiver saldo, o pagamento é bloqueado e o lojista tem de o reforçar com novas vendas ou receita de anúncios.
- A loja paga ao cliente com `store_credit_participation_return`; o lançamento fica no razão e não cria dinheiro nem saldo negativo.
- O dinheiro dos anúncios de empresas continua a pertencer à loja.

### Pacotes do utilizador

- O utilizador pode ter no máximo **2 pacotes ativos** ao mesmo tempo.
- O mesmo pacote só pode ser pedido novamente **30 dias depois da conclusão**.
- O bloqueio começa na **conclusão**, não no pedido.
- **Abandono conta para o bloqueio**, tal como uma conclusão.
- Enquanto o pacote está bloqueado, o utilizador deve ver outros pacotes; quando termina o último, o primeiro já pode ter reiniciado.
- Se todos os pacotes estiverem bloqueados, o utilizador vê o Marketplace ou aguarda a data de disponibilidade.
- O sistema deve mostrar sempre: “Disponível em X dias” e o motivo do bloqueio.

Estados recomendados do pacote do utilizador:

```text
requested → active → completed → cooldown → available
                    └→ abandoned → cooldown
```

### Pagamento aos utilizadores

- O lojista paga **apenas utilizadores do mesmo país**; o país do KYC, o país da loja e o país da conta de pagamento têm de coincidir.
- O pagamento é por **mobile**: operador, número, titular, referência e comprovativo.
- O ciclo de relatório é de **5 dias**.
- No 5.º dia, o lojista paga aos utilizadores e entrega o relatório de pagamentos.
- O **admin aprova** o relatório. A tolerância predefinida é **0 Kz**; exceções exigem justificação e aprovação do admin.
- O relatório deve conter: loja, país, período, utilizador, pacote, visualizações concluídas, valor devido, valor pago, data, método, referência/comprovativo e estado.
- O histórico é imutável e serve para provar o cumprimento.

Estados de conformidade da loja:

```text
compliant → warning → overdue → suspended → reinstated
```

A loja é suspensa quando não entrega o relatório, paga menos do que deve, apresenta comprovativos falsos/duplicados, paga fora do país correto ou mantém reclamações graves sem resolução. A suspensão bloqueia novos pacotes e anúncios, mas preserva o histórico e permite regularização.

### Ciclos de controlo

| Ciclo | Duração | O que acontece |
| --- | --- | --- |
| Bloqueio do utilizador | 30 dias | O mesmo pacote não pode ser repetido antes da conclusão + 30 dias |
| Relatório de pagamentos | 5 dias | Lojista paga por mobile e entrega o relatório; admin aprova |
| Taxa de manutenção/declaração | 10 dias | Lojista paga 15% e recebe o Certificado de Manutenção |
| Bónus de capacidade | 10 dias | +18% de capacidade de anúncios enquanto o certificado está ativo |

### Contas de receção por país (até 20)

- O admin mantém até **20 contas ativas**, uma por país/moeda ou por capacidade operacional.
- Cada conta tem país, moeda, titular, identificador, prioridade, capacidade diária e estado.
- O identificador completo fica cifrado e é mostrado mascarado; o lojista vê os dados apenas no passo de pagamento.
- A conta é escolhida por país + moeda + capacidade + prioridade; se falhar, passa para a seguinte.
- Alterações criam uma nova versão; o histórico nunca é apagado.
- Estas contas servem para o lojista pagar à plataforma (declaração e pacotes). O pagamento aos utilizadores é feito pelo lojista, por mobile, na conta local do utilizador.

### Glossário operacional

- **Pacote de Loja** — capacidade que o lojista compra à plataforma.
- **Pacote de Visualização** — conteúdo que o utilizador pede para assistir.
- **Campanha Externa** — anúncio pago por uma empresa diretamente ao lojista.
- **Taxa de Manutenção** — taxa de referência de 15%, configurável pelo admin.
- **Certificado de Manutenção** — prova de que a taxa do ciclo está paga; obrigatório para comprar e manter anúncios.
- **Relatório de Pagamentos** — relatório de 5 dias com os pagamentos feitos aos utilizadores.
- **Bloqueio de 30 dias** — período em que o mesmo pacote não pode voltar a ser pedido.

## Banco de anúncios e área da loja (Blocos A e B)

- `/admin/banco-anuncios` é o inventário central. Mostra anúncios da plataforma, de empresas e legados de lojas, com pesquisa, origem, estado, pré-visualização e indicadores.
- O botão **Novo anúncio da plataforma** cria o anúncio na loja `is_house` do admin, submete-o, aprova-o e ativa-o. A ação fica auditada.
- O admin pode publicar, pausar, reativar e arquivar os seus anúncios da plataforma. Anúncios externos continuam a ser geridos em `/admin/publicidade-externa` e na moderação.
- `/app/loja/anuncios` passou a ser **Anúncios de empresas**: lista os anúncios da loja e envia para o portal externo. A loja já não cria anúncios próprios nem pacotes. Anúncios legados ficam apenas para consulta e arquivo; a loja da plataforma (`is_house`) encaminha para `/admin/banco-anuncios`.
- Em `/admin/lojas`, lojas `is_house` criadas pelo admin têm atalhos **Gerir loja** (abre a loja com `?store=`) e **Pacotes** (abre `/admin/planos?tab=packages`).
- A migração `089_banco_anuncios.sql` impede que lojas comuns criem ou editem conteúdo de anúncios legados (o estado continua a poder ser arquivado); anúncios de empresas entram com `is_external = true` e anúncios da plataforma são criados pelo admin. Inserções do papel de serviço continuam permitidas para migrações.
- A loja selecionada fica guardada na sessão do browser, para que a navegação entre páginas da loja mantenha o contexto.

## Conformidade e suspensão das lojas

Cada loja tem um estado operacional independente do estado da assinatura:

- `compliant`: sem pagamentos vencidos;
- `warning`: relatório rejeitado ou aprovado com valor em falta;
- `overdue`: existem pagamentos a utilizadores vencidos;
- `suspended`: bloqueio de novas compras de pacotes e novos pedidos de publicidade externa;
- `reinstated`: loja regularizada, com histórico preservado.

A administração pode atualizar atrasos, suspender e regularizar em `/admin/obrigacoes`. A aprovação de um relatório pago regulariza a loja; um relatório com falta passa para `warning`. A migração `101_conformidade_suspensao_lojas.sql` cria `store_compliance`, as RPCs de consulta/gestão e os triggers de bloqueio.

## Relatórios de pagamentos da loja (ciclo de 5 dias)

A loja agrega os pagamentos a utilizadores do período, confirma os comprovativos e submete um relatório para aprovação financeira. O relatório é imutável e cada obrigação `user_payout` só pode entrar num relatório.

- A loja escolhe um período de até 5 dias e vê o total devido, o total pago e o valor em falta.
- Cada item guarda utilizador, valor devido, valor pago, data, referência e comprovativo.
- A administração aprova ou rejeita com motivo; a decisão fica auditada.
- A migração `100_relatorios_pagamentos_loja.sql` cria `store_payment_reports`, `store_payment_report_items` e as RPCs de pré-visualização, submissão, listagem e revisão.
- O histórico está disponível em `/app/loja/relatorios` e a revisão em `/admin/obrigacoes`.

## Fecho e reconciliação dos ciclos

Um relatório aprovado com pagamento completo pode ser fechado pela administração. O fecho valida que os totais do relatório batem com os itens, que todas as obrigações estão pagas e que não existe valor em falta. Guarda um retrato do ciclo e do saldo da reserva em USD.

- A migração `102_fecho_reconciliacao_ciclos.sql` cria `store_payment_cycle_closures` e as RPCs de fecho e resumo.
- As migrações `103_endurecimento_funcoes_trigger.sql` e `104_endurecimento_pagamento_loja.sql` retiram a execução anónima das funções de trigger e do pagamento a utilizadores.
- O painel `/admin/obrigacoes` mostra ciclos abertos, pagamentos pendentes/vencidos, reserva e o botão “Fechar ciclo”.
- A loja vê “Fechado” ou “Fecho pendente” no histórico de relatórios.
- Um ciclo fechado não pode ser fechado novamente; divergências de totais ou obrigações por pagar bloqueiam o fecho.

## Sistema de participação no banco de pacotes

Produto separado da assinatura de loja e dos pacotes de anúncios. Reutiliza a carteira, o razão financeiro imutável, o KYC e a auditoria já existentes. A implementação está em `supabase/migrations/071_participacao_declaracoes.sql` e `073_participacao_config_e_beneficios.sql`; a UI do participante está em `/app/participacao` e a administração em `/admin/participacao`.

### Modelo

- O **admin** cria e configura os pacotes e os planos de participação.
- O **admin** cria os primeiros anúncios na loja da plataforma (`is_house`).
- As **lojas** podem adicionar anúncios de empresas pelo portal de publicidade externa; esses anúncios entram no mesmo banco (`ads`) e no site.
- As **lojas** vendem ofertas de revenda dos pacotes; não criam pacotes.
- O **participante** compra um plano, acumula retorno variável e acompanha o estado da participação e da declaração.
- O dinheiro pago por empresas/anunciantes pertence à **loja** que geriu o pedido; a plataforma não retém esse valor.

### Limite de 420% — gatilho de obrigação

O limite de **420%** é calculado sobre o valor do plano:

- Plano de 100 Kz → limite de referência de 420 Kz.
- Quando `return_accrued >= 420% do valor do plano`, a declaração passa a **obrigatória**.
- O **Certificado de Manutenção** é exigido em cada ciclo de 10 dias, independentemente do 420%, para comprar e manter anúncios ativos.
- O retorno **não é bloqueado** nem convertido automaticamente em `completed` ao chegar aos 420%; pode continuar a acumular.
- O sistema identifica a conta automaticamente e apresenta o estado **“Declaração obrigatória”**.
- O estado **“Próximo da obrigação”** usa `declaration_near_limit_pct` (80% do limite por defeito, ou seja, 336% do valor do plano).
- O limite de 420% **não** é a taxa de declaração nem substitui o ciclo de 10 dias. São controlos diferentes.

### Taxa de declaração — 15%

A taxa é calculada no servidor sobre o **total das transações aprovadas do ciclo de 10 dias**:

```text
Taxa de declaração = total aprovado no ciclo × 15%
```

Exemplo: 450 Kz de transações no ciclo → 67,50 Kz de taxa.

- A taxa de referência é **15%**; o admin pode alterá-la. A base é o total aprovado no ciclo de 10 dias.
- O utilizador vê a composição do total do ciclo, a taxa estimada e o estado do pagamento.
- O relatório de pagamentos aos utilizadores é um ciclo separado, de 5 dias.
- A declaração fica em `payment_pending` até confirmação financeira.
- Só depois da confirmação é emitido o selo e aplicado o benefício.
- O sistema impede declarações duplicadas para a mesma compra e o mesmo período.

### Benefício de 18% em anúncios

Depois da declaração confirmada:

- O utilizador recebe um bónus de **18%** na capacidade de anúncios do plano correspondente.
- O bónus é calculado sobre `ad_limit` e `daily_start_cap` do plano.
- É aplicado automaticamente à primeira loja ativa do utilizador; se ainda não houver loja, fica `pending` e é aplicado quando a loja for ativada.
- Fica registado em `declaration_benefits` e visível no painel do utilizador.
- Tem validade de **10 dias**, alinhada com o ciclo de declaração; depois é revertido por `admin_expire_declaration_benefits()`.
- O certificado é obrigatório para **comprar e manter** anúncios ativos.
- **Não é dinheiro disponível para levantamento.** É apenas capacidade adicional de anúncios, limitada a 100 anúncios ativos e 100 000 inícios/dia.

### Estados

- Participação: `pending_payment`, `active`, `completed`, `cancelled`, `suspended`.
- Declaração: `not_eligible`, `near_limit`, `required`, `payment_pending`, `completed`, `rejected`, `cancelled`.
- Selo/Certificado: `active`, `expired`, `revoked`; validade alinhada com o ciclo de 10 dias.
- Benefício: `pending`, `applied`, `expired`.

### Administração

Em `/admin/participacao`, o admin/finance pode:

- Configurar limite de prestação de contas (420%), taxa (15%), bónus (18%), limiar de proximidade (80%) e período de apuramento (10 dias).
- Emitir, renovar e revogar o Certificado de Manutenção; o certificado é necessário para comprar e manter anúncios.
- Ativar/desativar a participação e a declaração, respeitando obrigações já constituídas.
- Criar e editar planos de participação.
- Consultar contas próximas do limite, contas com declaração obrigatória, pagamentos pendentes, declarações concluídas, selos e benefícios.
- Confirmar ou rejeitar pagamentos de declaração.
- Expirar benefícios vencidos.
- Consultar o histórico de alterações; todas as ações ficam em `audit_logs`.

### Transparência no site

`/planos`, `/participacao`, `/transparencia` e `/termos` explicam:

- O que é o banco de pacotes e como funciona a participação.
- Como o retorno é calculado e que é variável, sem garantia.
- O que representam os 420%.
- Quando surge a obrigação de declaração.
- Como são calculados os 15% por ciclo de 10 dias.
- Como funciona o bónus de 18% durante 10 dias e que não é dinheiro levantável.
- Como funciona o relatório de pagamentos de 5 dias e a suspensão por incumprimento.

No painel do utilizador são apresentados o valor do plano, retorno acumulado, percentagem atingida, valor que falta para os 420%, total do ciclo, taxa estimada, estado da declaração, certificado e benefício.

### Integridade e segurança

- Cálculos no servidor; o browser não decide o limite, a taxa ou o bónus.
- Lançamentos financeiros imutáveis e saldos derivados.
- Identificador único por declaração e prevenção de cobranças duplicadas.
- Separação entre valores pendentes, pagos e receita da plataforma.
- O selo e o benefício só são atribuídos após confirmação financeira.
- Alterações retroativas ao total do ciclo exigem registo e justificação.
- Todas as alterações administrativas ficam auditadas com autor e data.

### Testes obrigatórios

1. Aquisição de planos.
2. Cálculo do retorno acumulado.
3. Identificação do limite de 420%.
4. Apuramento do ciclo de 10 dias.
5. Cálculo dos 15%.
6. Pagamento da declaração e emissão do Certificado de Manutenção.
7. Bloqueio de compra e de manutenção de anúncios sem certificado.
8. Aplicação dos 18% adicionais durante 10 dias.
9. Prevenção de cobranças duplicadas.
10. Histórico financeiro.
11. Configurações administrativas.
12. Exibição das informações no painel do utilizador.
13. Máximo de 2 pacotes ativos por utilizador.
14. Bloqueio de 30 dias do mesmo pacote, contado da conclusão.
15. Abandono a contar para o bloqueio.
16. Pagamento apenas a utilizadores do mesmo país, por mobile.
17. Relatório de pagamentos de 5 dias e aprovação pelo admin.
18. Suspensão por relatório em falta, pagamento inferior ou comprovativo inválido.

Não considerar os testes concluídos sem os executar.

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

As migrações estão em `supabase/migrations/` e devem ser aplicadas por ordem. A mais recente é `133_restringe_perfis_staff.sql`.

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
- `085_preco_assistido_backend.sql` acrescenta `p_price_assistant` ao RPC `admin_save_package`; com o assistente ativo, o backend avisa e a política de margem decide se o pacote pode ficar ativo. O assistente desativado apenas esconde o cálculo e o aviso: a proteção de margem continua a ser aplicada enquanto a política estiver ativa.
- `086_indices_distribuicao_escala.sql` acrescenta índices para o fluxo de distribuição, um contador diário por loja e otimiza `next_ad` para não varrer as distribuições do dia em cada pedido. O relatório está em `docs/RELATORIO_DESEMPENHO_2026-12-18.md`.
- `131_identidade_audiencia_servidor.sql` calcula a identidade de audiência no servidor: utilizadores autenticados usam o `uid`; anónimos usam IP + user-agent. O `viewer_ref` do browser continua guardado para reconciliação, mas já não controla os limites de frequência.
- `132_configuracao_margem_pacotes.sql` torna a proteção de margem uma política administrativa explícita (`finance_settings.package_margin_enforced`, ativa por omissão).
- `133_restringe_perfis_staff.sql` remove a leitura direta de todos os perfis por staff; as RPCs administrativas continuam a aceder apenas ao necessário.
- `135_recompensa_uid_autenticado.sql` liga cada distribuição ao `auth.uid()` e liquida a recompensa pelo perfil desse UID. O `viewer_ref` deixa de escolher o beneficiário; distribuições anónimas não geram recompensa.
- Em `/admin/planos`, o interruptor **Assistente de preços** calcula o mínimo seguro dos pacotes a partir da recompensa e da cobrança por visualização. O interruptor **Política de margem dos pacotes** decide se o servidor bloqueia pacotes ativos abaixo do custo; a alteração fica na auditoria.
- O teste `134_ciclo_financeiro_completo.sql` percorre compra, confirmação, distribuição, recompensa, carteira e levantamento numa transação com rollback.
- O teste `135_auditoria_recompensa_uid.sql` confirma que uma conta autenticada que use a referência de outra recebe a recompensa no próprio UID e que uma distribuição anónima não gera recompensa.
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

- 60 testes unitários.
- 110 testes de componente.
- Smoke SQL aplica as migrações por ordem e testa permissões, assinatura, moderação, distribuição, isolamento entre lojas, o módulo de risco, o banco de anúncios e os privilégios das funções internas.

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

Gera em `entrega/` (com `RELEASE_DATE`, por omissão `2026-12-19`):

- `TikTok_CashPay_1_Fonte.zip` — código-fonte completo, migrações, testes e configuração.
- `TikTok_CashPay_Fonte_Site_2026-12-19.zip` — fonte sem Android, para entrega web.
- `TikTok_CashPay_Fonte_APK_2026-12-19.zip` — fonte completa, incluindo Android/Capacitor.
- `TikTok_CashPay_2_HTMLTOAPP.zip` — build de ficheiro único, com `HashRouter` e modo aplicativo, pronto para HTML to App.
- `TikTok_CashPay_3_Vercel.zip` — build estático com base `/`, pronto para Vercel.
- `TikTok_CashPay_3_GitHub_Pages.zip` — build estático com base `/tiktok-cashpay/`, pronto para GitHub Pages/PWA.
- `TikTok_CashPay_Documentos_Oficiais_2026-12-19.zip` — documentos oficiais em PDF e TXT.
- `TikTok_CashPay_Completo.zip` — pacotes, documentos, auditoria e hashes.
- `SHA256SUMS.txt` — hashes dos pacotes individuais.
- `SHA256SUMS_ENTREGA_2026-12-19.txt` — hashes de todos os pacotes, incluindo o completo.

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
- O modelo de ciclos de 5/10/30 dias está aplicado na migração `091` e na UI. A validação dos comprovativos mobile é manual, feita pelo lojista; imagens de comprovativos e fotografias de perfil são comprimidas antes do upload e os comprovativos são eliminados após 3 dias (migrações `092`/`093`), mantendo-se o histórico. O admin continua a aprovar o relatório de 5 dias.
- A API da Airtm ainda não está integrada. As 20 contas e os pagamentos por mobile funcionam com comprovativo e confirmação manual; a automação só avança depois do contrato e do sandbox.
- A tolerância de 0 Kz é a regra predefinida; exceções exigem justificação e aprovação do admin.
