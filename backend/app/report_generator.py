"""
Automated Compliance Report Generator for ManuComply AI.
Generates:
1. Professional PDF Compliance Reports (ReportLab)
2. Styled Multi-Section Excel Compliance Workbooks (OpenPyXL)

Explicitly separates VERIFIED DETERMINISTIC INSPECTION DATA from AI-GENERATED ADVISORY RECOMMENDATIONS.
"""
import io
import json
from datetime import datetime, timezone
from typing import Dict, Any
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from app.config import COMPANY_NAME, COMPANY_LOCATION


def build_report_payload(inspection: Any) -> Dict[str, Any]:
    root_causes = []
    recommendations = []
    try:
        root_causes = json.loads(inspection.ai_root_causes or "[]")
    except Exception:
        root_causes = []
    try:
        recommendations = json.loads(inspection.ai_recommendations or "[]")
    except Exception:
        recommendations = []

    deviations = [m for m in inspection.measurements if m.status in ("FAIL", "MISSING", "WARNING")]

    return {
        "report_metadata": {
            "report_id": f"RPT-{inspection.inspection_code}",
            "generated_at": (inspection.report_generated_at or datetime.now(timezone.utc)).strftime("%Y-%m-%d %H:%M UTC"),
            "company_name": COMPANY_NAME,
            "company_location": COMPANY_LOCATION,
            "is_demo_record": bool(inspection.is_demo),
        },
        "verified_inspection_data": {
            "inspection_code": inspection.inspection_code,
            "product_name": inspection.product.name,
            "product_code": inspection.product.product_code,
            "product_category": inspection.product.category,
            "drawing_revision": inspection.product.drawing_revision,
            "batch_number": inspection.batch_number,
            "inspection_date": inspection.inspection_date,
            "inspector_name": inspection.inspector_name,
            "source_document": inspection.source_filename,
            "overall_status": inspection.overall_status,
            "highest_severity": inspection.highest_severity,
            "pass_count": inspection.pass_count,
            "fail_count": inspection.fail_count,
            "warning_count": inspection.warning_count,
            "missing_count": inspection.missing_count,
            "measurements": [
                {
                    "parameter_name": m.parameter_name,
                    "expected_spec": m.expected_spec,
                    "acceptable_tolerance": m.acceptable_tolerance,
                    "actual_value": f"{m.actual_value:g} {m.unit}".strip() if m.actual_value is not None else "MISSING",
                    "difference": f"{m.difference:+g}" if m.difference is not None else "N/A",
                    "status": m.status,
                    "severity": m.severity,
                    "defect_category": m.defect_category,
                    "explanation": m.explanation,
                }
                for m in inspection.measurements
            ],
            "detected_deviations": [
                {
                    "parameter_name": d.parameter_name,
                    "status": d.status,
                    "severity": d.severity,
                    "explanation": d.explanation,
                }
                for d in deviations
            ],
        },
        "ai_generated_advisory": {
            "ai_mode": inspection.ai_mode,
            "advisory_notice": (
                "AI-generated commentary below is advisory only and does NOT constitute a regulatory "
                "compliance certification or override deterministic validation results."
            ),
            "summary": inspection.ai_summary,
            "root_causes": root_causes,
            "recommended_corrective_actions": recommendations,
            "deviation_notes": inspection.ai_deviation_notes,
        },
        "approval_status": {
            "status": inspection.approval_status,
            "concession_override": bool(inspection.concession_override),
            "submitted_by": inspection.submitted_by or "Not yet submitted",
            "submitted_at": inspection.submitted_at.strftime("%Y-%m-%d %H:%M UTC") if inspection.submitted_at else "—",
            "reviewed_by": inspection.reviewed_by or "Pending review",
            "reviewed_role": inspection.reviewed_role or "—",
            "reviewed_at": inspection.reviewed_at.strftime("%Y-%m-%d %H:%M UTC") if inspection.reviewed_at else "—",
            "approval_comment": inspection.approval_comment or "No reviewer comments recorded.",
        },
    }


