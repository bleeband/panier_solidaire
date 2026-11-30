from __future__ import annotations

import html
import os
import re
import shutil
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    KeepTogether,
    Image as RLImage,
    LongTable,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from pypdf import PdfReader
import pymupdf


ROOT = Path(__file__).resolve().parents[2]
CONTRACT = ROOT / "docs" / "contrat.md"
REQUEST_QC = ROOT / "docs" / "subventions" / "demande-quebec-transformation-numerique.md"
REQUEST_CA = ROOT / "docs" / "subventions" / "demande-canada-innovation-benevole.md"
LOGO = ROOT / "docs" / "assets" / "logo-pentabyte.jpg"
OUTPUT_DIR = ROOT / "output" / "pdf"
OUTPUT = OUTPUT_DIR / "contrat-et-demandes-subventions-fictives.pdf"
RENDER_DIR = ROOT / "tmp" / "pdfs" / "rendered"

NAVY = colors.HexColor("#17365D")
BLUE = colors.HexColor("#DCE6F1")
PALE_BLUE = colors.HexColor("#EEF4FA")
LIGHT_GRAY = colors.HexColor("#D9D9D9")
PALE_GRAY = colors.HexColor("#F5F5F5")
RED = colors.HexColor("#A61B1B")
TEXT = colors.HexColor("#202020")


def normalize(text: str) -> str:
    replacements = {
        "\u2011": "-",
        "\u2013": " - ",
        "\u2014": " - ",
        "\u00a0": " ",
        "\u202f": " ",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "…": "...",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    return text


def inline_markup(text: str) -> str:
    value = html.escape(normalize(text.strip()))
    value = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", value)
    value = re.sub(r"`(.+?)`", r"<font name='Courier'>\1</font>", value)
    value = re.sub(r"\*(.+?)\*", r"<i>\1</i>", value)
    return value


styles = getSampleStyleSheet()
styles.add(
    ParagraphStyle(
        name="CoverTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=23,
        leading=28,
        textColor=colors.black,
        alignment=TA_CENTER,
        spaceAfter=18,
    )
)
styles.add(
    ParagraphStyle(
        name="CoverSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=12,
        leading=16,
        textColor=NAVY,
        alignment=TA_CENTER,
        spaceAfter=12,
    )
)
styles.add(
    ParagraphStyle(
        name="H1Custom",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=18,
        textColor=colors.black,
        spaceBefore=12,
        spaceAfter=7,
        keepWithNext=True,
    )
)
styles.add(
    ParagraphStyle(
        name="H2Custom",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11.5,
        leading=14,
        textColor=colors.black,
        spaceBefore=9,
        spaceAfter=5,
        keepWithNext=True,
    )
)
styles.add(
    ParagraphStyle(
        name="BodyCustom",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=9.2,
        leading=12.2,
        textColor=TEXT,
        spaceAfter=6,
    )
)
styles.add(
    ParagraphStyle(
        name="SmallCustom",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=7.4,
        leading=9.2,
        textColor=TEXT,
    )
)
styles.add(
    ParagraphStyle(
        name="BulletCustom",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=9.0,
        leading=11.8,
        leftIndent=14,
        firstLineIndent=-8,
        bulletIndent=4,
        spaceAfter=3,
    )
)
styles.add(
    ParagraphStyle(
        name="WarningCustom",
        parent=styles["BodyText"],
        fontName="Helvetica-Bold",
        fontSize=8.4,
        leading=11,
        textColor=RED,
        alignment=TA_CENTER,
        spaceBefore=4,
        spaceAfter=9,
    )
)
styles.add(
    ParagraphStyle(
        name="QuoteCustom",
        parent=styles["BodyText"],
        fontName="Helvetica-Oblique",
        fontSize=8.7,
        leading=11.5,
        leftIndent=16,
        rightIndent=16,
        textColor=colors.HexColor("#404040"),
        spaceAfter=7,
    )
)


def paragraph(text: str, style: str = "BodyCustom") -> Paragraph:
    return Paragraph(inline_markup(text), styles[style])


def parse_table(lines: list[str], available_width: float) -> LongTable:
    raw_rows: list[list[str]] = []
    for line in lines:
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if all(re.fullmatch(r":?-{3,}:?", cell or "") for cell in cells):
            continue
        raw_rows.append(cells)
    col_count = max(len(row) for row in raw_rows)
    for row in raw_rows:
        row.extend([""] * (col_count - len(row)))

    lengths = []
    for col in range(col_count):
        score = max(5, min(36, max(len(normalize(row[col])) for row in raw_rows)))
        lengths.append(score)
    total = sum(lengths)
    widths = [available_width * score / total for score in lengths]

    font_size = 7.3 if col_count <= 4 else 6.4
    cell_style = ParagraphStyle(
        name=f"Cell{col_count}{font_size}",
        parent=styles["SmallCustom"],
        fontSize=font_size,
        leading=font_size + 2.0,
    )
    data = [[Paragraph(inline_markup(cell), cell_style) for cell in row] for row in raw_rows]
    table = LongTable(data, colWidths=widths, repeatRows=1, hAlign="LEFT", splitByRow=1)
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.4, LIGHT_GRAY),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    for row_idx in range(1, len(data)):
        bg = PALE_BLUE if row_idx % 2 else colors.white
        commands.append(("BACKGROUND", (0, row_idx), (-1, row_idx), bg))
    table.setStyle(TableStyle(commands))
    return table


