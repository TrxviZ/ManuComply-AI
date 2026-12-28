from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Inspection, User
from app.auth import get_current_user
from app.report_generator import (
    build_report_payload,
    generate_compliance_pdf,
    generate_compliance_excel,
)
from app.serializers import write_audit

router = APIRouter(prefix="/api/reports", tags=["Compliance Reports"])


@router.get("")
def list_reports(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    inspections = db.query(Inspection).order_by(Inspection.created_at.desc()).all()
    return {
        "reports": [
            {
                "inspection_id": i.id,
                "report_id": f"RPT-{i.inspection_code}",
                "inspection_code": i.inspection_code,
                "product_code": i.product.product_code if i.product else "",
                "product_name": i.product.name if i.product else "",
                "batch_number": i.batch_number,
                "inspection_date": i.inspection_date,
                "inspector_name": i.inspector_name,
                "overall_status": i.overall_status,
                "highest_severity": i.highest_severity,
                "approval_status": i.approval_status,
                "concession_override": bool(i.concession_override),
                "ai_mode": i.ai_mode,
                "generated_at": i.report_generated_at.isoformat() if i.report_generated_at else None,
            }
            for i in inspections
        ]
    }


@router.get("/{inspection_id}/preview")
def preview_report(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found.")
    return build_report_payload(insp)


@router.get("/{inspection_id}/pdf")
def download_report_pdf(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found.")
    payload = build_report_payload(insp)
    pdf_bytes = generate_compliance_pdf(payload)
    write_audit(db, current_user.email, current_user.role, "REPORT_PDF_DOWNLOADED", "Report", f"RPT-{insp.inspection_code}", "Downloaded PDF report.")
    db.commit()
    filename = f"ManuComply_Report_{insp.inspection_code}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{inspection_id}/excel")
def download_report_excel(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found.")
    payload = build_report_payload(insp)
    xlsx_bytes = generate_compliance_excel(payload)
    write_audit(db, current_user.email, current_user.role, "REPORT_EXCEL_DOWNLOADED", "Report", f"RPT-{insp.inspection_code}", "Downloaded Excel report.")
    db.commit()
    filename = f"ManuComply_Report_{insp.inspection_code}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
