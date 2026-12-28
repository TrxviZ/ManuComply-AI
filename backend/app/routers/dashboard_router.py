from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Inspection, User
from app.auth import get_current_user
from app.serializers import serialize_inspection

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("")
def get_dashboard(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    inspections = db.query(Inspection).order_by(Inspection.created_at.desc()).all()
    total = len(inspections)
    passed = sum(1 for i in inspections if i.overall_status == "PASS")
    failed = sum(1 for i in inspections if i.overall_status == "FAIL")
    pending_inspections = sum(1 for i in inspections if i.overall_status == "INCOMPLETE" or i.approval_status == "DRAFT")
    pending_approvals = sum(1 for i in inspections if i.approval_status == "PENDING_APPROVAL")
    reports_generated = sum(1 for i in inspections if i.report_generated)
    critical_deviations = sum(
        1 for i in inspections if i.highest_severity in ("CRITICAL", "HIGH") and i.overall_status != "PASS"
    )
    compliance_pct = round((passed / total) * 100, 1) if total > 0 else 0.0

    # Trend chart grouped by inspection_date
    trend_map = defaultdict(lambda: {"date": "", "passed": 0, "failed": 0, "incomplete": 0, "total": 0})
    for i in inspections:
        d = i.inspection_date
        trend_map[d]["date"] = d
        trend_map[d]["total"] += 1
        if i.overall_status == "PASS":
            trend_map[d]["passed"] += 1
        elif i.overall_status == "FAIL":
            trend_map[d]["failed"] += 1
        else:
            trend_map[d]["incomplete"] += 1
    trend_data = [trend_map[k] for k in sorted(trend_map.keys())]

    # Defect category counts from failed/missing measurements
    defect_counts = defaultdict(int)
    for i in inspections:
        for m in i.measurements:
            if m.status in ("FAIL", "MISSING"):
                defect_counts[m.defect_category] += 1
    defect_categories = [
        {"category": k, "count": v}
        for k, v in sorted(defect_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    # Critical alerts
    alerts = []
    for i in inspections:
        if i.overall_status in ("FAIL", "INCOMPLETE") and i.approval_status != "REJECTED":
            failed_params = [m.parameter_name for m in i.measurements if m.status in ("FAIL", "MISSING")]
            alerts.append({
                "inspection_id": i.id,
                "inspection_code": i.inspection_code,
                "product_name": i.product.name if i.product else "",
                "batch_number": i.batch_number,
                "severity": i.highest_severity,
                "overall_status": i.overall_status,
                "approval_status": i.approval_status,
                "message": f"{i.product.name if i.product else ''} ({i.batch_number}) — {', '.join(failed_params)} out of compliance.",
                "date": i.inspection_date,
            })

    has_demo = any(i.is_demo for i in inspections)

    return {
        "kpis": {
            "total_inspections": total,
            "passed_inspections": passed,
            "failed_inspections": failed,
            "pending_inspections": pending_inspections,
            "compliance_percentage": compliance_pct,
            "critical_deviations": critical_deviations,
            "reports_generated": reports_generated,
            "pending_approvals": pending_approvals,
        },
        "trend_data": trend_data,
        "pass_fail_distribution": [
            {"name": "Passed", "value": passed, "color": "#16A34A"},
            {"name": "Failed", "value": failed, "color": "#DC2626"},
            {"name": "Incomplete", "value": sum(1 for i in inspections if i.overall_status == "INCOMPLETE"), "color": "#D97706"},
        ],
        "defect_categories": defect_categories,
        "recent_activity": [serialize_inspection(i, include_details=False) for i in inspections[:6]],
        "recent_reports": [
            {
                "inspection_id": i.id,
                "report_id": f"RPT-{i.inspection_code}",
                "inspection_code": i.inspection_code,
                "product_name": i.product.name if i.product else "",
                "batch_number": i.batch_number,
                "overall_status": i.overall_status,
                "approval_status": i.approval_status,
                "generated_at": i.report_generated_at.isoformat() if i.report_generated_at else None,
            }
            for i in inspections[:5]
        ],
        "critical_alerts": alerts[:6],
        "includes_demo_data": has_demo,
    }
