import json
from typing import Any, Dict
from sqlalchemy.orm import Session
from app.models import Inspection, Product, AuditLog
from app.validation_engine import format_expected_spec


def serialize_product(p: Product) -> Dict[str, Any]:
    specs = []
    for s in p.specs:
        d = {
            "id": s.id,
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
        exp, tol = format_expected_spec(d)
        d["expected_spec_display"] = exp
        d["tolerance_display"] = tol
        specs.append(d)
    return {
        "id": p.id,
        "product_code": p.product_code,
        "name": p.name,
        "category": p.category,
        "description": p.description,
        "drawing_revision": p.drawing_revision,
        "is_demo": p.is_demo,
        "specs": specs,
    }


def serialize_inspection(insp: Inspection, include_details: bool = True) -> Dict[str, Any]:
    try:
        root_causes = json.loads(insp.ai_root_causes or "[]")
    except Exception:
        root_causes = []
    try:
        recommendations = json.loads(insp.ai_recommendations or "[]")
    except Exception:
        recommendations = []

    data: Dict[str, Any] = {
        "id": insp.id,
        "inspection_code": insp.inspection_code,
        "product_id": insp.product_id,
        "product_code": insp.product.product_code if insp.product else "",
        "product_name": insp.product.name if insp.product else "",
        "product_category": insp.product.category if insp.product else "",
        "batch_number": insp.batch_number,
        "inspection_date": insp.inspection_date,
        "inspector_name": insp.inspector_name,
        "source_filename": insp.source_filename,
        "notes": insp.notes,
        "overall_status": insp.overall_status,
        "highest_severity": insp.highest_severity,
        "pass_count": insp.pass_count,
        "fail_count": insp.fail_count,
        "warning_count": insp.warning_count,
        "missing_count": insp.missing_count,
        "primary_defect_category": insp.primary_defect_category,
        "ai_mode": insp.ai_mode,
        "ai_summary": insp.ai_summary,
        "ai_root_causes": root_causes,
        "ai_recommendations": recommendations,
        "ai_deviation_notes": insp.ai_deviation_notes,
        "approval_status": insp.approval_status,
        "submitted_by": insp.submitted_by,
        "submitted_at": insp.submitted_at.isoformat() if insp.submitted_at else None,
        "reviewed_by": insp.reviewed_by,
        "reviewed_role": insp.reviewed_role,
        "reviewed_at": insp.reviewed_at.isoformat() if insp.reviewed_at else None,
        "approval_comment": insp.approval_comment,
        "concession_override": bool(insp.concession_override),
        "report_generated": bool(insp.report_generated),
        "report_generated_at": insp.report_generated_at.isoformat() if insp.report_generated_at else None,
        "is_demo": bool(insp.is_demo),
        "created_at": insp.created_at.isoformat() if insp.created_at else None,
    }
    if include_details:
        data["measurements"] = [
            {
                "id": m.id,
                "parameter_name": m.parameter_name,
                "unit": m.unit,
                "expected_spec": m.expected_spec,
                "acceptable_tolerance": m.acceptable_tolerance,
                "actual_value": m.actual_value,
                "difference": m.difference,
                "status": m.status,
                "severity": m.severity,
                "defect_category": m.defect_category,
                "explanation": m.explanation,
            }
            for m in insp.measurements
        ]
        data["approval_logs"] = [
            {
                "id": lg.id,
                "action": lg.action,
                "actor_name": lg.actor_name,
                "actor_role": lg.actor_role,
                "comment": lg.comment,
                "timestamp": lg.timestamp.isoformat() if lg.timestamp else None,
            }
            for lg in sorted(insp.approval_logs, key=lambda x: (x.timestamp.timestamp() if x.timestamp else 0.0))
        ]
    return data


def write_audit(db: Session, email: str, role: str, action: str, entity_type: str, entity_id: str, details: str):
    db.add(AuditLog(
        actor_email=email,
        actor_role=role,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        details=details,
    ))
