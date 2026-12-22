#!/usr/bin/env python3
"""Gera a documentação oficial TikTok CashPay em PDF e TXT."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    LongTable,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "documentos_tiktok_cashpay"
OUT.mkdir(parents=True, exist_ok=True)

BLACK = colors.HexColor("#08080c")
PINK = colors.HexColor("#fe2c55")
CYAN = colors.HexColor("#25f4ee")
CREAM = colors.HexColor("#f3eee5")
INK = colors.HexColor("#3f3f46")
MUTED = colors.HexColor("#52525b")
LINE = colors.HexColor("#e4e4e7")
WHITE = colors.white

pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DejaVu-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

BASE = getSampleStyleSheet()
STYLES = {
    "cover_brand": ParagraphStyle("cover_brand", fontName="DejaVu-Bold", fontSize=12, leading=16, textColor=WHITE),
    "cover_kicker": ParagraphStyle("cover_kicker", fontName="DejaVu-Bold", fontSize=8, leading=12, textColor=CYAN),
    "cover_title": ParagraphStyle("cover_title", fontName="DejaVu-Bold", fontSize=27, leading=33, textColor=WHITE),
    "cover_title_long": ParagraphStyle("cover_title_long", fontName="DejaVu-Bold", fontSize=23, leading=29, textColor=WHITE),
    "cover_sub": ParagraphStyle("cover_sub", fontName="DejaVu", fontSize=12, leading=18, textColor=colors.HexColor("#d4d4d8")),
    "cover_summary": ParagraphStyle("cover_summary", fontName="DejaVu", fontSize=9.5, leading=15, textColor=colors.HexColor("#a1a1aa")),
    "cover_meta": ParagraphStyle("cover_meta", fontName="DejaVu", fontSize=8.5, leading=13, textColor=colors.HexColor("#a1a1aa")),
    "h1": ParagraphStyle("h1", fontName="DejaVu-Bold", fontSize=20, leading=25, textColor=BLACK, spaceAfter=10),
    "h2": ParagraphStyle("h2", fontName="DejaVu-Bold", fontSize=14, leading=19, textColor=BLACK, spaceBefore=12, spaceAfter=5),
    "h3": ParagraphStyle("h3", fontName="DejaVu-Bold", fontSize=11.5, leading=16, textColor=BLACK, spaceBefore=8, spaceAfter=3),
    "p": ParagraphStyle("p", fontName="DejaVu", fontSize=9.6, leading=15, textColor=INK, spaceAfter=5, alignment=TA_LEFT),
    "bullet": ParagraphStyle("bullet", fontName="DejaVu", fontSize=9.4, leading=14.5, textColor=INK, leftIndent=12, firstLineIndent=-8, spaceAfter=2),
    "small": ParagraphStyle("small", fontName="DejaVu", fontSize=8, leading=11, textColor=MUTED),
    "table_head": ParagraphStyle("table_head", fontName="DejaVu-Bold", fontSize=8.2, leading=11, textColor=WHITE),
    "table": ParagraphStyle("table", fontName="DejaVu", fontSize=8.1, leading=11.2, textColor=INK),
    "callout_title": ParagraphStyle("callout_title", fontName="DejaVu-Bold", fontSize=9.5, leading=13, textColor=BLACK),
    "callout": ParagraphStyle("callout", fontName="DejaVu", fontSize=9.1, leading=14, textColor=INK),
    "toc": ParagraphStyle("toc", fontName="DejaVu", fontSize=9.3, leading=14, textColor=INK, leftIndent=10, firstLineIndent=-10, spaceAfter=2),
}


def p(text: str, style: str = "p") -> Paragraph:
    return Paragraph(escape(text), STYLES[style])


def bullets(items: list[str]) -> list[Paragraph]:
    return [Paragraph(escape(item), STYLES["bullet"], bulletText="•") for item in items]


def numbered(items: list[str]) -> list[Paragraph]:
    return [Paragraph(escape(item), STYLES["bullet"], bulletText=f"{i}.") for i, item in enumerate(items, 1)]


def table(headers: list[str], rows: list[list[str]], widths: list[float] | None = None) -> LongTable:
    data = [[Paragraph(escape(h), STYLES["table_head"]) for h in headers]]
    for row in rows:
        data.append([Paragraph(escape(str(cell)), STYLES["table"]) for cell in row])
    if widths is None:
        widths = [1 / len(headers)] * len(headers)
    total = A4[0] - 4 * cm
    table_obj = LongTable(data, colWidths=[total * w for w in widths], repeatRows=1)
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), BLACK),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.35, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    for i in range(1, len(data)):
        if i % 2 == 0:
            commands.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#fafafa")))
    table_obj.setStyle(TableStyle(commands))
    return table_obj


def callout(title: str, text: str) -> Table:
    inner = [[Paragraph(escape(title), STYLES["callout_title"])], [Paragraph(escape(text), STYLES["callout"])]]
    t = Table(inner, colWidths=[A4[0] - 4 * cm])
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CREAM),
                ("LINEBEFORE", (0, 0), (0, -1), 3, PINK),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return t


def render(blocks: list[tuple]) -> list:
    story: list = []
    for block in blocks:
        kind = block[0]
        if kind == "h2":
            story.append(p(block[1], "h2"))
        elif kind == "h3":
            story.append(p(block[1], "h3"))
        elif kind == "p":
            story.append(p(block[1]))
        elif kind == "bullets":
            story.extend(bullets(block[1]))
            story.append(Spacer(1, 3))
        elif kind == "numbered":
            story.extend(numbered(block[1]))
            story.append(Spacer(1, 3))
        elif kind == "table":
            story.append(table(block[1], block[2], block[3] if len(block) > 3 else None))
            story.append(Spacer(1, 7))
        elif kind == "callout":
            story.append(callout(block[1], block[2]))
            story.append(Spacer(1, 7))
        elif kind == "pagebreak":
            story.append(PageBreak())
        else:
            raise ValueError(f"Bloco desconhecido: {kind}")
    return story


def txt_blocks(blocks: list[tuple]) -> list[str]:
    lines: list[str] = []
    for block in blocks:
        kind = block[0]
        if kind == "h2":
            lines.extend(["", block[1], "-" * len(block[1])])
        elif kind == "h3":
            lines.extend(["", block[1]])
        elif kind == "p":
            lines.extend([block[1], ""])
        elif kind == "bullets":
            lines.extend([f"- {item}" for item in block[1]])
            lines.append("")
        elif kind == "numbered":
            lines.extend([f"{i}. {item}" for i, item in enumerate(block[1], 1)])
            lines.append("")
        elif kind == "table":
            headers = block[1]
            rows = block[2]
            lines.append(" | ".join(headers))
            lines.append(" | ".join("---" for _ in headers))
            for row in rows:
                lines.append(" | ".join(str(cell) for cell in row))
            lines.append("")
        elif kind == "callout":
            lines.extend([f"[NOTA] {block[1]}", block[2], ""])
        elif kind == "pagebreak":
            lines.append("\n" + "=" * 78 + "\n")
    return lines


DOCS: list[dict] = []

DOCS.append(
    {
        "code": "DOC-01",
        "file": "TikTok_CashPay_01_Apresentacao_Institucional",
        "title": "Apresentação Institucional",
        "subtitle": "Quem é a TikTok CashPay, o que faz e como se relaciona com participantes, lojas e anunciantes.",
        "summary": "Documento de enquadramento institucional. Explica o propósito, o modelo de participação, os princípios de transparência e os limites da plataforma.",
        "blocks": [
            ("h2", "1. Identidade"),
            ("p", "A TikTok CashPay é uma plataforma de publicidade e participação que liga anunciantes, lojas independentes e uma audiência que recebe por conclusões validadas. A plataforma organiza o inventário, verifica anúncios, define regras de distribuição e mantém o registo das operações."),
            ("p", "A marca TikTok CashPay é a identidade usada nesta documentação. Todos os documentos operacionais, políticas e materiais de apoio devem usar esta designação, evitando nomes antigos, referências provisórias ou marcas de projetos anteriores."),
            ("h2", "2. Propósito"),
            ("p", "O propósito é tornar a publicidade digital mais acessível, mensurável e transparente. Quem anuncia deve saber onde o anúncio aparece e quanto paga; quem participa deve saber como é remunerado e quando o valor fica disponível; quem opera deve conseguir provar cada decisão."),
            ("callout", "Princípio central", "Cada pagamento deve ter um registo, cada valor deve ter uma origem identificável e cada operação deve seguir critérios claros de validação e processamento."),
            ("h2", "3. O que a plataforma faz"),
            ("table", ["Função", "Descrição"], [
                ["Marketplace", "Publica anúncios aprovados de lojas e campanhas, com preço, categoria, país e condições."],
                ["Distribuição", "Seleciona anúncios elegíveis, controla frequência, limite diário e prioridade por qualidade."],
                ["Participação", "Regista visualizações concluídas e credita recompensas na carteira, segundo regras publicadas."],
                ["Lojas", "Permite criar loja, subscrever um plano, publicar anúncios, registar vendas e acompanhar recebimentos."],
                ["Publicidade externa", "Recebe pedidos de empresas, com pagamento, comprovativo e revisão administrativa."],
                ["Gestão", "Administra planos, pacotes, câmbios, KYC, risco, levantamentos, auditoria e conteúdo."],
            ], [0.25, 0.75]),
            ("h2", "4. Para quem"),
            ("bullets", [
                "Participante: cria conta, conclui anúncios aprovados e recebe recompensas na carteira, sujeitas a validação.",
                "Loja: adere ao marketplace, publica anúncios, vende pacotes e recebe diretamente pelos seus produtos ou serviços.",
                "Anunciante externo: submete campanhas através do portal de publicidade, com condições e comprovativo.",
                "Equipa: administração, financeiro, moderação, suporte e operação, com permissões separadas e ações auditadas.",
            ]),
            ("h2", "5. Princípios operacionais"),
            ("bullets", [
                "Transparência: preços, limites, prazos e estados são apresentados antes da decisão.",
                "Evidência: aprovações financeiras exigem referência, comprovativo ou confirmação verificável.",
                "Segregação: quem modera conteúdo não decide finanças; quem paga não aprova a própria despesa.",
                "Privacidade: documentos KYC e comprovativos ficam em armazenamento privado, com acesso restrito.",
                "Qualidade: impressões, conclusões, abandonos e reclamações alimentam a distribuição e a moderação.",
                "Rastreabilidade: decisões relevantes ficam em auditoria, com autor, data, motivo e estado anterior.",
            ]),
            ("h2", "6. Mercados e moedas"),
            ("p", "A plataforma foi desenhada para operar em vários países e moedas. O Reino Unido e a libra esterlina são a referência inicial; Angola e o kwanza continuam disponíveis, e outros mercados podem ser configurados. Os valores de referência são publicados em USD e convertidos para a moeda da conta ou da oferta através da taxa publicada."),
            ("p", "A moeda, o país e o método de pagamento podem alterar prazos, limites e parceiros disponíveis. A política publicada em cada momento prevalece sobre exemplos ou simulações."),
            ("h2", "7. O que a plataforma não é"),
            ("bullets", [
                "Não é um banco nem uma instituição de pagamento: não custodia o dinheiro dos acordos entre utilizadores.",
                "Não garante rendimento fixo, número de visualizações ou aprovação de anúncios.",
                "Não substitui obrigações fiscais, legais ou de proteção do consumidor de cada mercado.",
                "Não aprova todas as operações de forma automática: verificações adicionais podem ser necessárias.",
            ]),
            ("h2", "8. Compromisso"),
            ("p", "A TikTok CashPay compromete-se a manter uma operação estruturada, rastreável e compreensível. A documentação oficial é revista quando mudam regras, limites, produtos ou requisitos legais. A versão publicada no site é a referência para utilizadores, lojas e equipa."),
            ("h2", "9. Documentos relacionados"),
            ("bullets", [
                "DOC-02 — Modelo de Negócio.",
                "DOC-03 — Especificação Funcional.",
                "DOC-04 — Experiência e Interfaces.",
                "DOC-05 — Painel Administrativo.",
                "DOC-06 — Arquitetura Supabase.",
                "DOC-07 — Funcionamento Completo, Cronograma e Gestão.",
                "DOC-08 — Política de Validação, Pagamentos e Levantamentos.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-02",
        "file": "TikTok_CashPay_02_Modelo_Negocio",
        "title": "Modelo de Negócio",
        "subtitle": "Receitas, custos, circulação de valor e sustentabilidade da operação.",
        "summary": "Explica como a plataforma gera receita, como o dinheiro circula entre participantes, lojas e anunciantes, e quais são os limites e controlos do modelo.",
        "blocks": [
            ("h2", "1. Visão geral"),
            ("p", "A TikTok CashPay combina um marketplace de publicidade com um produto de participação. As lojas compram visibilidade; os participantes recebem por conclusões validadas; a plataforma cobra pela assinatura, pela distribuição e pelos serviços associados. O dinheiro das vendas e dos acordos entre utilizadores circula diretamente entre as partes, fora da plataforma."),
            ("h2", "2. Proposta de valor"),
            ("table", ["Para", "Valor entregue"], [
                ["Participante", "Uma forma simples de ganhar por assistir a anúncios aprovados, com regras públicas e carteira integrada."],
                ["Loja", "Acesso a audiência, ferramentas de campanha, moderação, relatórios e recebimento direto das vendas."],
                ["Anunciante externo", "Entrada controlada no marketplace, com revisão, distribuição e comprovativo de campanha."],
                ["Plataforma", "Receita recorrente de assinaturas, participação e distribuição, com custos operacionais controlados."],
            ], [0.22, 0.78]),
            ("h2", "3. Fontes de receita"),
            ("table", ["Fonte", "Como funciona", "Observação"], [
                ["Assinatura de loja", "Plano semestral pago pela loja para manter a loja ativa e publicar anúncios.", "A loja só é ativada depois da confirmação administrativa da evidência."],
                ["Planos de participação", "O participante compra um plano e recebe retornos variáveis, sujeitos às regras publicadas.", "Não é rendimento fixo nem investimento garantido."],
                ["Pacotes de anúncios", "A loja define o preço de revenda; a plataforma retém a diferença acordada e paga a recompensa ao participante.", "O preço, a comissão e a recompensa são publicados antes da compra."],
                ["Publicidade externa", "Empresas pagam campanhas através do portal, com pedido, comprovativo e revisão.", "A campanha só entra na distribuição depois de aprovada."],
                ["Declaração de rendimentos", "Taxa sobre rendimentos aprovados no período, quando aplicável ao produto de participação.", "A taxa e o período são publicados nos termos."],
                ["Afiliados", "Comissão sobre pacotes confirmados, paga a quem indicou o comprador.", "Não incide sobre levantamentos."],
            ], [0.2, 0.52, 0.28]),
            ("h2", "4. Como o dinheiro circula"),
            ("numbered", [
                "O participante compra um plano ou a loja subscreve um plano, conforme o produto.",
                "A loja define o preço de revenda do pacote e a plataforma calcula a recompensa por conclusão.",
                "O participante assiste ao anúncio; a conclusão é registada com sessão válida e tempo mínimo.",
                "A plataforma valida a atividade, reconcilia os registos e apura o valor elegível.",
                "O valor aprovado fica disponível na carteira e pode ser pedido para levantamento.",
                "O financeiro aprova e paga para a conta indicada; o comprovativo fica registado.",
            ]),
            ("callout", "Separação essencial", "A TikTok CashPay não recebe, não guarda e não adianta o dinheiro das vendas entre lojas e clientes. A plataforma calcula a obrigação, mostra os dados de destino, exige referência e registra a confirmação."),
            ("h2", "5. Separação de fundos"),
            ("table", ["Cofre / fluxo", "Finalidade", "Regra"], [
                ["platform_profit", "Receita realizada da plataforma.", "Só é usada para despesas e reserva depois de registada."],
                ["payment_reserve", "Reserva para pagar levantamentos aprovados.", "Mantida por moeda; sem reserva não há pagamento."],
                ["Acordos entre utilizadores", "Pagamentos de loja a participante ou de comprador a loja.", "Ocorrem fora da plataforma; a plataforma apenas registra."],
                ["Obrigações de loja", "Valores devidos pela loja à plataforma.", "Reconciliados por lançamentos, nunca editados manualmente."],
            ], [0.24, 0.46, 0.3]),
            ("h2", "6. Preços, câmbio e comissões"),
            ("p", "Os valores de referência são definidos em USD e convertidos para a moeda da conta ou da oferta. A taxa de câmbio publicada é a usada no cálculo; pode mudar entre a compra e o crédito. A plataforma deve mostrar o valor final antes da confirmação."),
            ("bullets", [
                "Preço do pacote: definido pela loja, na moeda da oferta.",
                "Parte da loja: preço de revenda multiplicado pela comissão da loja.",
                "Parte da plataforma: preço de revenda menos a parte da loja.",
                "Recompensa do participante: conclusões validadas multiplicadas pela recompensa unitária e pelo câmbio.",
                "Encargo da loja por conclusão: conclusões validadas multiplicadas pela taxa por conclusão e pelo câmbio.",
            ]),
            ("h2", "7. Ciclo de validação e pagamento"),
            ("p", "O relatório de pagamentos aos utilizadores é submetido pela loja a cada 5 dias: a loja paga por mobile e entrega o relatório, e o admin aprova. A taxa de manutenção/declaração é de 15% sobre o total aprovado no ciclo de 10 dias; a confirmação emite o Certificado de Manutenção e aplica o bónus de 18% de capacidade de anúncios durante 10 dias. Os prazos são operacionais, não uma garantia de liquidação numa data exata."),
            ("p", "Os limites de referência publicados são £2 de mínimo, £85 por operação, £85 por dia, £425 por mês e uma solicitação a cada 24 horas. Podem ser ajustados por país, método de pagamento, parceiro e requisitos de segurança."),
            ("h2", "8. Sustentabilidade e risco"),
            ("p", "A sustentabilidade depende de receita real, reserva suficiente, controlo de custos e qualidade da distribuição. O módulo de risco acompanha rácio de entradas e saídas, pressão de levantamentos, reserva disponível, runway e contas sob vigilância."),
            ("table", ["Indicador", "Uso"], [
                ["Margem por pacote", "Confirma que a receita cobre recompensa, custos e reserva."],
                ["Rácio de reserva", "Mostra se os levantamentos pendentes estão cobertos."],
                ["Runway", "Estimativa de meses de operação com a reserva atual."],
                ["Taxa de conclusão", "Qualidade da audiência e do inventário."],
                ["Tempo de pagamento", "Cumprimento do prazo publicado."],
                ["Alertas de fraude", "Contas, dispositivos e contas de destino sob vigilância."],
            ], [0.35, 0.65]),
            ("h2", "9. Pressupostos e limites"),
            ("bullets", [
                "O retorno de participação é variável e não garantido.",
                "Comprar um pacote é comprar distribuição, não um investimento com retorno fixo.",
                "A plataforma não custodia fundos de terceiros.",
                "A receita só é reconhecida quando a operação é confirmada e reconciliada.",
                "A falta de reserva impede o pagamento, mesmo que o saldo esteja aprovado.",
                "As regras fiscais e legais de cada mercado prevalecem sobre este documento.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-03",
        "file": "TikTok_CashPay_03_Especificacao_Funcional",
        "title": "Especificação Funcional",
        "subtitle": "Perfis, jornadas, regras de negócio e critérios de aceitação.",
        "summary": "Descreve o comportamento esperado da plataforma, os perfis de acesso, as jornadas principais e as regras que devem ser aplicadas no servidor.",
        "blocks": [
            ("h2", "1. Âmbito"),
            ("p", "Esta especificação cobre o site público, a área do participante, a área da loja, o portal de publicidade externa, a administração e a audiência. Aplica-se ao browser, à PWA e à aplicação Android, que partilham a mesma conta, as mesmas regras e o mesmo histórico."),
            ("h2", "2. Perfis e permissões"),
            ("table", ["Perfil", "Pode", "Não pode"], [
                ["Visitante", "Consultar site, marketplace, lojas, anúncios, planos e transparência.", "Aceder a dados privados ou operar loja."],
                ["Participante", "Gerir conta, KYC, carteira, compras, afiliados e levantamentos.", "Ver dados de outra conta ou aprovar pagamentos."],
                ["Loja", "Criar loja, subscrever, publicar anúncios, registar vendas e recebimentos.", "Aceder a outra loja ou decidir moderação."],
                ["Moderador", "Rever anúncios, vídeos e conteúdo.", "Aprovar finanças ou alterar câmbios."],
                ["Financeiro", "Confirmar pagamentos, analisar levantamentos, reconciliar e pagar.", "Moderar conteúdo ou gerir acessos."],
                ["Suporte", "Ajudar com conta, compras, comprovativos e estados.", "Aprovar dinheiro ou moderar anúncios."],
                ["Administrador", "Configurar planos, pacotes, câmbios, permissões e regras.", "Executar tudo sem auditoria ou sem segregação."],
            ], [0.17, 0.5, 0.33]),
            ("h2", "3. Jornada do participante"),
            ("numbered", [
                "Cria conta com email e palavra-passe; a conta fica utilizável imediatamente, sem confirmação de email.",
                "Aceita os termos e confirma ter 18 anos ou mais.",
                "Conclui o KYC gratuito antes de receber recompensas e antes do primeiro levantamento.",
                "Consulta o feed de anúncios aprovados e conclui a visualização com sessão válida.",
                "Acompanha atividade, saldo pendente, saldo aprovado e histórico na carteira.",
                "Pede levantamento dentro dos limites; o pedido fica pendente até decisão financeira.",
                "Pode comprar pacotes, participar em campanhas e usar o programa de afiliados.",
            ]),
            ("h2", "4. Jornada da loja"),
            ("numbered", [
                "Cria a loja com nome, descrição, país e dados exigidos.",
                "Recebe uma conta de destino por rotação e transfere o valor do plano semestral.",
                "Envia referência, data e comprovativo; a loja fica pendente até confirmação administrativa.",
                "Quando exigido, indica comunidade de WhatsApp ou Telegram e número de membros.",
                "Após ativação, cria anúncios em rascunho, submete à revisão e aguarda decisão.",
                "Ativa anúncios aprovados, respeitando o limite e a assinatura válida.",
                "Regista vendas, acompanha pagamentos, recebimentos, obrigações e relatórios.",
            ]),
            ("h2", "5. Jornada do anunciante externo"),
            ("numbered", [
                "Recebe um link de portal de publicidade do gestor da plataforma.",
                "Preenche dados da empresa, campanha, país, orçamento e link de vídeo.",
                "Recebe os dados de pagamento e envia o comprovativo.",
                "A equipa revê o pedido e confirma o pagamento.",
                "A campanha é aprovada, distribuída e monitorizada; o anunciante recebe o estado.",
            ]),
            ("h2", "6. Jornada administrativa"),
            ("bullets", [
                "Confirmar assinaturas e ativar lojas apenas com evidência.",
                "Moderar anúncios com decisão, motivo e histórico.",
                "Configurar planos, pacotes, câmbios, limites e regras de distribuição.",
                "Analisar KYC, risco, levantamentos, obrigações e relatórios financeiros.",
                "Gerir acessos, segurança, conteúdo do site e campanhas externas.",
                "Consultar auditoria e exportar evidências para reconciliação.",
            ]),
            ("h2", "7. Regras funcionais"),
            ("table", ["Área", "Regra"], [
                ["Conta", "Email único, palavra-passe forte, sessão revogável e alteração de palavra-passe com confirmação da atual."],
                ["KYC", "Obrigatório para recompensas e levantamentos; documentos em bucket privado."],
                ["Loja", "Só fica ativa após confirmação da assinatura; limite de anúncios aplicado no servidor."],
                ["Anúncio", "Só entra na distribuição se estiver aprovado, ativo, elegível e com assinatura válida."],
                ["Vídeo", "Aceita YouTube, Vimeo, TikTok e ficheiros MP4/WebM/OGV; rejeita URLs inválidos ou não reproduzíveis."],
                ["Distribuição", "Controla frequência, limite diário, prioridade por qualidade e quota de inventário próprio."],
                ["Recompensa", "Só conta conclusão validada; abandono, repetição excessiva e automação não são pagos."],
                ["Venda", "Tem estados próprios; o pagamento é direto à loja e a plataforma mantém o registo."],
                ["Levantamento", "Exige saldo aprovado, KYC, conta válida, limites e ausência de operações pendentes."],
                ["Auditoria", "Ações sensíveis registam autor, data, motivo, estado anterior e estado novo."],
            ], [0.2, 0.8]),
            ("h2", "8. Estados principais"),
            ("table", ["Entidade", "Estados"], [
                ["Adesão de loja", "pending, confirmed, rejected, refunded."],
                ["Anúncio", "draft, pending_review, approved, changes_requested, rejected, active, paused, archived."],
                ["Venda", "created, awaiting_payment, payment_reported, confirmed, cancelled, disputed."],
                ["Levantamento", "pending, approved, paid, rejected, cancelled."],
                ["KYC", "not_started, pending, approved, rejected."],
                ["Campanha externa", "draft, pending_payment, paid, approved, rejected, active, completed."],
            ], [0.25, 0.75]),
            ("h2", "9. Requisitos não funcionais"),
            ("bullets", [
                "Segurança: RLS em todas as tabelas de negócio, RPCs security definer e service_role apenas no servidor.",
                "Desempenho: p95 da distribuição abaixo de 100 ms e p99 abaixo de 250 ms, com CDN à frente.",
                "Disponibilidade: monitorização de 5xx, 429, pool de base de dados e latência.",
                "Acessibilidade: navegação por teclado, contraste, rótulos e alvos de toque adequados.",
                "Privacidade: minimização de dados, links assinados temporários e retenção legal.",
                "Observabilidade: logs, auditoria, métricas e alertas para operações críticas.",
            ]),
            ("h2", "10. Critérios de aceitação"),
            ("table", ["Cenário", "Critério"], [
                ["Registo e login", "Conta criada, sessão iniciada e dados privados isolados."],
                ["Alteração de palavra-passe", "Sem palavra-passe atual correta, a alteração é recusada."],
                ["KYC", "Sem aprovação, recompensas e levantamentos ficam bloqueados."],
                ["Assinatura de loja", "Sem comprovativo confirmado, a loja não ativa."],
                ["Moderação", "Anúncio não aprovado não aparece na distribuição."],
                ["Distribuição", "Evento completo credita; abandono não credita."],
                ["Levantamento", "Pedido acima do limite ou sem saldo é recusado."],
                ["Auditoria", "Decisão sensível gera registo consultável."],
            ], [0.3, 0.7]),
            ("h2", "11. Fora de âmbito"),
            ("bullets", [
                "Integração bancária automática e iniciação de transferências pela plataforma.",
                "Faturação fiscal automática e aconselhamento jurídico.",
                "Garantia de rendimento, de audiência ou de aprovação.",
                "Custódia de fundos de terceiros.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-04",
        "file": "TikTok_CashPay_04_Experiencia_Interfaces",
        "title": "Experiência e Interfaces",
        "subtitle": "Princípios de design, arquitetura de informação e qualidade de interação.",
        "summary": "Define a linguagem visual, os componentes, a navegação e os estados de interface para o site, a PWA e a aplicação.",
        "blocks": [
            ("h2", "1. Princípios de design"),
            ("bullets", [
                "Clareza antes de decoração: cada ecrã deve explicar o próximo passo.",
                "Hierarquia forte: título, contexto, ação e consequência.",
                "Consistência: os mesmos padrões para site, app e administração.",
                "Feedback imediato: carregamento, sucesso, erro e estado vazio sempre visíveis.",
                "Mobile-first: a maioria dos participantes usa o telemóvel.",
                "Confiança: valores, prazos e estados nunca são escondidos.",
            ]),
            ("h2", "2. Identidade visual"),
            ("p", "A identidade usa preto profundo, creme, branco, rosa TikTok e ciano como acentos. A tipografia é limpa, com títulos de forte presença e texto de leitura confortável. O contraste é alto, mas sem ruído visual."),
            ("table", ["Elemento", "Uso"], [
                ["Preto #08080c", "Fundos de herói, cabeçalhos e botões principais."],
                ["Rosa #fe2c55", "Ação principal, alerta e destaque de marca."],
                ["Ciano #25f4ee", "Confirmação, ligação e detalhe técnico."],
                ["Creme #f3eee5", "Fundos de leitura e cartões."],
                ["Cinza #52525b", "Texto secundário e metadados."],
            ], [0.3, 0.7]),
            ("h2", "3. Arquitetura de informação"),
            ("table", ["Área", "Rotas principais", "Objetivo"], [
                ["Site público", "/, /mercado, /lojas, /planos, /tabelas, /transparencia, /como-funciona, /empresa", "Descobrir, comparar e perceber regras."],
                ["Autenticação", "/entrar, /registar, /recuperar-password, /redefinir-password", "Entrar e recuperar acesso."],
                ["Participante", "/app, /app/atividade, /app/carteira, /app/compras, /app/afiliados, /app/seguranca, /app/verificacao", "Ver, ganhar e gerir conta."],
                ["Loja", "/app/criar-loja, /app/assinatura, /app/loja/*", "Criar, publicar, vender e receber."],
                ["Administração", "/admin/*", "Operar, aprovar, reconciliar e auditar."],
                ["Audiência", "/ver", "Consumir anúncios aprovados."],
            ], [0.18, 0.52, 0.3]),
            ("h2", "4. Componentes e padrões"),
            ("bullets", [
                "Shell: navegação lateral, barra inferior e cabeçalho sem repetir atalhos já presentes na navegação.",
                "PageHeader: título, descrição, ação principal e contexto.",
                "Cards e Stat: resumo de saldo, campanha, estado ou métrica.",
                "Forms: rótulos visíveis, ajuda contextual, validação junto ao campo e erro global.",
                "Tabelas: cabeçalho fixo, pesquisa, filtros, estados vazios e paginação quando necessário.",
                "Badges de estado: cor, texto e significado consistente.",
                "Alertas: informação, aviso, sucesso e erro, com ícone e ação quando aplicável.",
            ]),
            ("h2", "5. Responsividade"),
            ("p", "O layout é mobile-first. A navegação principal adapta-se a barra inferior no telemóvel e barra lateral no desktop. Tabelas largas passam a cartões ou listas. Botões e campos têm alvos de toque adequados e o conteúdo crítico nunca depende de hover."),
            ("h2", "6. Acessibilidade"),
            ("bullets", [
                "Contraste suficiente para texto e ícones.",
                "Navegação por teclado e foco visível.",
                "Rótulos associados a campos e mensagens de erro anunciadas.",
                "Texto alternativo em imagens e ícones com significado.",
                "Não usar apenas cor para comunicar estado.",
                "Respeitar preferência por movimento reduzido.",
            ]),
            ("h2", "7. Conteúdo e microcopy"),
            ("p", "A linguagem é direta, em português europeu, sem promessas vagas. O utilizador deve saber o que aconteceu, quanto custa, quanto recebe e quando. Termos como rendimento, garantia, investimento e retorno só podem ser usados com a qualificação adequada."),
            ("table", ["Situação", "Mensagem"], [
                ["Saldo pendente", "Ainda em validação. Não disponível para levantamento."],
                ["KYC em falta", "A verificação é gratuita e necessária antes do primeiro levantamento."],
                ["Anúncio rejeitado", "Motivo registado e próximo passo indicado."],
                ["Levantamento acima do limite", "Limite aplicável e valor máximo permitido."],
                ["Falha de rede", "Tentar novamente, sem perder os dados já preenchidos."],
            ], [0.3, 0.7]),
            ("h2", "8. Estados e feedback"),
            ("bullets", [
                "Carregamento: esqueleto ou indicador, sem bloquear toda a página.",
                "Vazio: explicar porque está vazio e qual é a próxima ação.",
                "Erro: mensagem específica, causa provável e recuperação.",
                "Sucesso: confirmação breve e atualização do estado.",
                "Operação longa: estado, prazo e possibilidade de consultar depois.",
            ]),
            ("h2", "9. Performance e PWA"),
            ("p", "O site usa code splitting por rota, pré-carregamento de páginas prováveis e cache de assets. A PWA tem manifesto, service worker e modo standalone. A aplicação Android usa a mesma base e não deve duplicar regras de negócio."),
            ("h2", "10. Checklist de QA visual"),
            ("bullets", [
                "Header não repete itens já presentes na navegação.",
                "Formulários mostram erros junto ao campo e mantêm os dados.",
                "Tabelas são legíveis em ecrã pequeno.",
                "Estados de pagamento e levantamento são inequívocos.",
                "Nenhum texto cortado ou botão inacessível.",
                "Contraste e foco de teclado verificados.",
                "Links legais e política de pagamentos acessíveis no rodapé.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-05",
        "file": "TikTok_CashPay_05_Painel_Administrativo",
        "title": "Painel Administrativo",
        "subtitle": "Módulos, permissões, rotinas e controlos de gestão.",
        "summary": "Manual do painel de administração: quem pode fazer o quê, como aprovar com evidência, como reconciliar e como auditar a operação.",
        "blocks": [
            ("h2", "1. Objetivo"),
            ("p", "O painel administrativo concentra a operação da plataforma. Não é apenas um conjunto de ecrãs: é o local onde se confirmam pagamentos, se ativam lojas, se moderam anúncios, se analisam riscos e se prova que cada decisão seguiu as regras."),
            ("callout", "Regra de ouro", "Nenhuma aprovação financeira deve ser feita sem evidência verificável. Nenhuma decisão sensível deve ficar sem registo de autor, data e motivo."),
            ("h2", "2. Perfis e segregação"),
            ("table", ["Perfil", "Áreas principais", "Restrições"], [
                ["Administrador", "Visão geral, lojas, planos, bancos, segurança, utilizadores, auditoria.", "Não deve aprovar e pagar a mesma operação sozinho."],
                ["Financeiro", "Assinaturas, carteira, levantamentos, obrigações, relatórios financeiros, risco.", "Não modera conteúdo nem gere acessos."],
                ["Moderador", "Anúncios, vídeos, qualidade e conteúdo.", "Não aprova dinheiro nem altera câmbios."],
                ["Suporte", "Contas, compras, comprovativos e estados.", "Não aprova pagamentos nem modera anúncios."],
            ], [0.18, 0.52, 0.3]),
            ("h2", "3. Mapa de módulos"),
            ("table", ["Módulo", "Rota", "Responsabilidade"], [
                ["Resumo", "/admin", "Estado geral, alertas, checklist e indicadores."],
                ["Lojas", "/admin/lojas", "Adesões, limites, suspensão, reativação e dados da loja."],
                ["Assinaturas", "/admin/pagamentos", "Confirmação de planos, comprovativos e estados."],
                ["Bancos", "/admin/bancos", "Contas de destino por país e moeda, rotação e estado."],
                ["Planos e pacotes", "/admin/planos", "Preços, limites, assistente de preços e câmbios."],
                ["Moderação", "/admin/moderacao", "Revisão de anúncios e pedidos de alteração."],
                ["Distribuição", "/admin/distribuicao", "Regras, prioridade, frequência e quota."],
                ["Qualidade", "/admin/qualidade", "Impressões, conclusões, abandonos e reclamações."],
                ["Participação", "/admin/participacao", "Planos, declarações e estados."],
                ["Comunidade e cupões", "/admin/comunidade-cupoes", "Requisitos de comunidade e isenções."],
                ["KYC", "/admin/kyc", "Revisão de documentos e decisão."],
                ["Recebimentos", "/admin/recebimentos", "Contas de recepção das lojas."],
                ["Carteira", "/admin/carteira", "Levantamentos, aprovação e pagamento."],
                ["Obrigações", "/admin/obrigacoes", "Valores devidos pelas lojas."],
                ["Relatórios financeiros", "/admin/relatorios-financeiros", "Receita, reserva, margem e reconciliação."],
                ["Auditoria", "/admin/auditoria", "Pesquisa de decisões e evidências."],
                ["Utilizadores", "/admin/utilizadores", "Acessos e papéis."],
                ["Risco", "/admin/risco", "Pontuação, liquidez, runway e vigilância."],
                ["Segurança", "/admin/seguranca", "MFA, reserva e configurações sensíveis."],
                ["Conteúdo", "/admin/site, /admin/videos, /admin/empresa", "Textos, vídeos e dados institucionais."],
                ["Publicidade externa", "/admin/publicidade-externa", "Pedidos, pagamentos e campanhas."],
            ], [0.2, 0.28, 0.52]),
            ("h2", "4. Rotinas operacionais"),
            ("table", ["Periodicidade", "Rotina", "Saída"], [
                ["Diária", "Ver fila de adesões, anúncios pendentes, KYC, levantamentos e alertas de risco.", "Fila tratada e casos escalados."],
                ["Diária", "Confirmar pagamentos recebidos e reconciliar referências.", "Registo conciliado."],
                ["Semanal", "Revisar qualidade, reclamações, contas sob vigilância e reserva por moeda.", "Relatório semanal."],
                ["Semanal", "Reunião de operação: incidentes, prazos, capacidade e suporte.", "Ações com responsável e data."],
                ["Mensal", "Fecho financeiro, margem, obrigações, runway e revisão de acessos.", "Relatório mensal assinado."],
                ["Semestral", "Renovações de loja, revisão de planos e política de pagamentos.", "Renovações tratadas."],
                ["Trimestral", "Teste de restauro, revisão de segurança e revisão de fornecedores.", "Evidência arquivada."],
                ["Anual", "Auditoria externa, revisão legal e atualização da documentação.", "Pacote de auditoria."],
            ], [0.16, 0.56, 0.28]),
            ("h2", "5. Aprovações e evidências"),
            ("bullets", [
                "Assinatura de loja: confirmar valor, moeda, data, referência, conta de destino e comprovativo.",
                "Publicidade externa: confirmar pedido, pagamento, criativo e condições antes da distribuição.",
                "KYC: comparar documento, titular e dados da conta; rejeitar com motivo claro.",
                "Levantamento: confirmar saldo aprovado, KYC, conta de destino, limites e ausência de bloqueios.",
                "Moderação: registar decisão, motivo e versão do anúncio.",
                "Alteração de plano, câmbio ou limite: registar antes e depois, autor e justificação.",
            ]),
            ("h2", "6. Gestão de risco"),
            ("p", "O módulo de risco calcula uma pontuação a partir de entradas e saídas, pressão de levantamentos, reserva, runway, contas sob vigilância e levantamentos suspeitos. A ausência de dados não deve ser apresentada como insolvência."),
            ("table", ["Sinal", "Ação"], [
                ["Reserva abaixo do mínimo", "Suspender novos pagamentos até reforço ou decisão do responsável."],
                ["Aumento anormal de levantamentos", "Revisão manual e contacto com o titular."],
                ["Conta de destino sob vigilância", "Reter, pedir documentação e escalar."],
                ["Padrão de múltiplas contas", "Ativar investigação e limitar recompensas."],
                ["Divergência de comprovativo", "Não aprovar; pedir correção e registar."],
            ], [0.35, 0.65]),
            ("h2", "7. Auditoria e relatórios"),
            ("p", "A auditoria deve permitir reconstruir a decisão: quem fez, quando, sobre que entidade, com que motivo e qual era o estado anterior. Os relatórios financeiros devem reconciliar receita, reserva, obrigações e pagamentos."),
            ("bullets", [
                "Exportar fila de levantamentos e respetivos comprovativos.",
                "Guardar evidência de fecho mensal e conciliação bancária.",
                "Registar incidentes, impacto e ação corretiva.",
                "Manter histórico de alterações de preços, câmbios e limites.",
                "Rever acessos de colaboradores que saíram ou mudaram de função.",
            ]),
            ("h2", "8. Segurança operacional"),
            ("bullets", [
                "MFA obrigatório para contas de equipa.",
                "Sessões revogáveis e palavras-passe geridas com política forte.",
                "Princípio do menor privilégio e revisão trimestral de papéis.",
                "Nunca partilhar credenciais, chaves ou links assinados.",
                "Acesso a KYC e comprovativos apenas quando necessário.",
                "Registar e justificar qualquer acesso excecional.",
            ]),
            ("h2", "9. Indicadores e SLAs"),
            ("table", ["Indicador", "Referência operacional"], [
                ["Adesões pendentes", "Tratar em até 24 horas úteis."],
                ["Anúncios pendentes", "Rever em até 24 horas úteis."],
                ["KYC pendente", "Rever em até 24 horas úteis."],
                ["Levantamento aprovado", "Processar conforme o ciclo de 5 dias do relatório de pagamentos e o ciclo de 10 dias da declaração."],
                ["Resposta de suporte", "Primeira resposta em até 24 horas úteis."],
                ["Incidente crítico", "Resposta imediata e comunicação em até 2 horas."],
            ], [0.4, 0.6]),
            ("h2", "10. Escalonamento"),
            ("table", ["Nível", "Situação", "Quem decide"], [
                ["N1", "Dúvida de conta, compra ou estado.", "Suporte."],
                ["N2", "Divergência de pagamento ou moderação.", "Financeiro ou moderação."],
                ["N3", "Suspeita de fraude, acesso indevido ou perda de dados.", "Administração e segurança."],
                ["N4", "Incidente crítico, impacto legal ou financeiro relevante.", "Responsável máximo e aconselhamento jurídico."],
            ], [0.12, 0.55, 0.33]),
            ("h2", "11. Checklist de turno"),
            ("bullets", [
                "Fila de adesões e anúncios revista.",
                "KYC e levantamentos pendentes tratados ou escalados.",
                "Pagamentos confirmados e referências reconciliadas.",
                "Alertas de risco avaliados.",
                "Incidentes registados e comunicados.",
                "Passagem de turno com casos abertos e próximos passos.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-06",
        "file": "TikTok_CashPay_06_Arquitetura_Supabase",
        "title": "Arquitetura Supabase",
        "subtitle": "Dados, segurança, RPCs, storage e operação da plataforma.",
        "summary": "Descreve a arquitetura técnica, o modelo de dados, as regras de acesso e os procedimentos de operação e recuperação.",
        "blocks": [
            ("h2", "1. Visão de arquitetura"),
            ("p", "A TikTok CashPay usa uma aplicação React/Vite no browser e uma API de dados no Supabase. O frontend recebe apenas a chave publicável; a lógica sensível vive em funções security definer e políticas RLS. O storage privado guarda comprovativos e documentos KYC."),
            ("table", ["Camada", "Tecnologia", "Responsabilidade"], [
                ["Frontend", "React, TypeScript, Vite, Tailwind, React Router", "Interface, navegação, validação de formulário e estados."],
                ["Dados", "PostgreSQL no Supabase", "Tabelas, relações, índices, vistas e funções."],
                ["Acesso", "RLS + RPCs security definer", "Isolamento por utilizador, loja e papel."],
                ["Auth", "Supabase Auth", "Sessões, palavras-passe, MFA e recuperação."],
                ["Storage", "Buckets privados", "KYC, comprovativos e documentos."],
                ["Entrega", "Vercel / GitHub Pages / PWA / Capacitor", "Build estático, cache e aplicação Android."],
            ], [0.18, 0.38, 0.44]),
            ("h2", "2. Stack e componentes"),
            ("bullets", [
                "React 18 com TypeScript e Vite.",
                "Tailwind para estilos e componentes reutilizáveis.",
                "Supabase Postgres, Auth, Storage e RPCs.",
                "Vitest para componentes e node:test para unidades.",
                "Capacitor para Android, com o mesmo código web.",
                "Pré-renderização das rotas públicas e sitemap.",
            ]),
            ("h2", "3. Modelo de dados"),
            ("table", ["Domínio", "Tabelas principais", "Notas"], [
                ["Identidade", "profiles, user_roles, auth.users", "Perfil, país, moeda, KYC e papéis."],
                ["Lojas", "stores, store_members, store_join_payments", "Adesão, assinatura, membros e estados."],
                ["Anúncios", "ads, ad_reviews, distributions", "Conteúdo, revisão, eventos e distribuição."],
                ["Vendas", "sales, sale_messages, sale_proofs", "Estados, mensagens e comprovativos."],
                ["Finanças", "ledger_entries, obligations, finance_settings", "Lançamentos imutáveis e configuração."],
                ["Carteira", "user_withdrawals, wallets", "Saldo, reserva e pedidos."],
                ["Participação", "participation_plans, participations, declarations", "Planos, retornos e declarações."],
                ["Campanhas", "campaigns, campaign_funding, campaign_participants", "Orçamento, dono e confirmações."],
                ["Comunidade", "community_tasks, community_coupons", "Tarefas e cupões."],
                ["Risco", "fraud_watch_accounts, risk views", "Hash, máscara e sinais."],
                ["Auditoria", "audit_logs", "Leitura via RPC e filtro financeiro."],
            ], [0.18, 0.48, 0.34]),
            ("h2", "4. RLS e RPCs"),
            ("p", "Todas as tabelas de negócio acessíveis têm RLS. A escrita passa por funções transacionais que verificam o utilizador, o papel e a loja. As funções usam search_path fixo e não confiam em dados do cliente para decisões financeiras."),
            ("bullets", [
                "Leitura limitada ao titular, membros da loja ou equipa autorizada.",
                "Aprovação, moderação, limites e pagamentos em RPCs.",
                "Estados finais bloqueiam decisões repetidas.",
                "Operações idempotentes para evitar duplicação.",
                "Auditoria com autor, motivo e estado anterior.",
            ]),
            ("h2", "5. Auth, MFA e KYC"),
            ("bullets", [
                "Registo sem confirmação de email, por decisão de produto.",
                "Palavra-passe alterada apenas após confirmação da atual.",
                "MFA obrigatório para contas de equipa.",
                "KYC gratuito, obrigatório para recompensas e levantamentos.",
                "Documentos em bucket privado com URLs assinados temporários.",
            ]),
            ("h2", "6. Storage"),
            ("table", ["Bucket", "Conteúdo", "Acesso"], [
                ["KYC", "Documento de identidade e prova de residência.", "Titular e equipa financeira autorizada."],
                ["Comprovativos", "Transferências de assinaturas, campanhas e vendas.", "Titular, loja e financeiro."],
                ["Materiais", "Criativos e documentos de campanha.", "Equipa e anunciante autorizado."],
            ], [0.2, 0.45, 0.35]),
            ("h2", "7. Distribuição e performance"),
            ("p", "A distribuição usa anúncios aprovados e ativos, com controlo de frequência, limite diário e prioridade por qualidade. Os contadores diários e os índices evitam varrer histórico em cada pedido. A CDN e o cache de assets reduzem latência."),
            ("table", ["Métrica", "Referência"], [
                ["p95 next_ad", "Abaixo de 100 ms."],
                ["p99 next_ad", "Abaixo de 250 ms."],
                ["Erros 5xx", "Abaixo de 0,5%."],
                ["Pool Postgres", "Abaixo de 70%."],
                ["CPU Supabase", "Abaixo de 70% no pico."],
            ], [0.35, 0.65]),
            ("h2", "8. Migrações e ambientes"),
            ("bullets", [
                "Migrações versionadas em supabase/migrations, aplicadas por ordem.",
                "Nunca alterar dados de produção sem backup e transação.",
                "Separar desenvolvimento, staging e produção.",
                "Testar RLS e RPCs com utilizadores reais temporários.",
                "Registar a versão aplicada e o resultado dos testes.",
            ]),
            ("h2", "9. Observabilidade e backup"),
            ("bullets", [
                "Monitorizar latência, erros, 429, pool e CPU.",
                "Alertas para picos de levantamentos e falhas de pagamento.",
                "Backup automático diário e retenção conforme política.",
                "Teste de restauro trimestral com evidência.",
                "Registos de auditoria protegidos contra leitura direta indevida.",
            ]),
            ("h2", "10. Segurança e limites"),
            ("bullets", [
                "service_role e segredos nunca no frontend.",
                "CSP, HSTS, X-Frame-Options, Referrer-Policy e Permissions-Policy.",
                "Validação de URLs de vídeo no servidor.",
                "Limites e estados aplicados no servidor, não apenas na UI.",
                "Revisão de acessos e rotação de chaves.",
            ]),
            ("h2", "11. Runbook de incidentes"),
            ("numbered", [
                "Detetar e classificar o incidente.",
                "Conter o acesso ou a operação afetada.",
                "Preservar logs e evidências.",
                "Comunicar internamente e, se necessário, aos utilizadores.",
                "Corrigir, testar e repor o serviço.",
                "Registar causa, impacto e ação preventiva.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-07",
        "file": "TikTok_CashPay_07_Funcionamento_Cronograma_Gestao",
        "title": "Funcionamento Completo, Cronograma e Gestão da Plataforma",
        "subtitle": "Manual operacional para acompanhar o ciclo completo, do registo ao pagamento.",
        "summary": "Documento autónomo sobre o funcionamento da plataforma, o cronograma de validação e pagamento, a gestão diária, semanal e mensal, os controlos internos e os indicadores de operação.",
        "blocks": [
            ("h2", "1. Sumário executivo"),
            ("p", "A TikTok CashPay funciona como uma plataforma de publicidade com participação. O participante cria conta, conclui anúncios aprovados e recebe por conclusões validadas. A loja adere, publica anúncios e acompanha vendas. A equipa valida, reconcilia, paga e audita."),
            ("p", "O ciclo financeiro não termina no momento da atividade. As atividades são registadas, consolidadas e verificadas antes de o valor ficar disponível. O relatório de pagamentos aos utilizadores é de 5 dias; a declaração de manutenção é de 10 dias. O pagamento efetivo depende do método e da entidade financeira."),
            ("callout", "Regra operacional", "Nenhum valor é pago apenas porque aparece no ecrã. O pagamento exige saldo aprovado, KYC, conta de destino válida, limites e reconciliação."),
            ("h2", "2. Modelo operacional em uma página"),
            ("table", ["Etapa", "Quem faz", "Resultado"], [
                ["Registo", "Participante", "Conta criada e sessão iniciada."],
                ["KYC", "Participante e equipa", "Identidade verificada ou pedido de correção."],
                ["Atividade", "Participante", "Visualizações e conclusões registadas."],
                ["Publicação", "Loja e moderação", "Anúncio aprovado, ativo e elegível."],
                ["Distribuição", "Plataforma", "Anúncio servido com frequência e limite."],
                ["Validação", "Plataforma e parceiros", "Dados consolidados e reconciliados."],
                ["Aprovação", "Financeiro", "Valor disponível para levantamento."],
                ["Pagamento", "Financeiro e entidade", "Transferência e comprovativo."],
                ["Auditoria", "Administração", "Registo, evidência e melhoria."],
            ], [0.2, 0.3, 0.5]),
            ("h2", "3. Participantes e responsabilidades"),
            ("table", ["Participante", "Responsabilidade principal", "Limite de atuação"], [
                ["Participante", "Cumprir termos, concluir atividades e manter dados corretos.", "Não aprova pagamentos nem altera regras."],
                ["Loja", "Pagar a assinatura, publicar conteúdo lícito e cumprir obrigações.", "Não acede a outra loja nem à moderação."],
                ["Moderação", "Rever anúncios, vídeos e conteúdo.", "Não decide finanças."],
                ["Financeiro", "Confirmar pagamentos, reconciliar e pagar.", "Não modera conteúdo nem gere acessos."],
                ["Suporte", "Ajudar e encaminhar.", "Não aprova dinheiro."],
                ["Administração", "Definir regras, supervisionar e responder pela operação.", "Deve respeitar segregação e auditoria."],
                ["Parceiros", "Executar transferências e fornecer confirmações.", "Respondem apenas pelo serviço que prestam."],
            ], [0.18, 0.5, 0.32]),
            ("h2", "4. Fluxo completo do participante"),
            ("numbered", [
                "Registo: email, palavra-passe, país, moeda e aceitação dos termos.",
                "KYC: documento, titular e prova de residência quando solicitada; decisão registada.",
                "Descoberta: feed, marketplace e campanhas elegíveis.",
                "Visualização: sessão válida, tempo mínimo e conclusão registada.",
                "Validação: evento analisado; duplicações e automação excluídas.",
                "Carteira: saldo pendente, aprovado, reservado e pago.",
                "Levantamento: pedido dentro dos limites e com conta válida.",
                "Pagamento: aprovação financeira, transferência e comprovativo.",
                "Pós-pagamento: conciliação, suporte e histórico.",
            ]),
            ("h2", "5. Fluxo completo da loja"),
            ("numbered", [
                "Criação da loja com identidade pública e dados exigidos.",
                "Escolha do plano semestral e obtenção da conta de destino.",
                "Transferência, referência e comprovativo.",
                "Confirmação administrativa e ativação.",
                "Criação de anúncio em rascunho e submissão.",
                "Moderação: aprovação, pedido de alteração ou rejeição.",
                "Ativação e distribuição dentro do limite.",
                "Vendas, pagamentos, recebimentos e obrigações.",
                "Renovação semestral e revisão de qualidade.",
            ]),
            ("h2", "6. Fluxo completo do anunciante externo"),
            ("numbered", [
                "Pedido através do portal de publicidade.",
                "Definição de campanha, país, orçamento e criativo.",
                "Pagamento e envio de comprovativo.",
                "Revisão administrativa e confirmação.",
                "Aprovação, distribuição e acompanhamento.",
                "Relatório final e reconciliação.",
            ]),
            ("h2", "7. Distribuição e qualidade"),
            ("p", "A distribuição escolhe anúncios aprovados, ativos e elegíveis. O motor controla frequência por espectador, limite diário por loja, prioridade por qualidade e quota de inventário próprio. A qualidade é alimentada por impressões, conclusões, abandonos e reclamações."),
            ("table", ["Controlo", "Efeito"], [
                ["Estado do anúncio", "Só aprovado e ativo entra na distribuição."],
                ["Assinatura da loja", "Loja inativa ou sem plano não distribui."],
                ["Frequência", "Evita repetição excessiva para o mesmo espectador."],
                ["Limite diário", "Protege a experiência e o orçamento."],
                ["Qualidade", "Ajusta prioridade e pode exigir revisão."],
                ["Quota própria", "Reserva parte do inventário para campanhas da plataforma."],
            ], [0.32, 0.68]),
            ("h2", "8. Validação financeira e ciclo de pagamento"),
            ("p", "O ciclo começa no registo da atividade e termina na conciliação do pagamento. Os dias são operacionais e podem ser afetados por fins de semana, feriados, parceiros e verificações adicionais."),
            ("table", ["Marco", "O que acontece", "Saída"], [
                ["D0", "Atividade registada e organizada.", "Eventos pendentes."],
                ["D1–D4", "Acompanhamento, qualidade e sinais de fraude.", "Casos sinalizados."],
                ["D5", "Loja paga aos utilizadores por mobile e submete o relatório de pagamentos.", "Relatório submetido."],
                ["D5–D6", "Admin valida o relatório e reconcilia os comprovativos.", "Relatório aprovado ou corrigido."],
                ["D10", "Fecha o ciclo de declaração de 10 dias; taxa de 15% e Certificado de Manutenção.", "Certificado e bónus de 18%."],
                ["D+1", "Confirmação e conciliação.", "Comprovativo e registo."],
            ], [0.12, 0.58, 0.3]),
            ("callout", "Prazos", "O relatório de pagamentos é de 5 dias e a declaração é de 10 dias. São prazos operacionais, não uma garantia de liquidação numa data exata. Operações com verificação adicional podem permanecer pendentes até resolução."),
            ("h2", "9. Levantamentos e limites"),
            ("p", "O levantamento exige saldo aprovado e disponível, conta de destino válida, requisitos de identificação, respeito pelos limites e ausência de operações pendentes que impeçam o processamento."),
            ("table", ["Limite", "Referência"], [
                ["Mínimo", "£2"],
                ["Máximo por operação", "£85"],
                ["Limite diário", "£85"],
                ["Limite mensal", "£425"],
                ["Frequência normal", "uma solicitação a cada 24 horas"],
            ], [0.5, 0.5]),
            ("p", "Os limites podem ser ajustados por país, método de pagamento, condições dos parceiros e requisitos de segurança. Operações acima do limite podem exigir análise adicional ou autorização específica."),
            ("h2", "10. Cronograma operacional"),
            ("table", ["Periodicidade", "Atividades", "Responsável", "Evidência"], [
                ["Diário", "Fila de adesões, anúncios, KYC, levantamentos e alertas.", "Operação", "Registo de fila e decisões."],
                ["Diário", "Confirmação de pagamentos e reconciliação de referências.", "Financeiro", "Extrato e comprovativos."],
                ["Diário", "Monitorização de erros, latência, 429 e pool.", "Tecnologia", "Dashboard e alertas."],
                ["Semanal", "Qualidade, reclamações, contas sob vigilância e reserva.", "Operação e risco", "Relatório semanal."],
                ["Semanal", "Reunião de operação e revisão de incidentes.", "Administração", "Ata e ações."],
                ["Mensal", "Fecho financeiro, margem, obrigações e runway.", "Financeiro", "Relatório mensal."],
                ["Mensal", "Revisão de acessos e permissões.", "Administração", "Lista assinada."],
                ["Semestral", "Renovação de lojas e revisão de planos.", "Operação", "Renovações e comprovativos."],
                ["Trimestral", "Teste de restauro e revisão de segurança.", "Tecnologia", "Relatório de teste."],
                ["Anual", "Auditoria externa e revisão legal.", "Administração", "Pacote de auditoria."],
            ], [0.18, 0.38, 0.18, 0.26]),
            ("h2", "11. Gestão da plataforma"),
            ("p", "A gestão combina rotina, indicadores e decisão registada. Nenhuma área deve funcionar isolada: moderação, finanças, suporte e tecnologia partilham os mesmos estados e a mesma verdade operacional."),
            ("h3", "Reuniões"),
            ("bullets", [
                "Daily de 15 minutos: filas, incidentes e bloqueios.",
                "Semanal de operação: qualidade, pagamentos, risco e capacidade.",
                "Mensal de gestão: receita, margem, reserva, runway e metas.",
                "Trimestral de segurança: acessos, vulnerabilidades, backups e fornecedores.",
                "Semestral de produto: planos, preços, política e documentação.",
            ]),
            ("h3", "Decisões"),
            ("bullets", [
                "Alterações de preço, câmbio ou limite exigem justificação e registo.",
                "Suspensões exigem motivo, prazo e possibilidade de revisão.",
                "Pagamentos exigem evidência e segregação de funções.",
                "Incidentes críticos exigem comunicação e ação corretiva.",
            ]),
            ("h2", "12. Controlos internos e auditoria"),
            ("table", ["Controlo", "Objetivo"], [
                ["Segregação de funções", "Evitar que a mesma pessoa aprove e pague."],
                ["Dupla confirmação", "Reduzir erro em operações financeiras relevantes."],
                ["Limites por operação", "Conter exposição e fraude."],
                ["Auditoria de decisões", "Reconstruir autoria, motivo e estado."],
                ["Reconciliação diária", "Detetar divergências cedo."],
                ["Revisão de acessos", "Retirar privilégios desnecessários."],
                ["Teste de restauro", "Garantir recuperação de dados."],
            ], [0.35, 0.65]),
            ("h2", "13. Gestão de risco e incidentes"),
            ("table", ["Severidade", "Exemplo", "Resposta"], [
                ["SEV1", "Perda de dados, acesso indevido ou pagamento em massa.", "Resposta imediata, contenção e comunicação."],
                ["SEV2", "Falha de pagamentos, distribuição ou login.", "Resposta em até 1 hora."],
                ["SEV3", "Erro localizado, atraso de fila ou conteúdo.", "Resposta no mesmo dia."],
                ["SEV4", "Dúvida operacional ou melhoria.", "Tratar no ciclo normal."],
            ], [0.14, 0.5, 0.36]),
            ("bullets", [
                "Registar o incidente com hora, impacto e responsável.",
                "Conter antes de corrigir.",
                "Preservar logs e evidências.",
                "Comunicar com linguagem clara e sem especulação.",
                "Rever a causa e criar ação preventiva.",
            ]),
            ("h2", "14. Indicadores e metas"),
            ("table", ["Indicador", "Meta operacional"], [
                ["Adesões tratadas em 24h", "≥ 95%"],
                ["Anúncios moderados em 24h", "≥ 95%"],
                ["KYC decidido em 24h", "≥ 95%"],
                ["Relatórios de pagamentos submetidos no prazo de 5 dias", "≥ 95%"],
                ["Disponibilidade do site", "≥ 99,5%"],
                ["p95 da distribuição", "< 100 ms"],
                ["Erros 5xx", "< 0,5%"],
                ["Reclamações resolvidas em 5 dias", "≥ 90%"],
            ], [0.55, 0.45]),
            ("h2", "15. Capacidade e escalabilidade"),
            ("p", "A capacidade deve ser revista antes de campanhas grandes. Os testes de carga, o pool de base de dados, os índices da distribuição e a CDN devem ser verificados. Se uma loja concentrar tráfego, o contador diário pode ser separado em faixas."),
            ("bullets", [
                "Testar p95 e p99 com carga realista.",
                "Monitorizar pool e CPU antes de aumentar tráfego.",
                "Manter CDN à frente do frontend.",
                "Definir alertas para 429, 5xx e saturação.",
                "Rever limites por loja e por campanha.",
            ]),
            ("h2", "16. Comunicação e suporte"),
            ("p", "O suporte deve explicar o estado real, sem prometer datas que não controla. As respostas devem indicar o próximo passo, o prazo estimado e o canal de acompanhamento. Casos financeiros são encaminhados para o financeiro; casos de conteúdo para moderação."),
            ("table", ["Canal", "Uso"], [
                ["Centro de ajuda", "Regras, prazos, limites e perguntas frequentes."],
                ["Email oficial", "Casos individuais e documentação."],
                ["Suporte na conta", "Estado de compras, KYC e levantamentos."],
                ["Comunicação de incidente", "Aviso temporário e recuperação."],
            ], [0.3, 0.7]),
            ("h2", "17. Continuidade e contingência"),
            ("bullets", [
                "Backup diário e teste de restauro trimestral.",
                "Plano de comunicação se o site ou a app falharem.",
                "Registo manual temporário de operações críticas.",
                "Reconciliação obrigatória após regresso ao normal.",
                "Responsáveis alternativos para finanças, moderação e tecnologia.",
                "Documentação acessível fora do ambiente principal.",
            ]),
            ("h2", "18. Checklist de arranque"),
            ("bullets", [
                "Termos, privacidade e política de pagamentos publicados.",
                "Contas de equipa com MFA e papéis definidos.",
                "Contas de destino e reserva configuradas.",
                "Planos, pacotes, câmbios e limites revistos.",
                "Fluxo de KYC, moderação e levantamentos testado.",
                "Monitorização, alertas e backups ativos.",
                "Suporte e escalonamento comunicados.",
                "Documentação e evidências arquivadas.",
            ]),
            ("h2", "19. Glossário"),
            ("table", ["Termo", "Significado"], [
                ["ARTM", "Mecanismo de recolha, organização e reconciliação de dados usado no ciclo de validação."],
                ["KYC", "Verificação de identidade do utilizador."],
                ["KPI", "Indicador-chave de desempenho."],
                ["SLA", "Compromisso de nível de serviço."],
                ["Reserva", "Fundos separados para pagar levantamentos aprovados."],
                ["Runway", "Tempo estimado de operação com a reserva disponível."],
                ["Saldo aprovado", "Valor validado e elegível para levantamento."],
                ["Saldo pendente", "Valor registado, ainda sem validação concluída."],
            ], [0.22, 0.78]),
            ("h2", "20. Anexos"),
            ("bullets", [
                "DOC-03 — Especificação Funcional: perfis, jornadas e critérios de aceitação.",
                "DOC-05 — Painel Administrativo: módulos e rotinas.",
                "DOC-06 — Arquitetura Supabase: dados, RLS e operação.",
                "DOC-08 — Política de Validação, Pagamentos e Levantamentos.",
            ]),
        ],
    }
)

DOCS.append(
    {
        "code": "DOC-08",
        "file": "TikTok_CashPay_08_Politica_Validacao_Pagamentos_Levantamentos",
        "title": "Política de Validação, Pagamentos e Levantamentos",
        "subtitle": "Regras publicadas para validação, processamento e disponibilização de valores.",
        "summary": "Documento oficial da política de validação, pagamentos e levantamentos da TikTok CashPay, com prazos, limites, condições e estados.",
        "blocks": [
            ("h2", "1. O nosso compromisso com a transparência"),
            ("p", "Na TikTok CashPay, a confiança, a integridade das operações e a segurança dos participantes são prioridades."),
            ("p", "Por esse motivo, os pagamentos não são processados imediatamente após a realização de uma atividade. A plataforma separa dois ciclos: o relatório de pagamentos aos utilizadores, de 5 dias, e a declaração de manutenção, de 10 dias."),
            ("p", "Este procedimento permite verificar os registos de atividade, confirmar as visualizações qualificadas e conciliar as operações financeiras relacionadas com as campanhas e os serviços disponibilizados."),
            ("h2", "2. Como funciona o ciclo de pagamento?"),
            ("h3", "Primeiros dias — Registo e acompanhamento"),
            ("p", "Durante o período inicial, o sistema regista e organiza as atividades realizadas, incluindo visualizações, conclusões de anúncios, operações elegíveis e movimentos associados às campanhas."),
            ("h3", "5.º dia — Pagamento aos utilizadores e relatório"),
            ("p", "A loja paga aos utilizadores do seu país por mobile e entrega o relatório de pagamentos com os comprovativos. O admin valida e aprova o relatório."),
            ("p", "São reunidas informações sobre visualizações, atividades dos participantes e registos financeiros disponibilizados pelas entidades e pelos parceiros envolvidos nas operações."),
            ("h3", "Após a recolha — Validação e reconciliação"),
            ("p", "Os dados recolhidos passam por verificações destinadas a identificar duplicações, inconsistências, atividades não elegíveis e divergências entre os registos de atividade e os movimentos financeiros."),
            ("p", "Quando aplicável, são considerados os dados de confirmação disponibilizados pelas entidades participantes no processamento das transações."),
            ("h3", "10.º dia — Declaração, certificado e bónus"),
            ("p", "No ciclo de 10 dias, a taxa de manutenção/declaração de 15% é calculada sobre o total aprovado. Depois da confirmação, é emitido o Certificado de Manutenção e aplicado o bónus de 18% de capacidade de anúncios durante 10 dias."),
            ("p", "Os prazos de 5 e 10 dias são operacionais, não uma garantia de liquidação numa data exata. A disponibilização efetiva também depende dos prazos do método de pagamento e da entidade financeira responsável pela operação."),
            ("p", "Caso seja necessária uma verificação adicional, determinadas operações poderão permanecer pendentes até à sua resolução, sendo o utilizador informado sobre o respetivo estado."),
            ("h2", "3. Participação de entidades e conformidade"),
            ("p", "A TikTok CashPay utiliza uma estrutura de processamento que pode envolver diferentes entidades, prestadores de serviços e parceiros financeiros, conforme o país, o método de pagamento e a natureza da operação."),
            ("p", "O mecanismo ARTM permite organizar e consolidar os dados necessários à análise das atividades e à reconciliação dos movimentos associados às transações."),
            ("p", "Os procedimentos são definidos tendo em consideração os requisitos aplicáveis aos serviços utilizados em cada mercado, incluindo as obrigações legais e operacionais relevantes."),
            ("p", "A existência de diferentes entidades envolvidas não significa que todas aprovem individualmente cada pagamento. As verificações dependem das responsabilidades e dos serviços efetivamente prestados por cada participante."),
            ("h2", "4. Limites de levantamento"),
            ("p", "Para assegurar uma gestão organizada dos pagamentos e permitir o acompanhamento adequado das operações, a TikTok CashPay estabelece os seguintes limites gerais de referência:"),
            ("table", ["Limite", "Valor"], [
                ["Levantamento mínimo", "£2"],
                ["Limite máximo por operação", "£85"],
                ["Limite diário", "£85"],
                ["Limite mensal", "£425"],
                ["Frequência normal", "uma solicitação a cada 24 horas"],
            ], [0.55, 0.45]),
            ("p", "Os limites podem estar sujeitos a ajustes de acordo com o país, o método de pagamento, as condições operacionais dos parceiros e os requisitos de segurança aplicáveis."),
            ("p", "Operações que ultrapassem os limites estabelecidos poderão exigir análise adicional ou autorização específica."),
            ("h2", "5. Condições para solicitar um levantamento"),
            ("p", "Para solicitar um levantamento, o utilizador deverá:"),
            ("bullets", [
                "Possuir saldo aprovado e disponível.",
                "Ter uma conta de destino válida.",
                "Cumprir os requisitos de identificação aplicáveis.",
                "Respeitar os limites de levantamento.",
                "Não possuir operações pendentes de verificação que impeçam o processamento.",
            ]),
            ("p", "Os valores ainda em validação não são considerados disponíveis para levantamento."),
            ("h2", "6. Estados dos valores e das operações"),
            ("p", "A TikTok CashPay distingue os seguintes estados:"),
            ("table", ["Estado", "Significado"], [
                ["Pendente", "valor registado, ainda sem validação concluída."],
                ["Em validação", "atividade ou operação em análise."],
                ["Aprovado", "valor validado e autorizado para levantamento."],
                ["Em pagamento", "ordem de pagamento encaminhada para processamento."],
                ["Pago", "operação com confirmação de pagamento."],
                ["Suspenso", "operação temporariamente retida para verificação adicional."],
                ["Rejeitado", "operação não aprovada, com indicação do motivo sempre que possível."],
            ], [0.22, 0.78]),
            ("h2", "7. Verificações adicionais e proteção das operações"),
            ("p", "A TikTok CashPay reserva-se o direito de submeter determinadas operações a verificações adicionais quando forem identificadas divergências, padrões de atividade anormais ou requisitos de conformidade que justifiquem uma análise mais aprofundada."),
            ("p", "Estas verificações destinam-se a proteger os participantes, os anunciantes, os parceiros e a integridade financeira da plataforma."),
            ("p", "Quando uma operação não puder ser concluída dentro do prazo estimado devido a uma verificação adicional ou a uma ocorrência externa, o respetivo estado deverá ser atualizado e o utilizador deverá receber informação adequada."),
            ("h2", "8. O nosso compromisso"),
            ("p", "A TikTok CashPay procura manter um processo de pagamentos estruturado, rastreável e transparente."),
            ("p", "O período de processamento não representa uma cobrança adicional nem uma redução automática das recompensas. É uma etapa operacional destinada a confirmar os valores elegíveis antes da sua disponibilização."),
            ("p", "Na TikTok CashPay, cada pagamento deve ter um registo, cada valor deve ter uma origem identificável e cada operação deve seguir critérios claros de validação e processamento."),
            ("h2", "Controlo do documento"),
            ("table", ["Campo", "Valor"], [
                ["Código", "DOC-08"],
                ["Versão", "1.0"],
                ["Edição", "Dezembro de 2026"],
                ["Idioma", "Português (pt-PT)"],
                ["Classificação", "Documento operacional e informativo"],
                ["Revisão", "Sempre que mudem prazos, limites, parceiros ou requisitos legais."],
            ], [0.3, 0.7]),
        ],
    }
)


def doc_control_table(doc: dict) -> LongTable:
    return table(
        ["Campo", "Valor"],
        [
            ["Documento", doc["title"]],
            ["Código", doc["code"]],
            ["Versão", "1.0"],
            ["Edição", "Dezembro de 2026"],
            ["Idioma", "Português (pt-PT)"],
            ["Classificação", "Documento operacional"],
        ],
        [0.3, 0.7],
    )


def cover_story(doc: dict, combined: bool = False) -> list:
    title_style = "cover_title_long" if len(doc["title"]) > 38 else "cover_title"
    story: list = [Spacer(1, 58)]
    story.append(p("TIKTOK CASHPAY", "cover_brand"))
    story.append(Spacer(1, 6))
    story.append(p("DOCUMENTAÇÃO OFICIAL", "cover_kicker"))
    story.append(Spacer(1, 22))
    story.append(p(doc["title"], title_style))
    story.append(Spacer(1, 12))
    story.append(p(doc["subtitle"], "cover_sub"))
    story.append(Spacer(1, 20))
    story.append(p(doc["summary"], "cover_summary"))
    story.append(Spacer(1, 70))
    story.append(p(f"Código: {doc['code']}" + (" · Documento consolidado" if combined else ""), "cover_meta"))
    story.append(p("Edição de dezembro de 2026 · Versão 1.0", "cover_meta"))
    story.append(p("Documento de operação, parceiros e equipa.", "cover_meta"))
    story.append(PageBreak())
    return story


def first_page(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(BLACK)
    canvas.rect(0, 0, A4[0], A4[1], fill=1, stroke=0)
    canvas.setFillColor(PINK)
    canvas.rect(0, 0, 9, A4[1], fill=1, stroke=0)
    canvas.setFillColor(CYAN)
    canvas.rect(9, 0, 3, A4[1], fill=1, stroke=0)
    canvas.setFillColor(colors.HexColor("#18181b"))
    canvas.circle(A4[0] - 60, A4[1] - 80, 46, fill=1, stroke=0)
    canvas.setFillColor(PINK)
    canvas.circle(A4[0] - 60, A4[1] - 80, 18, fill=1, stroke=0)
    canvas.restoreState()


def later_pages(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.5)
    canvas.line(2 * cm, A4[1] - 1.35 * cm, A4[0] - 2 * cm, A4[1] - 1.35 * cm)
    canvas.setFont("DejaVu", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(2 * cm, A4[1] - 1.1 * cm, "TikTok CashPay · Documentação oficial")
    canvas.drawRightString(A4[0] - 2 * cm, A4[1] - 1.1 * cm, getattr(doc, "doc_title", ""))
    canvas.line(2 * cm, 1.35 * cm, A4[0] - 2 * cm, 1.35 * cm)
    canvas.setFont("DejaVu", 7.5)
    canvas.drawString(2 * cm, 1.05 * cm, getattr(doc, "doc_code", "DOC"))
    canvas.drawRightString(A4[0] - 2 * cm, 1.05 * cm, f"Página {canvas.getPageNumber()}")
    canvas.restoreState()


def build_pdf(doc: dict, path: Path, combined: bool = False) -> None:
    pdf = SimpleDocTemplate(
        str(path),
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
        title=f"TikTok CashPay — {doc['title']}",
        author="TikTok CashPay",
        subject=doc["summary"],
    )
    pdf.doc_title = doc["title"]
    pdf.doc_code = doc["code"]
    story = cover_story(doc, combined)
    # A capa usa a página 1; o cabeçalho/rodapé normal começa depois.
    story.append(p("Ficha do documento", "h2"))
    story.append(doc_control_table(doc))
    story.append(Spacer(1, 10))
    story.append(p("Conteúdo", "h2"))
    for block in doc["blocks"]:
        if block[0] == "h2":
            story.append(p(block[1], "toc"))
    story.append(PageBreak())
    story.extend(render(doc["blocks"]))
    pdf.build(story, onFirstPage=first_page, onLaterPages=later_pages)
    print(f"PDF: {path.name} ({path.stat().st_size / 1024:.1f} KB)")


def write_txt(doc: dict, path: Path, combined: bool = False) -> None:
    lines = [
        "TIKTOK CASHPAY",
        "DOCUMENTAÇÃO OFICIAL",
        "",
        doc["title"],
        "=" * len(doc["title"]),
        "",
        doc["subtitle"],
        "",
        doc["summary"],
        "",
        f"Código: {doc['code']}",
        "Edição: dezembro de 2026 · Versão 1.0",
        "Idioma: Português (pt-PT)",
        "Classificação: documento operacional",
        "",
    ]
    if combined:
        lines.append("Documento consolidado.")
        lines.append("")
    lines.extend(txt_blocks(doc["blocks"]))
    path.write_text("\n".join(lines).strip() + "\n", encoding="utf-8")
    print(f"TXT: {path.name} ({path.stat().st_size / 1024:.1f} KB)")


def main() -> None:
    for doc in DOCS:
        build_pdf(doc, OUT / f"{doc['file']}.pdf")
        write_txt(doc, OUT / f"{doc['file']}.txt")

    combined = {
        "code": "DOC-00",
        "file": "TikTok_CashPay_Documentacao_Completa",
        "title": "Documentação Completa TikTok CashPay",
        "subtitle": "Os oito documentos oficiais reunidos num único volume.",
        "summary": "Volume consolidado com apresentação institucional, modelo de negócio, especificação funcional, experiência, painel administrativo, arquitetura, funcionamento/cronograma/gestão e política de pagamentos.",
        "blocks": [],
    }
    for doc in DOCS:
        combined["blocks"].extend(
            [
                ("pagebreak",),
                ("h2", f"{doc['code']} — {doc['title']}"),
                ("p", doc["subtitle"]),
                ("p", doc["summary"]),
                *doc["blocks"],
            ]
        )
    build_pdf(combined, OUT / f"{combined['file']}.pdf", combined=True)
    write_txt(combined, OUT / f"{combined['file']}.txt", combined=True)

    hashes = []
    for path in sorted(OUT.glob("*.pdf")) + sorted(OUT.glob("*.txt")):
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        hashes.append(f"{digest}  {path.name}")
    (OUT / "SHA256SUMS_DOCUMENTOS.txt").write_text("\n".join(hashes) + "\n", encoding="utf-8")

    readme = [
        "TikTok CashPay — Documentos oficiais",
        "====================================",
        "",
        "Este pacote contém os documentos em PDF e TXT:",
        "",
        "DOC-01 — Apresentação Institucional",
        "DOC-02 — Modelo de Negócio",
        "DOC-03 — Especificação Funcional",
        "DOC-04 — Experiência e Interfaces",
        "DOC-05 — Painel Administrativo",
        "DOC-06 — Arquitetura Supabase",
        "DOC-07 — Funcionamento Completo, Cronograma e Gestão da Plataforma",
        "DOC-08 — Política de Validação, Pagamentos e Levantamentos",
        "",
        "Inclui ainda o volume consolidado TikTok_CashPay_Documentacao_Completa.pdf.",
        "",
        "Todos os documentos usam a designação TikTok CashPay.",
        "SHA256SUMS_DOCUMENTOS.txt contém os hashes de todos os ficheiros.",
        "",
        "Nota de versão — 2026-12-22",
        "---------------------------",
        "Documentos alinhados com o modelo operacional em produção:",
        "- relatório de pagamentos aos utilizadores a cada 5 dias;",
        "- taxa de manutenção/declaração de 15% por ciclo de 10 dias;",
        "- Certificado de Manutenção obrigatório para comprar e manter anúncios;",
        "- bónus de +18% de capacidade de anúncios durante 10 dias;",
        "- máximo de 2 pacotes ativos por utilizador e bloqueio de 30 dias do mesmo pacote.",
    ]
    readme_path = OUT / "LEIA-ME_DOCUMENTOS.txt"
    readme_path.write_text("\n".join(readme) + "\n", encoding="utf-8")
    print(f"Documentos gerados em {OUT}")


if __name__ == "__main__":
    main()

