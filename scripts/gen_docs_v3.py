"""Gera os seis documentos de produto em PDF (versão 3.0)."""
from pathlib import Path

from fpdf import FPDF, FontFace

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_S = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
FONT_SB = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
CORAL = (254, 44, 85)
INK = (8, 8, 12)
MUTED = (90, 90, 100)

DOCS = [
    {
        "num": "01",
        "file": "01_TikTok_CashPay_Apresentacao_Institucional.pdf",
        "kicker": "DOCUMENTO 01 · APRESENTAÇÃO INSTITUCIONAL",
        "title": "Publicidade que faz o\nparticipante crescer.",
        "lead": "Marketplace de publicidade com lojas independentes, distribuição central e pagamento por audiência validada.",
        "stats": [("Produto", "Web + PWA + Android"), ("Mercado", "52 moedas"), ("Estado", "Pré-lançamento controlado")],
        "sections": [
            ("h2", "O produto em uma página"),
            ("p", "Lojas compram planos e pacotes para divulgar. Participantes assistem a anúncios aprovados e recebem por conclusões válidas. A plataforma distribui, modera, mede e liquida, com regras públicas e auditoria."),
            ("bullets", [
                "Participante: conta gratuita, feed, carteira na moeda local e levantamento após KYC.",
                "Loja: adesão com plano, limites de anúncios, pacotes, relatórios e recebimento direto.",
                "Plataforma: moderação central, distribuição por qualidade e capacidade, reserva por moeda, antifraude e auditoria.",
            ]),
            ("h2", "Como funciona"),
            ("bullets", [
                "Adesão: a loja escolhe plano, envia comprovativo e conta de recebimento.",
                "Aprovação: a equipa confirma pagamento, documentos e dados da loja.",
                "Publicação: o anúncio é submetido, revisto e ativado com limites do plano.",
                "Distribuição: o feed serve anúncios elegíveis, com frequência e qualidade controladas.",
                "Liquidação: a conclusão validada entra na carteira; o KYC liberta o levantamento.",
            ]),
            ("h2", "Estado do produto · 17/12/2026"),
            ("table", (["Indicador", "Valor"], [
                ["Lojas ativas", "0 de 4 perfis existentes"],
                ["Anúncios ativos", "0 em distribuição"],
                ["Planos de loja ativos", "4"],
                ["Pacotes ativos", "1 de 7"],
                ["Plano de participação", "1 ativo; 0 compras"],
                ["Testes", "112 (38 unitários + 74 de componente)"],
                ["RLS", "54/54 tabelas; 75 políticas"],
                ["Deploy", "GitHub Pages · tiktocashpay.github.io/tiktok-cashpay"],
            ], (60, 120))),
            ("h2", "O que já está operacional"),
            ("bullets", [
                "Web, PWA e shell Android (Capacitor 9).",
                "Supabase Postgres 17, região eu-west-2.",
                "RLS em todas as tabelas públicas; 75 políticas.",
                "Build, typecheck, testes unitários, testes de componente e smoke SQL verdes.",
                "Registo imediato sem confirmação de email; palavra-passe mínima de 10 e MFA TOTP para equipa (AAL2).",
                "KYC manual com documentos em bucket privado.",
                "Reserva por moeda e transferência auditada de lucro.",
                "Participação, declaração, selo verificável e bónus de 18%.",
            ]),
            ("h2", "Bloqueios de lançamento"),
            ("table", (["Item", "Valor atual", "O que falta"], [
                ["Contas bancárias ativas", "0", "Adicionar IBAN e comprovativo em /admin/bancos."],
                ["Moedas com reserva > 0", "0", "Transferir lucro realizado para a reserva em /admin/seguranca."],
                ["Administradores com MFA verificado", "0 de 1", "Inscrever TOTP e confirmar AAL2."],
                ["Pacotes de anúncios ativos", "1 de 7", "Ativar os pacotes do lançamento."],
                ["APK Android", "VITE_APK_URL ausente", "Publicar o APK e definir a URL."],
                ["Headers de segurança", "CSP, frame-deny, nosniff e referrer ausentes", "Configurar CDN/reverse proxy compatível."],
            ], (52, 38, 90))),
            ("p", "Conclusão: o software está pronto para um piloto controlado; a abertura pública exige resolver os seis pontos acima."),
        ],
    },
    {
        "num": "02",
        "file": "02_TikTok_CashPay_Modelo_de_Negocio.pdf",
        "kicker": "DOCUMENTO 02 · MODELO DE NEGÓCIO E MONETIZAÇÃO",
        "title": "Quem paga, quanto\nentra e para onde vai.",
        "lead": "Planos de loja, pacotes de visualizações, publicidade externa e afiliados. A regra financeira é pública.",
        "stats": [("Adesão", "25 USD / 6 meses"), ("Pacote ativo", "Starter · 500 AOA"), ("Recompensa", "0,095 USD / view")],
        "sections": [
            ("h2", "Receita da plataforma"),
            ("bullets", [
                "Planos de loja: 25 / 45 / 80 / 100 USD por semestre.",
                "Pacotes: visualizações pré-pagas; a plataforma retém a parte configurada no plano.",
                "Publicidade externa: gestão de campanhas de terceiros, com limite por plano.",
                "Afiliados: comissão por referência confirmada, creditada na carteira.",
            ]),
            ("h2", "Planos ativos"),
            ("table", (["Plano", "Preço", "Anúncios", "Arranques/dia", "Lojas", "Pub. externa", "Retenção"], [
                ["Plano mínimo", "25 USD", "3", "50", "1", "0", "50%"],
                ["Plano 2", "45 USD", "10", "100", "1", "5", "50%"],
                ["Plano 3", "80 USD", "25", "200", "2", "15", "50%"],
                ["Plano 4", "100 USD", "50", "400", "3", "30", "50%"],
            ], (30, 22, 22, 25, 18, 25, 22))),
            ("h2", "Pacotes e recompensas"),
            ("table", (["Pacote", "Preço", "Views", "Views/dia", "Dias", "Recompensa/view", "Estado"], [
                ["Starter", "500 AOA", "100", "20", "7", "0,095 USD", "Ativo"],
                ["Basic", "1.000 AOA", "0", "0", "7", "0,095 USD", "Inativo"],
                ["Standard", "3.000 AOA", "0", "0", "7", "0,095 USD", "Inativo"],
                ["Advanced", "5.000 AOA", "0", "0", "7", "0,095 USD", "Inativo"],
                ["Premium", "10.000 AOA", "0", "0", "7", "0,095 USD", "Inativo"],
                ["Gold", "15.000 AOA", "0", "0", "7", "0,095 USD", "Inativo"],
                ["VIP", "20.000 AOA", "0", "0", "7", "0,095 USD", "Inativo"],
            ], (26, 24, 20, 22, 16, 32, 20))),
            ("p", "Regra única: a recompensa por visualização/conclusão é 0,095 USD. O valor do pacote e a regra global usam a mesma referência. O encargo à loja é 0,02 USD por conclusão."),
            ("h2", "Regras publicadas em produção"),
            ("table", (["Participante", "Loja"], [
                ["Recompensa global: 0,095 USD por conclusão.", "Encargo global: 0,02 USD por conclusão."],
                ["Mínimo de 5 segundos de visualização.", "Distribuição: 3 anúncios/hora por utilizador."],
                ["Limite: 10 conclusões/hora e 30/dia.", "Máximo de 45% por loja; 55% de inventário da casa."],
                ["Levantamento mínimo: 100 USD; taxa 0%; SLA 48h.", "Qualidade mínima: 0,35."],
            ], (85, 95))),
            ("h2", "Participação e declaração"),
            ("bullets", [
                "Plano ativo: Participação Inicial, 100 USD.",
                "Limite de referência: 420% do valor do plano.",
                "Declaração semanal: taxa de 15% sobre os rendimentos aprovados.",
                "Selo verificável após confirmação.",
                "Bónus de 18% à capacidade de anúncios da loja ativa durante 30 dias.",
                "KYC pode ser exigido antes da compra.",
            ]),
            ("h2", "Fluxo financeiro"),
            ("bullets", [
                "Entrada: loja paga plano ou pacote; comprovativo fica em bucket privado.",
                "Confirmação: financeiro valida o comprovativo e regista a obrigação.",
                "Distribuição: conclusões válidas geram recompensa e encargo da loja.",
                "Reserva: lucro realizado é transferido para a reserva da moeda.",
                "Saída: KYC aprovado, limite mínimo e pagamento via AIRTM/banco.",
            ]),
            ("h2", "Riscos e controlos"),
            ("table", (["Risco", "Controlo implementado", "Estado"], [
                ["Saldo sem lastro", "Reserva por moeda; platform_launch_readiness bloqueia pagamentos com reserva 0.", "CONFIGURAR"],
                ["Fraude de visualizações", "Token, tempo mínimo, limites horários/diários, qualidade e frequência.", "ATIVO"],
                ["Pagamento sem prova", "Comprovativo privado, confirmação manual e auditoria.", "ATIVO"],
                ["Conta duplicada", "Registo, KYC, dispositivo e sinais de suspeita.", "ATIVO"],
                ["Câmbio", "52 moedas com taxa units_per_usd; valores de referência.", "MONITORIZAR"],
            ], (34, 100, 46))),
            ("p", "Limite de responsabilidade: a TikTok CashPay registra obrigações e saldos; a transferência internacional é executada pela AIRTM. A plataforma não é um banco e não deve ser apresentada como depósito ou investimento."),
        ],
    },
    {
        "num": "03",
        "file": "03_TikTok_CashPay_Especificacao_Funcional.pdf",
        "kicker": "DOCUMENTO 03 · ESPECIFICAÇÃO FUNCIONAL",
        "title": "O que o sistema faz,\npara quem e com que limites.",
        "lead": "Atores, fluxos, estados, regras de negócio e requisitos não funcionais do produto implementado.",
        "stats": [("Módulos", "20+ áreas"), ("Papéis", "7 tipos"), ("Regra central", "Servidor valida")],
        "sections": [
            ("h2", "Atores e permissões"),
            ("table", (["Ator", "Pode", "Restrição"], [
                ["Visitante", "Site público, mercado, lojas, tabelas, planos, termos.", "Sem dados privados."],
                ["Participante", "Feed, carteira, atividade, compras, afiliados, KYC, levantamento.", "KYC para levantar."],
                ["Loja (owner)", "Anúncios, pacotes, vendas, finanças, relatórios, pagar utilizadores.", "Limitada pelo plano e estado da loja."],
                ["Membro de loja", "Acesso conforme convite e papel interno.", "Tabela existe; interface ainda não incluída."],
                ["Afiliado", "Link, referências, comissões.", "Comissão só após confirmação."],
                ["Anunciante externo", "Pedido público, pagamento, acompanhamento por token.", "Sujeito a revisão e limite do gestor."],
                ["Equipa", "Admin, financeiro, moderador, suporte.", "Sem MFA, o servidor recusa (AAL2)."],
            ], (30, 90, 60))),
            ("h2", "Fluxos principais"),
            ("bullets", [
                "Registo: email, palavra-passe (mín. 10), país, moeda, termos e 18+; conta criada imediatamente, sem confirmação por email.",
                "Adesão de loja: plano, comprovativo, conta de recebimento, revisão e ativação.",
                "Anúncio: rascunho, submissão, revisão, aprovação/rejeição e ativação.",
                "Visualização validada: token, 5 segundos, 10/hora, 30/dia, recompensa e encargo.",
                "Levantamento: mínimo 100 USD, KYC, fila financeira, pagamento em até 48h.",
                "Participação e declaração: compra, retornos, limite de 420%, taxa de 15%, selo e bónus de 18%.",
            ]),
            ("h2", "Estados que o servidor controla"),
            ("table", (["Entidade", "Estados"], [
                ["Loja", "pending → active → suspended"],
                ["Anúncio", "draft → submitted → approved/rejected → active → paused/sold"],
                ["Pagamento", "proof_submitted → under_review → confirmed/rejected"],
                ["Levantamento", "requested → approved → paid/rejected"],
                ["KYC", "pending → approved/rejected"],
                ["Participação", "purchased → active → threshold_reached → declared → closed"],
            ], (40, 140))),
            ("h2", "Regras e requisitos"),
            ("table", (["Área", "Regra implementada"], [
                ["Autenticação", "Email válido; palavra-passe mínima de 10; sem confirmação por email; recuperação e redefinição; MFA TOTP para equipa."],
                ["Termos e idade", "Aceitação registada com versão, data e email; 18+ obrigatório."],
                ["KYC", "Documento e prova de residência em bucket privado; revisão manual; levantamento bloqueado sem aprovação."],
                ["Distribuição", "3 anúncios/hora; qualidade mínima 0,35; máximo 45% por loja; 55% de inventário da casa."],
                ["Recompensa", "0,095 USD por conclusão; 0,02 USD de encargo à loja; mínimo de 5s."],
                ["Levantamento", "Mínimo 100 USD; taxa 0%; SLA 48h; reserva por moeda; KYC obrigatório."],
                ["Auditoria", "Ações sensíveis registadas em audit_logs; sem edição de saldos sem transação."],
            ], (35, 145))),
            ("h2", "Critérios de aceitação para QA"),
            ("table", (["Cenário", "Resultado esperado"], [
                ["Registo sem confirmação de email", "Sessão criada imediatamente; nenhum email de confirmação é exigido."],
                ["Equipa sem MFA", "403 em RPCs de administração; frontend não é suficiente."],
                ["Comprar o próprio anúncio", "Rejeição; sem acordo e sem movimento de carteira."],
                ["Levantar sem KYC", "Bloqueio; pedido não entra na fila financeira."],
                ["Levantar sem reserva", "Pagamento bloqueado; pedido pode ficar pendente."],
                ["Anúncio rejeitado", "Não aparece no feed nem no mercado."],
                ["Comprovativo inválido", "Fica em revisão; não confirma pagamento."],
            ], (60, 120))),
            ("p", "Fora do âmbito atual: gateway de cartão automático, APK assinado publicado, marketplace de negociação, tickets de suporte e contratos de loja assinados. O produto usa confirmação manual de comprovativos e AIRTM para liquidação internacional."),
        ],
    },
    {
        "num": "04",
        "file": "04_TikTok_CashPay_Experiencia_e_Interfaces.pdf",
        "kicker": "DOCUMENTO 04 · EXPERIÊNCIA E INTERFACES",
        "title": "Uma conta. Browser,\nPWA e telemóvel.",
        "lead": "Mapa de navegação, áreas do participante, da loja e da administração. A mesma conta e as mesmas regras em qualquer ecrã.",
        "stats": [("Idiomas", "7"), ("Tema", "Claro com blocos escuros"), ("Acesso", "Browser + PWA")],
        "sections": [
            ("h2", "Mapa público"),
            ("table", (["Rota", "Função"], [
                ["/", "Proposta de valor, stats e chamadas."],
                ["/mercado", "Anúncios e lojas em destaque."],
                ["/lojas e /loja/:slug", "Diretório e página de loja."],
                ["/tabelas", "Preços, recompensas e prazos."],
                ["/transparencia", "Quem paga, câmbio, AIRTM e regras."],
                ["/planos", "Planos de loja e limites."],
                ["/participacao", "Planos de participação e declaração."],
                ["/como-funciona", "Jornada em cinco passos."],
                ["/aplicativo", "PWA, iOS e estado do APK."],
                ["/termos e /privacidade", "Documentos legais versionados."],
            ], (55, 125))),
            ("p", "O visitante vê preços e regras sem conta. O registo só é pedido quando há uma ação: assistir, anunciar, comprar ou levantar. A página de transparência declara explicitamente que não há promessa de retorno."),
            ("h2", "Rotas de aplicação"),
            ("table", (["Área", "Rotas principais", "Acesso"], [
                ["Participante", "/app, /app/carteira, /app/atividade, /app/compras, /app/afiliados, /app/participacao", "Conta confirmada"],
                ["Loja", "/app/loja, /app/loja/anuncios, /app/loja/pacotes, /app/loja/vendas, /app/loja/relatorios", "Loja ativa"],
                ["Administração", "/admin, /admin/moderacao, /admin/pagamentos, /admin/seguranca, /admin/participacao", "Equipa com MFA"],
                ["Marketplace", "/mercado, /anuncio/:id", "Conta confirmada"],
            ], (30, 105, 45))),
            ("h2", "Área do participante e da loja"),
            ("table", (["Participante", "Loja"], [
                ["/ver — feed de anúncios e validação.", "/app/criar-loja — adesão."],
                ["/app — visão geral.", "/app/assinatura — plano e limites."],
                ["/app/carteira — saldo e levantamentos.", "/app/loja — visão geral."],
                ["/app/atividade — histórico.", "/app/loja/anuncios — anúncios."],
                ["/app/compras — pacotes comprados.", "/app/loja/pacotes — pacotes."],
                ["/app/afiliados — link e comissões.", "/app/loja/compras — compras."],
                ["/app/perfil — dados e moeda.", "/app/loja/vendas — vendas."],
                ["/app/seguranca — MFA e sessões.", "/app/loja/financas — obrigações."],
                ["/app/verificacao — KYC.", "/app/loja/recebimentos — contas."],
                ["/app/participacao — planos e declarações.", "/app/loja/relatorios — métricas."],
            ], (85, 95))),
            ("p", "Catálogo público de tabelas: preços, recompensas e prazos. Em 17/12/2026 não havia ofertas ativas, por isso os indicadores aparecem a zero."),
            ("h2", "Administração e design"),
            ("table", (["Área", "Rotas"], [
                ["Visão e lojas", "/admin, /admin/lojas, /admin/pagamentos, /admin/recebimentos"],
                ["Confiança", "/admin/kyc, /admin/moderacao, /admin/qualidade, /admin/utilizadores"],
                ["Catálogo", "/admin/planos, /admin/distribuicao, /admin/publicidade-externa, /admin/videos, /admin/site"],
                ["Finanças", "/admin/carteira, /admin/obrigacoes, /admin/bancos, /admin/relatorios-financeiros"],
                ["Governança", "/admin/seguranca, /admin/auditoria, /admin/empresa, /admin/relatorios"],
                ["Participação", "/admin/participacao, /admin/comunidade-cupoes"],
            ], (40, 140))),
            ("bullets", [
                "Linguagem visual: fundo claro, tinta quase preta, coral para ação, serifada nos títulos.",
                "Responsivo: grelhas de 1/2/3/4 colunas; tabelas com scroll; botões com área mínima de toque.",
                "Acessibilidade: skip link, labels, aria-*, foco por teclado, textos alternativos e estados vazios explícitos.",
            ]),
        ],
    },
    {
        "num": "05",
        "file": "05_TikTok_CashPay_Painel_Administrativo.pdf",
        "kicker": "DOCUMENTO 05 · PAINEL ADMINISTRATIVO E OPERAÇÕES",
        "title": "Quem decide o quê —\ne com que provas.",
        "lead": "Papéis, checklist de lançamento, rotinas diárias e resposta a incidentes. O painel foi desenhado para operar com MFA, reserva e auditoria.",
        "stats": [("Áreas", "23 páginas"), ("Acesso", "MFA AAL2"), ("Reserva", "Por moeda")],
        "sections": [
            ("h2", "Papéis e poderes"),
            ("table", (["Papel", "Vê", "Decide", "MFA"], [
                ["Admin", "Tudo. Configuração, papéis, finanças, moderação, empresas.", "Configura, aprova e audita.", "OBRIGATÓRIO"],
                ["Financeiro", "Pagamentos, carteira, reserva, obrigações, relatórios.", "Confirma dinheiro e transferências; não modera.", "OBRIGATÓRIO"],
                ["Moderador", "Fila de anúncios, qualidade, reclamações.", "Aprova/rejeita anúncios; não vê finanças.", "OBRIGATÓRIO"],
                ["Suporte", "Moderação em leitura, utilizadores, histórico.", "Consulta e encaminha; não decide moderação.", "OBRIGATÓRIO"],
            ], (22, 70, 70, 28))),
            ("p", "A migração 067 introduziu has_mfa() e passou a exigir AAL2 em is_admin, can_finance, can_moderate, can_view_moderation, is_staff e has_role. Em produção, AAL1 devolve 403; AAL2 devolve 200."),
            ("h2", "Checklist de lançamento"),
            ("table", (["Item", "Onde verificar", "Valor atual"], [
                ["Contas bancárias", "active_bank_accounts", "0"],
                ["Reserva", "reserve_funded_currencies", "0"],
                ["MFA da equipa", "admins_without_mfa", "1"],
                ["Pacotes", "ad_packages ativos", "1 de 7"],
                ["Adesão de lojas", "ready_for_store_adhesion", "false"],
                ["Levantamentos", "ready_for_withdrawals", "false"],
                ["Operação de admin", "ready_for_admin_operations", "false"],
                ["APK", "VITE_APK_URL", "não configurado"],
                ["Headers", "CSP/frame-deny/nosniff", "ausentes"],
            ], (45, 80, 55))),
            ("p", "Critério de go-live: os itens falhados têm de estar verdes em platform_launch_readiness() e a página pública não pode prometer retorno."),
            ("h2", "Rotinas e incidentes"),
            ("table", (["Periodicidade", "Verificações"], [
                ["Diário", "Fila KYC e moderação; comprovativos e pagamentos pendentes; levantamentos e reserva por moeda; reclamações e contas sinalizadas."],
                ["Semanal", "Qualidade e distribuição por loja; reconciliação de ledger e obrigações; revisão de acessos e MFA; amostra de audit logs."],
                ["Mensal", "Planos, preços e limites; backups e restauro testado; revisão de fornecedores e AIRTM; relatório de incidentes."],
            ], (35, 145))),
            ("h2", "Transferência de lucro para reserva"),
            ("p", "Em /admin/seguranca, cada moeda tem “Transferir lucro”. O modal valida valor positivo, limite do lucro disponível e motivo de auditoria; chama admin_transfer_to_reserve e recarrega o checklist. Não apaga transações."),
            ("p", "Boa prática: transferir apenas lucro realizado, nunca saldo de participantes ou obrigações de lojas. A reserva é por moeda e não substitui reconciliação."),
            ("h2", "Runbook de incidente"),
            ("bullets", [
                "Conter: revogar sessões, desativar dispositivo/token e suspender a conta envolvida.",
                "Preservar: exportar audit_logs, transações, pedidos e mensagens relevantes antes de alterar estado.",
                "Avaliar: confirmar se há dinheiro, KYC ou dados pessoais afetados; classificar severidade.",
                "Corrigir: aplicar migração/RPC corretiva, nunca editar saldos diretamente.",
                "Comunicar: informar afetados e equipa; registar decisão e prazo.",
                "Rever: pós-incidente, atualizar regra, teste e monitorização.",
            ]),
        ],
    },
    {
        "num": "06",
        "file": "06_TikTok_CashPay_Arquitetura_Supabase.pdf",
        "kicker": "DOCUMENTO 06 · ARQUITETURA SUPABASE E SEGURANÇA",
        "title": "O que está por baixo\n— e o que foi testado.",
        "lead": "Stack, modelo de dados, RLS, MFA, KYC, reserva, auditoria, deploy e evidências de produção.",
        "stats": [("Base de dados", "Postgres 17"), ("Região", "eu-west-2"), ("Advisor", "0 erros")],
        "sections": [
            ("h2", "Arquitetura"),
            ("table", (["Camada", "Escolha", "Porquê"], [
                ["UI", "React 18, Vite 5, Tailwind 3", "Build pequeno, PWA e componentes reutilizáveis."],
                ["Dados", "Supabase Postgres 17", "RLS, transações, funções e storage no mesmo projeto."],
                ["Autenticação", "Supabase Auth + TOTP", "Registo imediato, recuperação, MFA e AAL2."],
                ["Ficheiros", "9 buckets: 3 públicos, 6 privados", "URLs assinadas e acesso restrito."],
                ["Deploy", "GitHub Pages + Supabase CDN", "Build estático, 404.html para SPA e migrações versionadas."],
                ["Liquidação", "AIRTM (manual)", "Transferência internacional registada pela equipa."],
            ], (30, 80, 70))),
            ("h2", "Modelo de dados"),
            ("p", "54 tabelas públicas, 75 políticas RLS; 54/54 tabelas com RLS."),
            ("table", (["Domínio", "Tabelas principais", "Função"], [
                ["Identidade", "profiles, user_roles, user_suspensions, audit_logs", "Perfil, papéis, suspensão e trilha."],
                ["Lojas", "stores, store_join_payments, store_bank_accounts, store_members", "Adesão, plano, contas e equipa."],
                ["Catálogo", "ads, ad_packages, subscription_plans, distribution_rules", "Anúncios, pacotes, planos e distribuição."],
                ["Receita", "ad_distributions, ad_metrics, user_earnings, user_withdrawals, store_financial_obligations", "Conclusões, carteira, saques e obrigações."],
                ["Financeiro", "financial_accounts, financial_ledger_entries, financial_transactions", "Contas, partidas dobradas e reserva."],
                ["Confiança", "kyc_verifications, ad_reviews", "KYC, moderação e qualidade."],
                ["Externo", "external_ad_requests, external_ad_manager_settings, external_payout_methods", "Publicidade sem loja e liquidação."],
                ["Participação", "participation_plans, participation_purchases, participation_returns, declaration_records, declaration_payments, declaration_seals, declaration_benefits", "Planos, retornos, declarações, selos e bónus."],
                ["Afiliados", "affiliate_profiles, affiliate_referrals, affiliate_commissions", "Referências e comissões."],
            ], (30, 85, 65))),
            ("h2", "Segurança"),
            ("table", (["Camada", "Implementação", "Evidência"], [
                ["Autenticação", "Email válido, palavra-passe 10+, sem confirmação, reset, TOTP e AAL2.", "Registo devolve sessão; AAL1 403; AAL2 200."],
                ["Autorização", "RLS em 54/54 tabelas; 75 políticas; funções de papel no servidor.", "Consultas a pg_class/pg_policies."],
                ["RPCs", "security definer com search_path fixo; execução anónima revogada em triggers.", "0 funções sem search_path."],
                ["Ficheiros", "Buckets privados para KYC, provas e pacotes; URLs assinadas.", "6 privados, 3 públicos."],
                ["Dinheiro", "Ledger de partidas dobradas, reserva por moeda, idempotência e auditoria.", "260 contas; transferência auditada."],
                ["Antifraude", "Token de sessão, 5s, 10/h, 30/dia, qualidade 0,35, 45% por loja.", "Regras em record_ad_event e distribuição."],
                ["Headers", "HSTS presente; CSP, X-Frame-Options, nosniff, referrer e permissions-policy ausentes; CORS *.", "Resposta de produção."],
            ], (30, 90, 60))),
            ("p", "Correção da auditoria: v_public_stores deixou de ser security definer, passou a security_invoker=true e deixou de expor owner_name. O advisor tem 0 erros de segurança; restam avisos de performance."),
            ("h2", "Qualidade e limites"),
            ("table", (["Indicador", "Valor"], [
                ["Typecheck", "OK"],
                ["Unitários", "38"],
                ["Componente", "74 (24 ficheiros)"],
                ["SQL", "até à migração 074"],
                ["Dependências", "0 vulnerabilidades prod"],
                ["Advisor", "0 erros de segurança"],
                ["Tabelas / políticas", "54 / 75"],
                ["Migrações", "074"],
                ["Buckets", "9 (6 privados)"],
                ["Páginas de admin", "23"],
            ], (70, 110))),
            ("h2", "Limites conhecidos"),
            ("bullets", [
                "MFA: 1 administrador, 0 fatores verificados. O sistema exige AAL2, mas ninguém está inscrito.",
                "Bancos/reserva: 0 contas ativas e 0 moedas com reserva; levantamentos bloqueados.",
                "Catálogo: 1 de 7 pacotes ativo; recompensa definida em 0,095 USD por view.",
                "APK: VITE_APK_URL não configurado; a página diz que o APK será publicado quando o domínio estiver pronto.",
                "Headers: sem Content-Security-Policy; Access-Control-Allow-Origin: * no HTML.",
                "Advisor: avisos de performance e funções anónimas intencionais.",
            ]),
            ("p", "Veredito técnico: pronto para piloto controlado; não pronto para lançamento público sem resolver os bloqueios operacionais e comerciais acima."),
        ],
    },
]


