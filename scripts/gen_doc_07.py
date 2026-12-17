"""Gera o documento 07 (mapa de interface) na versão 3.0."""
from gen_docs_v3 import DocPDF

DOC = {
    "num": "07",
    "file": "07_TikTok_CashPay_Interface_Usuario_Loja_Admin.pdf",
    "kicker": "DOCUMENTO 07 · INTERFACE DO UTILIZADOR, LOJAS E ADMINISTRAÇÃO",
    "title": "Uma conta, três\nsuperfícies: site, app e painel.",
    "lead": "Mapa completo das páginas públicas, da área do participante, da loja e da administração. Compila os documentos 04 e 05 numa referência única de navegação, permissões e estados.",
    "stats": [("Superfícies", "3"), ("Rotas", "30+"), ("Equipa", "4 papéis")],
    "sections": [
        ("h2", "Mapa público"),
        ("table", (["Rota", "Função"], [
            ["/", "Proposta de valor, stats e chamadas."],
            ["/mercado", "Anúncios e lojas em destaque."],
            ["/lojas e /loja/:slug", "Diretório e página de loja."],
            ["/anuncio/:id", "Detalhe do anúncio."],
            ["/tabelas", "Preços, recompensas e prazos."],
            ["/transparencia", "Quem paga, câmbio, AIRTM e regras."],
            ["/planos", "Planos de loja e limites."],
            ["/participacao", "Planos de participação e declaração."],
            ["/como-funciona", "Jornada em cinco passos."],
            ["/aplicativo", "PWA, iOS e estado do APK."],
            ["/termos e /privacidade", "Documentos legais versionados."],
        ], (55, 125))),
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
        ("h2", "Administração"),
        ("p", "23 páginas, acesso com MFA AAL2. As áreas financeiras exigem admin ou financeiro; a moderação exige admin ou moderador."),
        ("table", (["Área", "Rotas"], [
            ["Visão e lojas", "/admin, /admin/lojas, /admin/pagamentos, /admin/recebimentos"],
            ["Confiança", "/admin/kyc, /admin/moderacao, /admin/qualidade, /admin/utilizadores"],
            ["Catálogo", "/admin/planos, /admin/distribuicao, /admin/publicidade-externa, /admin/videos, /admin/site"],
            ["Finanças", "/admin/carteira, /admin/obrigacoes, /admin/bancos, /admin/relatorios-financeiros"],
            ["Governança", "/admin/seguranca, /admin/auditoria, /admin/empresa, /admin/relatorios"],
            ["Participação", "/admin/participacao, /admin/comunidade-cupoes"],
        ], (40, 140))),
        ("h2", "Decisões de produto"),
        ("bullets", [
            "O visitante vê preços e regras sem conta. O registo só é pedido quando há uma ação.",
            "A página de transparência declara explicitamente que não há promessa de retorno.",
            "O marketplace atual é de anúncios; a rota de detalhe é /anuncio/:id. Não há /app/acordos nesta versão.",
            "A área /app só mostra lojas onde a conta é proprietária ou membro.",
        ]),
        ("h2", "Linguagem visual e acessibilidade"),
        ("bullets", [
            "Fundo claro, tinta quase preta, coral para ação, serifada nos títulos.",
            "Grelhas de 1/2/3/4 colunas; tabelas com scroll; botões com área mínima de toque.",
            "Skip link, labels, aria-*, foco por teclado, textos alternativos e estados vazios explícitos.",
        ]),
    ],
}

if __name__ == "__main__":
    DocPDF(DOC).render()
    print("wrote", DOC["file"])