def generate_compliance_pdf(report: Dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"Compliance Report - {report['verified_inspection_data']['inspection_code']}",
    )

    styles = getSampleStyleSheet()
    navy = colors.HexColor("#0F172A")
    blue = colors.HexColor("#1D4ED8")
    slate = colors.HexColor("#475569")
    light_bg = colors.HexColor("#F8FAFC")
    border_grey = colors.HexColor("#CBD5E1")

    title_style = ParagraphStyle("TitleCustom", parent=styles["Heading1"], fontSize=16, textColor=navy, spaceAfter=2)
    subtitle_style = ParagraphStyle("SubCustom", parent=styles["Normal"], fontSize=9, textColor=slate, spaceAfter=8)
    section_style = ParagraphStyle("SectionCustom", parent=styles["Heading2"], fontSize=11, textColor=blue, spaceBefore=10, spaceAfter=5)
    body_style = ParagraphStyle("BodyCustom", parent=styles["Normal"], fontSize=8.5, leading=12, textColor=navy)
    small_style = ParagraphStyle("SmallCustom", parent=styles["Normal"], fontSize=7.5, leading=10, textColor=slate)

    meta = report["report_metadata"]
    ver = report["verified_inspection_data"]
    ai = report["ai_generated_advisory"]
    appr = report["approval_status"]

    elements = []
    elements.append(Paragraph(f"{meta['company_name']}", title_style))
    elements.append(Paragraph(
        f"MANUFACTURING QUALITY COMPLIANCE REPORT | Report ID: {meta['report_id']} | Generated: {meta['generated_at']}",
        subtitle_style,
    ))
    elements.append(Paragraph(f"Facility: {meta['company_location']}", small_style))
    elements.append(Spacer(1, 4))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=navy))
    elements.append(Spacer(1, 6))

    # Section 1: Verified Inspection Header
    elements.append(Paragraph("SECTION 1: VERIFIED INSPECTION & PRODUCT INFORMATION (DETERMINISTIC)", section_style))
    info_data = [
        ["Inspection Code", ver["inspection_code"], "Overall Result", ver["overall_status"]],
        ["Product Name", ver["product_name"], "Product ID / Rev", f"{ver['product_code']} ({ver['drawing_revision']})"],
        ["Batch Number", ver["batch_number"], "Inspection Date", ver["inspection_date"]],
        ["Inspector", ver["inspector_name"], "Highest Severity", ver["highest_severity"]],
        ["Source Document", ver["source_document"], "Approval Status", appr["status"] + (" (CONCESSION)" if appr["concession_override"] else "")],
    ]
    info_table = Table(info_data, colWidths=[34 * mm, 56 * mm, 34 * mm, 54 * mm])
    status_color = colors.HexColor("#15803D") if ver["overall_status"] == "PASS" else colors.HexColor("#B91C1C")
    info_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), light_bg),
        ("BACKGROUND", (2, 0), (2, -1), light_bg),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTNAME", (3, 0), (3, 0), "Helvetica-Bold"),
        ("TEXTCOLOR", (3, 0), (3, 0), status_color),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("GRID", (0, 0), (-1, -1), 0.5, border_grey),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(info_table)

    # Section 2: Specification Validation Table
    elements.append(Paragraph("SECTION 2: VERIFIED SPECIFICATION MEASUREMENTS & VALIDATION", section_style))
    m_rows = [["Parameter", "Expected Spec", "Actual Value", "Diff", "Status", "Severity"]]
    for m in ver["measurements"]:
        m_rows.append([
            Paragraph(m["parameter_name"], small_style),
            Paragraph(m["expected_spec"], small_style),
            m["actual_value"],
            m["difference"],
            m["status"],
            m["severity"],
        ])
    m_table = Table(m_rows, colWidths=[40 * mm, 42 * mm, 30 * mm, 20 * mm, 24 * mm, 22 * mm])
    t_style = [
        ("BACKGROUND", (0, 0), (-1, 0), navy),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, border_grey),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    for r_idx, m in enumerate(ver["measurements"], start=1):
        if m["status"] == "FAIL":
            t_style.append(("TEXTCOLOR", (4, r_idx), (4, r_idx), colors.HexColor("#B91C1C")))
            t_style.append(("FONTNAME", (4, r_idx), (4, r_idx), "Helvetica-Bold"))
            t_style.append(("BACKGROUND", (0, r_idx), (-1, r_idx), colors.HexColor("#FEF2F2")))
        elif m["status"] == "WARNING":
            t_style.append(("TEXTCOLOR", (4, r_idx), (4, r_idx), colors.HexColor("#B45309")))
            t_style.append(("FONTNAME", (4, r_idx), (4, r_idx), "Helvetica-Bold"))
            t_style.append(("BACKGROUND", (0, r_idx), (-1, r_idx), colors.HexColor("#FFFBEB")))
        elif m["status"] == "PASS":
            t_style.append(("TEXTCOLOR", (4, r_idx), (4, r_idx), colors.HexColor("#15803D")))
            t_style.append(("FONTNAME", (4, r_idx), (4, r_idx), "Helvetica-Bold"))
    m_table.setStyle(TableStyle(t_style))
    elements.append(m_table)

    # Section 3: Detected Deviations
    elements.append(Paragraph("SECTION 3: DETECTED DEVIATIONS & DETERMINISTIC FINDINGS", section_style))
    if ver["detected_deviations"]:
        for dev in ver["detected_deviations"]:
            elements.append(Paragraph(
                f"• <b>[{dev['status']} / {dev['severity']}] {dev['parameter_name']}:</b> {dev['explanation']}",
                body_style,
            ))
    else:
        elements.append(Paragraph("No deviations or warnings detected. All measured parameters conform to specification limits.", body_style))

    # Section 4: AI-Generated Advisory (Clearly Separated)
    elements.append(Paragraph(f"SECTION 4: AI-GENERATED INSPECTION ADVISORY ({ai['ai_mode']})", section_style))
    elements.append(Paragraph(f"<i>Notice: {ai['advisory_notice']}</i>", small_style))
    elements.append(Spacer(1, 3))
    elements.append(Paragraph(f"<b>Summary:</b> {ai['summary'] or 'Not generated.'}", body_style))
    elements.append(Spacer(1, 4))
    if ai["root_causes"]:
        elements.append(Paragraph("<b>Potential Engineering Root Causes (AI Advisory):</b>", body_style))
        for c in ai["root_causes"]:
            elements.append(Paragraph(f"• {c}", body_style))
        elements.append(Spacer(1, 4))
    if ai["recommended_corrective_actions"]:
        elements.append(Paragraph("<b>Recommended Corrective & Verification Actions (AI Advisory):</b>", body_style))
        for r in ai["recommended_corrective_actions"]:
            elements.append(Paragraph(f"• {r}", body_style))

    # Section 5: Approval Sign-off
    elements.append(Paragraph("SECTION 5: APPROVAL WORKFLOW & GOVERNANCE SIGN-OFF", section_style))
    appr_rows = [
        ["Approval Status", appr["status"], "Concession Override", "YES - FAILED BATCH OVERRIDE" if appr["concession_override"] else "No"],
        ["Submitted By", appr["submitted_by"], "Submitted At", appr["submitted_at"]],
        ["Reviewed By", f"{appr['reviewed_by']} ({appr['reviewed_role']})", "Reviewed At", appr["reviewed_at"]],
        ["Reviewer Comments", Paragraph(appr["approval_comment"], small_style), "", ""],
    ]
    appr_table = Table(appr_rows, colWidths=[34 * mm, 56 * mm, 34 * mm, 54 * mm])
    appr_table.setStyle(TableStyle([
        ("SPAN", (1, 3), (3, 3)),
        ("BACKGROUND", (0, 0), (0, -1), light_bg),
        ("BACKGROUND", (2, 0), (2, 2), light_bg),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, 2), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, border_grey),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(appr_table)
    elements.append(Spacer(1, 8))
    elements.append(Paragraph(
        "Generated by ManuComply AI. Numerical validation results are computed deterministically. "
        "No external regulatory certification (ISO/BIS) is implied unless separately audited.",
        small_style,
    ))

    doc.build(elements)
    return buf.getvalue()


def generate_compliance_excel(report: Dict[str, Any]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Compliance Report"

    navy_fill = PatternFill("solid", fgColor="0F172A")
    blue_fill = PatternFill("solid", fgColor="1E3A8A")
    sub_fill = PatternFill("solid", fgColor="F1F5F9")
    pass_fill = PatternFill("solid", fgColor="DCFCE7")
    fail_fill = PatternFill("solid", fgColor="FEE2E2")
    warn_fill = PatternFill("solid", fgColor="FEF3C7")

    white_bold = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    sec_bold = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    bold_font = Font(name="Calibri", size=10, bold=True, color="0F172A")
    reg_font = Font(name="Calibri", size=10, color="1E293B")
    thin = Side(style="thin", color="CBD5E1")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    meta = report["report_metadata"]
    ver = report["verified_inspection_data"]
    ai = report["ai_generated_advisory"]
    appr = report["approval_status"]

    ws.merge_cells("A1:H1")
    ws["A1"] = f"{meta['company_name']} — Manufacturing Compliance Report ({meta['report_id']})"
    ws["A1"].fill = navy_fill
    ws["A1"].font = white_bold
    ws["A1"].alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 26

    ws.merge_cells("A2:H2")
    ws["A2"] = f"Facility: {meta['company_location']} | Generated: {meta['generated_at']}"
    ws["A2"].font = Font(name="Calibri", size=9, italic=True, color="475569")

    # Verified Metadata
    info_pairs = [
        ("Inspection Code", ver["inspection_code"], "Overall Result", ver["overall_status"]),
        ("Product Name", ver["product_name"], "Product Code", ver["product_code"]),
        ("Batch Number", ver["batch_number"], "Inspection Date", ver["inspection_date"]),
        ("Inspector", ver["inspector_name"], "Highest Severity", ver["highest_severity"]),
        ("Source Document", ver["source_document"], "Approval Status", appr["status"]),
    ]
    row_idx = 4
    for k1, v1, k2, v2 in info_pairs:
        ws.cell(row_idx, 1, k1).font = bold_font
        ws.cell(row_idx, 1).fill = sub_fill
        ws.cell(row_idx, 2, v1).font = reg_font
        ws.cell(row_idx, 4, k2).font = bold_font
        ws.cell(row_idx, 4).fill = sub_fill
        ws.cell(row_idx, 5, v2).font = bold_font if k2 == "Overall Result" else reg_font
        for col in (1, 2, 4, 5):
            ws.cell(row_idx, col).border = border
        row_idx += 1

    row_idx += 1
    ws.merge_cells(start_row=row_idx, start_column=1, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 1, "VERIFIED SPECIFICATION MEASUREMENTS (DETERMINISTIC ENGINE)").fill = blue_fill
    ws.cell(row_idx, 1).font = sec_bold
    row_idx += 1

    headers = ["Parameter", "Expected Spec", "Tolerance", "Actual Value", "Difference", "Status", "Severity", "Deterministic Explanation"]
    for c_i, h in enumerate(headers, start=1):
        cell = ws.cell(row_idx, c_i, h)
        cell.fill = navy_fill
        cell.font = sec_bold
        cell.border = border
        cell.alignment = Alignment(horizontal="center" if c_i in (4, 5, 6, 7) else "left")
    row_idx += 1

    for m in ver["measurements"]:
        vals = [
            m["parameter_name"], m["expected_spec"], m["acceptable_tolerance"],
            m["actual_value"], m["difference"], m["status"], m["severity"], m["explanation"],
        ]
        for c_i, v in enumerate(vals, start=1):
            cell = ws.cell(row_idx, c_i, v)
            cell.font = reg_font
            cell.border = border
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            if c_i == 6:
                cell.font = bold_font
                if v == "PASS":
                    cell.fill = pass_fill
                elif v == "FAIL":
                    cell.fill = fail_fill
                elif v in ("WARNING", "MISSING"):
                    cell.fill = warn_fill
        row_idx += 1

    # AI Advisory Section
    row_idx += 1
    ws.merge_cells(start_row=row_idx, start_column=1, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 1, f"AI-GENERATED ADVISORY ({ai['ai_mode']}) — SEPARATE FROM VERIFIED DATA").fill = blue_fill
    ws.cell(row_idx, 1).font = sec_bold
    row_idx += 1

    ws.cell(row_idx, 1, "Advisory Notice").font = bold_font
    ws.merge_cells(start_row=row_idx, start_column=2, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 2, ai["advisory_notice"]).font = Font(name="Calibri", size=9, italic=True, color="475569")
    row_idx += 1

    ws.cell(row_idx, 1, "AI Summary").font = bold_font
    ws.merge_cells(start_row=row_idx, start_column=2, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 2, ai["summary"]).alignment = Alignment(wrap_text=True)
    row_idx += 1

    ws.cell(row_idx, 1, "Root Causes").font = bold_font
    ws.merge_cells(start_row=row_idx, start_column=2, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 2, "\n".join(f"• {c}" for c in ai["root_causes"])).alignment = Alignment(wrap_text=True)
    row_idx += 1

    ws.cell(row_idx, 1, "Recommendations").font = bold_font
    ws.merge_cells(start_row=row_idx, start_column=2, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 2, "\n".join(f"• {r}" for r in ai["recommended_corrective_actions"])).alignment = Alignment(wrap_text=True)
    row_idx += 2

    # Approval Section
    ws.merge_cells(start_row=row_idx, start_column=1, end_row=row_idx, end_column=8)
    ws.cell(row_idx, 1, "APPROVAL WORKFLOW SIGN-OFF").fill = navy_fill
    ws.cell(row_idx, 1).font = sec_bold
    row_idx += 1

    appr_rows = [
        ("Approval Status", appr["status"]),
        ("Concession Override", "YES" if appr["concession_override"] else "NO"),
        ("Submitted By", f"{appr['submitted_by']} ({appr['submitted_at']})"),
        ("Reviewed By", f"{appr['reviewed_by']} [{appr['reviewed_role']}] ({appr['reviewed_at']})"),
        ("Comments", appr["approval_comment"]),
    ]
    for k, v in appr_rows:
        ws.cell(row_idx, 1, k).font = bold_font
        ws.cell(row_idx, 1).fill = sub_fill
        ws.merge_cells(start_row=row_idx, start_column=2, end_row=row_idx, end_column=8)
        ws.cell(row_idx, 2, v).font = reg_font
        ws.cell(row_idx, 1).border = border
        ws.cell(row_idx, 2).border = border
        row_idx += 1

    col_widths = [24, 22, 22, 16, 14, 14, 14, 48]
    for i, w in enumerate(col_widths, start=1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = w

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