class DocPDF(FPDF):
    def __init__(self, doc):
        super().__init__(format="A4")
        self.doc = doc
        self.set_auto_page_break(auto=True, margin=18)
        self.add_font("DejaVu", "", FONT)
        self.add_font("DejaVu", "B", FONT_B)
        self.set_margins(18, 16, 18)

    def header(self):
        if self.page_no() == 1:
            return
        self.set_font("DejaVu", "", 7.5)
        self.set_text_color(*MUTED)
        self.cell(0, 4, f"TikTok CashPay · Documento {self.doc['num']} · Versão 3.0 · 17/12/2026", new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(210, 205, 198)
        self.line(18, 21, 192, 21)
        self.ln(4)

    def footer(self):
        self.set_y(-13)
        self.set_font("DejaVu", "", 7.5)
        self.set_text_color(*MUTED)
        self.cell(0, 4, f"TikTok CashPay · Documento {self.doc['num']} · {self.page_no()} / {{nb}}", align="C")

    def cover(self):
        self.add_page()
        self.set_fill_color(*INK)
        self.rect(0, 0, 210, 297, "F")
        self.set_fill_color(*CORAL)
        self.rect(18, 18, 28, 5, "F")
        self.set_y(28)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(255, 255, 255)
        self.cell(0, 5, self.doc["kicker"], new_x="LMARGIN", new_y="NEXT")
        self.ln(10)
        self.set_font("DejaVu", "B", 30)
        self.multi_cell(0, 12, self.doc["title"])
        self.ln(6)
        self.set_font("DejaVu", "", 11)
        self.set_text_color(230, 225, 218)
        self.multi_cell(0, 6.5, self.doc["lead"])
        self.ln(16)
        x = 18
        for label, value in self.doc["stats"]:
            self.set_xy(x, 218)
            self.set_font("DejaVu", "B", 7.5)
            self.set_text_color(*CORAL)
            self.cell(50, 4, label.upper(), new_x="RIGHT", new_y="TOP")
            self.set_xy(x, 224)
            self.set_font("DejaVu", "B", 10.5)
            self.set_text_color(255, 255, 255)
            self.multi_cell(52, 5, value)
            x += 58
        self.set_y(270)
        self.set_font("DejaVu", "", 8)
        self.set_text_color(170, 165, 158)
        self.multi_cell(0, 4.5, "Documento de produto · Versão 3.0 · 17 de dezembro de 2026 · Substitui a versão 2.0")

    def h2(self, text):
        self.ln(3)
        self.set_font("DejaVu", "B", 13)
        self.set_text_color(*INK)
        self.multi_cell(0, 7, text)
        self.set_draw_color(*CORAL)
        self.line(18, self.get_y() + 1, 40, self.get_y() + 1)
        self.ln(5)

    def p(self, text):
        self.set_font("DejaVu", "", 9.5)
        self.set_text_color(45, 45, 52)
        self.multi_cell(0, 5.6, text)
        self.ln(2)

    def bullets(self, items):
        self.set_font("DejaVu", "", 9.5)
        self.set_text_color(45, 45, 52)
        for item in items:
            self.multi_cell(0, 5.6, "•  " + item)
            self.ln(1)
        self.ln(1)

    def render_table(self, headers, rows, widths):
        self.set_font("DejaVu", "", 8.2)
        with self.table(
            col_widths=widths,
            text_align=("LEFT",) * len(headers),
            borders_layout="ALL",
            line_height=4.6,
            headings_style=FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=CORAL),
        ) as table:
            header = table.row()
            for value in headers:
                header.cell(value)
            for row in rows:
                tr = table.row()
                for value in row:
                    tr.cell(value)
        self.ln(3)

    def render(self):
        self.cover()
        self.add_page()
        for kind, payload in self.doc["sections"]:
            if kind == "h2":
                self.h2(payload)
            elif kind == "p":
                self.p(payload)
            elif kind == "bullets":
                self.bullets(payload)
            elif kind == "table":
                headers, rows, widths = payload
                self.render_table(headers, rows, widths)
        self.output(str(OUT / self.doc["file"]))


if __name__ == "__main__":
    for item in DOCS:
        DocPDF(item).render()
        print("wrote", item["file"])