def markdown_flowables(
    markdown: str,
    available_width: float,
    *,
    skip_first_title: bool = False,
    stop_heading: str | None = None,
    replace_text: dict[str, str] | None = None,
) -> list:
    lines = normalize(markdown).splitlines()
    flow: list = []
    paragraph_buffer: list[str] = []
    skipped_title = False

    def flush_paragraph() -> None:
        nonlocal paragraph_buffer
        if paragraph_buffer:
            flow.append(paragraph(" ".join(part.strip() for part in paragraph_buffer)))
            paragraph_buffer = []

    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        if replace_text:
            for old, new in replace_text.items():
                line = line.replace(old, new)
        if stop_heading and line.strip().startswith(stop_heading):
            flush_paragraph()
            break
        if not line.strip():
            flush_paragraph()
            i += 1
            continue
        if line.lstrip().startswith(("<p ", "</p>", "<img ")):
            flush_paragraph()
            i += 1
            continue
        if line.strip() == "---":
            flush_paragraph()
            flow.append(Spacer(1, 5))
            i += 1
            continue
        if line.startswith("|"):
            flush_paragraph()
            table_lines = []
            while i < len(lines) and lines[i].lstrip().startswith("|"):
                table_line = lines[i].rstrip()
                if replace_text:
                    for old, new in replace_text.items():
                        table_line = table_line.replace(old, new)
                table_lines.append(table_line)
                i += 1
            flow.append(parse_table(table_lines, available_width))
            flow.append(Spacer(1, 7))
            continue
        if line.startswith("### "):
            flush_paragraph()
            flow.append(paragraph(line[4:], "H2Custom"))
            i += 1
            continue
        if line.startswith("## "):
            flush_paragraph()
            flow.append(paragraph(line[3:], "H1Custom"))
            i += 1
            continue
        if line.startswith("# "):
            flush_paragraph()
            if skip_first_title and not skipped_title:
                skipped_title = True
            else:
                flow.append(paragraph(line[2:], "H1Custom"))
            i += 1
            continue
        if line.startswith("> "):
            flush_paragraph()
            value = line[2:].strip()
            style = "WarningCustom" if "FICTIF" in value.upper() or "VALEUR" in value.upper() else "QuoteCustom"
            flow.append(paragraph(value, style))
            i += 1
            continue
        bullet_match = re.match(r"^-\s+(.+)$", line)
        numbered_match = re.match(r"^(\d+)\.\s+(.+)$", line)
        check_match = re.match(r"^-\s+\[([ xX])\]\s+(.+)$", line)
        if check_match:
            flush_paragraph()
            mark = "[x]" if check_match.group(1).lower() == "x" else "[ ]"
            flow.append(Paragraph(f"{mark} {inline_markup(check_match.group(2))}", styles["BulletCustom"]))
            i += 1
            continue
        if bullet_match:
            flush_paragraph()
            flow.append(Paragraph(f"• {inline_markup(bullet_match.group(1))}", styles["BulletCustom"]))
            i += 1
            continue
        if numbered_match:
            flush_paragraph()
            flow.append(Paragraph(f"{numbered_match.group(1)}. {inline_markup(numbered_match.group(2))}", styles["BulletCustom"]))
            i += 1
            continue
        paragraph_buffer.append(line)
        i += 1
    flush_paragraph()
    return flow


