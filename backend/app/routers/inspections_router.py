import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from app.config import ALLOWED_EXTENSIONS, MAX_UPLOAD_SIZE_BYTES, UPLOAD_DIR
from app.database import get_db
from app.models import (
    Product,
    Inspection,
    InspectionMeasurement,
    ApprovalLog,
    User,
)
from app.schemas import InspectionCreateRequest
from app.auth import get_current_user, require_roles
from app.document_processor import process_uploaded_document
from app.validation_engine import validate_inspection
from app.ai_service import generate_deviation_analysis
from app.serializers import serialize_product, serialize_inspection, write_audit

router = APIRouter(prefix="/api/inspections", tags=["Inspections"])


def _next_inspection_code(db: Session) -> str:
    last = db.query(Inspection).order_by(Inspection.id.desc()).first()
    seq = 1001 + (last.id if last else 0)
    return f"INSP-{datetime.now(timezone.utc).year}-{seq}"


@router.post("/upload")
async def upload_inspection_document(
    file: UploadFile = File(...),
    product_id: Optional[int] = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided.")
    safe_name = Path(file.filename).name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}.",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(status_code=413, detail=f"File exceeds maximum allowed upload size ({MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)} MB).")

    # Save uploaded document safely
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    dest = UPLOAD_DIR / f"{ts}_{safe_name}"
    dest.write_bytes(content)

    products = [serialize_product(p) for p in db.query(Product).order_by(Product.id.asc()).all()]
    try:
        result = process_uploaded_document(safe_name, content, products, hint_product_id=product_id)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse document: {exc}")

    write_audit(
        db,
        current_user.email,
        current_user.role,
        "DOCUMENT_UPLOADED",
        "Document",
        safe_name,
        f"Uploaded {safe_name} ({len(content)} bytes) -> {result['extraction_status']}",
    )
    db.commit()
    return result


@router.post("/validate-and-create", status_code=status.HTTP_201_CREATED)
def validate_and_create_inspection(
    payload: InspectionCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    product = db.query(Product).filter(Product.id == payload.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Selected product specification not found.")

    specs_dicts = [
        {
            "parameter_name": s.parameter_name,
            "unit": s.unit,
            "rule_type": s.rule_type,
            "nominal_value": s.nominal_value,
            "tolerance": s.tolerance,
            "min_value": s.min_value,
            "max_value": s.max_value,
            "defect_category": s.defect_category,
            "criticality": s.criticality,
        }
        for s in product.specs
    ]
    actuals_map = {m.parameter_name: m.actual_value for m in payload.measurements}

    # Step 1: 100% DETERMINISTIC numerical validation
    val_res = validate_inspection(specs_dicts, actuals_map)
    code = _next_inspection_code(db)

    # Step 2: AI advisory explanation (NEVER modifies val_res)
    ai_ctx = {
        "inspection_code": code,
        "product_name": product.name,
        "product_code": product.product_code,
        "batch_number": payload.batch_number.strip(),
        "inspection_date": payload.inspection_date,
        "inspector_name": payload.inspector_name.strip(),
        "overall_status": val_res["overall_status"],
        "approval_status": "DRAFT",
        "measurements": val_res["measurements"],
    }
    ai_out = generate_deviation_analysis(ai_ctx)

    insp = Inspection(
        inspection_code=code,
        product_id=product.id,
        batch_number=payload.batch_number.strip(),
        inspection_date=payload.inspection_date,
        inspector_name=payload.inspector_name.strip(),
        inspector_user_id=current_user.id,
        source_filename=payload.source_filename.strip() or "manual_entry",
        notes=payload.notes.strip(),
        overall_status=val_res["overall_status"],
        highest_severity=val_res["highest_severity"],
        pass_count=val_res["pass_count"],
        fail_count=val_res["fail_count"],
        warning_count=val_res["warning_count"],
        missing_count=val_res["missing_count"],
        primary_defect_category=val_res["primary_defect_category"],
        ai_mode=ai_out["ai_mode"],
        ai_summary=ai_out["summary"],
        ai_root_causes=json.dumps(ai_out["root_causes"]),
        ai_recommendations=json.dumps(ai_out["recommendations"]),
        ai_deviation_notes=ai_out["deviation_notes"],
        approval_status="DRAFT",
        report_generated=True,
        report_generated_at=datetime.now(timezone.utc),
        is_demo=False,
    )
    db.add(insp)
    db.flush()

    for m in val_res["measurements"]:
        db.add(InspectionMeasurement(inspection_id=insp.id, **m))

    db.add(ApprovalLog(
        inspection_id=insp.id,
        action="CREATED",
        actor_name=current_user.full_name,
        actor_role=current_user.role,
        comment=f"Validated deterministically: {val_res['overall_status']} (Pass: {val_res['pass_count']}, Fail: {val_res['fail_count']}, Missing: {val_res['missing_count']}).",
    ))
    write_audit(
        db,
        current_user.email,
        current_user.role,
        "INSPECTION_VALIDATED",
        "Inspection",
        code,
        f"Created {code} for {product.product_code} batch {payload.batch_number} -> {val_res['overall_status']}",
    )
    db.commit()
    db.refresh(insp)
    return serialize_inspection(insp, include_details=True)


@router.get("")
def list_inspections(
    search: Optional[str] = None,
    product_id: Optional[int] = None,
    batch_number: Optional[str] = None,
    status_filter: Optional[str] = None,
    severity: Optional[str] = None,
    inspector: Optional[str] = None,
    approval_status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Inspection).order_by(Inspection.created_at.desc())
    if product_id:
        q = q.filter(Inspection.product_id == product_id)
    if batch_number:
        q = q.filter(Inspection.batch_number.ilike(f"%{batch_number.strip()}%"))
    if status_filter and status_filter != "ALL":
        q = q.filter(Inspection.overall_status == status_filter)
    if severity and severity != "ALL":
        q = q.filter(Inspection.highest_severity == severity)
    if inspector:
        q = q.filter(Inspection.inspector_name.ilike(f"%{inspector.strip()}%"))
    if approval_status and approval_status != "ALL":
        q = q.filter(Inspection.approval_status == approval_status)
    if date_from:
        q = q.filter(Inspection.inspection_date >= date_from)
    if date_to:
        q = q.filter(Inspection.inspection_date <= date_to)

    rows = q.all()
    if search:
        s = search.strip().lower()
        rows = [
            r for r in rows
            if s in r.inspection_code.lower()
            or s in r.batch_number.lower()
            or s in r.inspector_name.lower()
            or (r.product and (s in r.product.name.lower() or s in r.product.product_code.lower()))
        ]

    return {"inspections": [serialize_inspection(r, include_details=True) for r in rows]}


@router.get("/{inspection_id}")
def get_inspection(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    return serialize_inspection(insp, include_details=True)


@router.delete("/{inspection_id}")
def delete_inspection(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Administrator")),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    code = insp.inspection_code
    db.delete(insp)
    write_audit(db, current_user.email, current_user.role, "INSPECTION_DELETED", "Inspection", code, f"Deleted inspection {code}.")
    db.commit()
    return {"deleted": True, "inspection_code": code}