def signature_block(title: str, left_name: str, left_role: str, right_name: str | None = None, right_role: str | None = None) -> list:
    rows = [[Paragraph(f"<b>{html.escape(title)}</b>", styles["BodyCustom"])]]
    if right_name:
        rows[0].append(Paragraph("<b>Signature de la seconde partie</b>", styles["BodyCustom"]))
    else:
        rows[0].append(Paragraph("<b>Validation dans Teams</b>", styles["BodyCustom"]))
    left = [
        Spacer(1, 34),
        paragraph("Signature : __________________________________", "SmallCustom"),
        paragraph(f"Nom : {left_name}", "SmallCustom"),
        paragraph(f"Fonction : {left_role}", "SmallCustom"),
        paragraph("Date : ______________________________________", "SmallCustom"),
    ]
    if right_name:
        right = [
            Spacer(1, 34),
            paragraph("Signature : __________________________________", "SmallCustom"),
            paragraph(f"Nom : {right_name}", "SmallCustom"),
            paragraph(f"Fonction : {right_role or ''}", "SmallCustom"),
            paragraph("Date : ______________________________________", "SmallCustom"),
        ]
    else:
        right = [
            Spacer(1, 14),
            paragraph("Date et heure : ______________________________", "SmallCustom"),
            paragraph("Lien du message Teams :", "SmallCustom"),
            Spacer(1, 20),
            paragraph("____________________________________________", "SmallCustom"),
        ]
    cells = [[rows[0][0], rows[0][1]], [left, right]]
    table = Table(cells, colWidths=[3.25 * inch, 3.25 * inch], hAlign="CENTER")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), BLUE),
                ("GRID", (0, 0), (-1, -1), 0.6, LIGHT_GRAY),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return [Spacer(1, 10), KeepTogether([paragraph(title, "H1Custom"), table])]


def draw_page(canvas, doc):
    canvas.saveState()
    width, height = LETTER
    canvas.setFont("Helvetica-Bold", 7.2)
    canvas.setFillColor(RED)
    canvas.drawCentredString(width / 2, height - 22, "SPECIMEN PEDAGOGIQUE FICTIF - AUCUNE VALEUR JURIDIQUE OU FINANCIERE")
    canvas.setStrokeColor(LIGHT_GRAY)
    canvas.setLineWidth(0.4)
    canvas.line(doc.leftMargin, height - 28, width - doc.rightMargin, height - 28)
    canvas.setFillColor(colors.HexColor("#505050"))
    canvas.setFont("Helvetica", 7.5)
    canvas.drawString(doc.leftMargin, 22, "Contrat F-PB-2026-01 - version 1.1")
    canvas.drawRightString(width - doc.rightMargin, 22, f"Page {doc.page}")
    canvas.restoreState()


def build_pdf():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    if RENDER_DIR.exists():
        shutil.rmtree(RENDER_DIR)
    RENDER_DIR.mkdir(parents=True, exist_ok=True)

    doc = SimpleDocTemplate(
        str(OUTPUT),
        pagesize=LETTER,
        rightMargin=0.62 * inch,
        leftMargin=0.62 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
        title="Contrat de services et demandes de subvention fictives",
        author="Pentabyte",
        subject="Document pédagogique fictif",
    )
    available_width = LETTER[0] - doc.leftMargin - doc.rightMargin
    story: list = []

    story.append(Spacer(1, 0.12 * inch))
    logo = RLImage(str(LOGO), width=1.65 * inch, height=1.65 * inch)
    logo.hAlign = "CENTER"
    story.append(logo)
    story.append(Spacer(1, 0.12 * inch))
    story.append(paragraph("Contrat de services et demandes de subvention fictives", "CoverTitle"))
    story.append(paragraph("Pentabyte et Le Panier solidaire", "CoverSubtitle"))
    story.append(Spacer(1, 0.12 * inch))
    story.append(
        paragraph(
            "SPECIMEN PEDAGOGIQUE FICTIF - AUCUNE VALEUR JURIDIQUE, ADMINISTRATIVE OU FINANCIERE - NE PAS SOUMETTRE",
            "WarningCustom",
        )
    )
    cover_data = [
        ["Numéro", "F-PB-2026-01"],
        ["Version", "1.1"],
        ["Date proposée", "16 novembre 2026"],
        ["Prix proposé", "18 000 $ avant taxes"],
        ["Financement fictif", "20 000 $"],
    ]
    cover_table = Table(
        [[Paragraph(f"<b>{html.escape(a)}</b>", styles["BodyCustom"]), paragraph(b)] for a, b in cover_data],
        colWidths=[1.75 * inch, 4.65 * inch],
        hAlign="CENTER",
    )
    cover_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, LIGHT_GRAY),
                ("BACKGROUND", (0, 0), (0, -1), BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(cover_table)
    story.append(Spacer(1, 0.35 * inch))
    story.append(paragraph("Contenu du dossier", "H1Custom"))
    for item in (
        "Contrat de services",
        "Annexe A - Demande québécoise fictive de 12 000 $",
        "Annexe B - Demande canadienne fictive de 8 000 $",
    ):
        story.append(Paragraph(f"• {inline_markup(item)}", styles["BulletCustom"]))
    story.append(Spacer(1, 0.45 * inch))
    story.append(
        paragraph(
            "Les programmes, numéros de dossier et montants sont inventés pour un exercice pédagogique. Ce PDF ne constitue pas une demande réelle, une décision gouvernementale ni une preuve de fonds.",
            "QuoteCustom",
        )
    )
    story.append(PageBreak())

    story.append(paragraph("Contrat de services", "CoverTitle"))
    contract_text = CONTRACT.read_text(encoding="utf-8")
    story.extend(
        markdown_flowables(
            contract_text,
            available_width,
            skip_first_title=True,
            stop_heading="## Annexe A",
            replace_text={"à l'annexe A": "dans le dossier interne de négociation"},
        )
    )
    story.extend(
        signature_block(
            "Signatures manuscrites du contrat",
            "Eva Bessette",
            "Chargée de compte, Pentabyte",
            "Robert Ouellet",
            "Directeur général, Le Panier solidaire",
        )
    )

    story.append(PageBreak())
    story.append(paragraph("Annexe A", "CoverTitle"))
    story.append(paragraph("Demande québécoise fictive de 12 000 $", "CoverSubtitle"))
    request_qc = REQUEST_QC.read_text(encoding="utf-8")
    story.extend(
        markdown_flowables(
            request_qc,
            available_width,
            skip_first_title=True,
            stop_heading="## Signature du client",
        )
    )
    story.extend(
        signature_block(
            "Autorisation de la demande québécoise fictive",
            "Robert Ouellet",
            "Directeur général, Le Panier solidaire",
        )
    )

    story.append(PageBreak())
    story.append(paragraph("Annexe B", "CoverTitle"))
    story.append(paragraph("Demande canadienne fictive de 8 000 $", "CoverSubtitle"))
    request_ca = REQUEST_CA.read_text(encoding="utf-8")
    story.extend(
        markdown_flowables(
            request_ca,
            available_width,
            skip_first_title=True,
            stop_heading="## Signature du client",
        )
    )
    story.extend(
        signature_block(
            "Autorisation de la demande canadienne fictive",
            "Robert Ouellet",
            "Directeur général, Le Panier solidaire",
        )
    )

    doc.build(story, onFirstPage=draw_page, onLaterPages=draw_page)

    reader = PdfReader(str(OUTPUT))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    required = [
        "Contrat de services",
        "Signatures manuscrites du contrat",
        "Annexe A",
        "Demande québécoise fictive de 12 000 $",
        "Autorisation de la demande québécoise fictive",
        "Annexe B",
        "Demande canadienne fictive de 8 000 $",
        "Autorisation de la demande canadienne fictive",
    ]
    missing = [item for item in required if item not in text]
    if missing:
        raise RuntimeError(f"Missing expected PDF text: {missing}")

    pdf = pymupdf.open(str(OUTPUT))
    for index, page in enumerate(pdf):
        pix = page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False)
        pix.save(str(RENDER_DIR / f"page-{index + 1:03d}.png"))
    pdf.close()
    print(f"OUTPUT={OUTPUT}")
    print(f"PAGES={len(reader.pages)}")
    print(f"BYTES={OUTPUT.stat().st_size}")
    print(f"RENDER_DIR={RENDER_DIR}")


if __name__ == "__main__":
    build_pdf()
