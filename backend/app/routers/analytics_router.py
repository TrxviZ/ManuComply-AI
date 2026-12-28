from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Inspection, AuditLog, User
from app.auth import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("")
def get_analytics(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    inspections = db.query(Inspection).order_by(Inspection.inspection_date.asc()).all()
    total = len(inspections)
    passed = sum(1 for i in inspections if i.overall_status == "PASS")
    pass_pct = round((passed / total) * 100, 1) if total > 0 else 0.0

    # 1. Defect categories
    defect_map = defaultdict(int)
    recurring_param_map = defaultdict(lambda: {"parameter": "", "product": "", "fail_count": 0, "warning_count": 0, "category": ""})
    for i in inspections:
        pname = i.product.name if i.product else "Unknown"
        for m in i.measurements:
            if m.status in ("FAIL", "MISSING"):
                defect_map[m.defect_category] += 1
                key = f"{pname}::{m.parameter_name}"
                recurring_param_map[key]["parameter"] = m.parameter_name
                recurring_param_map[key]["product"] = pname
                recurring_param_map[key]["category"] = m.defect_category
                recurring_param_map[key]["fail_count"] += 1
            elif m.status == "WARNING":
                key = f"{pname}::{m.parameter_name}"
                recurring_param_map[key]["parameter"] = m.parameter_name
                recurring_param_map[key]["product"] = pname
                recurring_param_map[key]["category"] = m.defect_category
                recurring_param_map[key]["warning_count"] += 1

    defect_categories = [
        {"category": k, "count": v}
        for k, v in sorted(defect_map.items(), key=lambda x: x[1], reverse=True)
    ]

    # 2. Failure rates by product
    prod_stats = defaultdict(lambda: {"product_name": "", "product_code": "", "total": 0, "passed": 0, "failed": 0, "incomplete": 0})
    for i in inspections:
        code = i.product.product_code if i.product else "N/A"
        prod_stats[code]["product_code"] = code
        prod_stats[code]["product_name"] = i.product.name if i.product else code
        prod_stats[code]["total"] += 1
        if i.overall_status == "PASS":
            prod_stats[code]["passed"] += 1
        elif i.overall_status == "FAIL":
            prod_stats[code]["failed"] += 1
        else:
            prod_stats[code]["incomplete"] += 1

    product_failure_rates = []
    for p in prod_stats.values():
        non_pass = p["failed"] + p["incomplete"]
        rate = round((non_pass / p["total"]) * 100, 1) if p["total"] else 0.0
        product_failure_rates.append({**p, "failure_rate": rate})
    product_failure_rates.sort(key=lambda x: x["failure_rate"], reverse=True)

    # 3. Batch-wise quality performance
    batch_performance = [
        {
            "batch_number": i.batch_number,
            "inspection_code": i.inspection_code,
            "product_name": i.product.name if i.product else "",
            "inspection_date": i.inspection_date,
            "overall_status": i.overall_status,
            "approval_status": i.approval_status,
            "pass_rate": round(
                (i.pass_count / max(1, len(i.measurements))) * 100, 1
            ),
            "fail_count": i.fail_count,
            "warning_count": i.warning_count,
        }
        for i in reversed(inspections)
    ]

    # 4. Trend over time
    trend_map = defaultdict(lambda: {"date": "", "pass_rate": 0.0, "passed": 0, "failed": 0, "total": 0})
    for i in inspections:
        d = i.inspection_date
        trend_map[d]["date"] = d
        trend_map[d]["total"] += 1
        if i.overall_status == "PASS":
            trend_map[d]["passed"] += 1
        else:
            trend_map[d]["failed"] += 1
    trend_over_time = []
    for d in sorted(trend_map.keys()):
        item = trend_map[d]
        item["pass_rate"] = round((item["passed"] / item["total"]) * 100, 1) if item["total"] else 0.0
        trend_over_time.append(item)

    recurring_deviations = sorted(
        recurring_param_map.values(),
        key=lambda x: (x["fail_count"], x["warning_count"]),
        reverse=True,
    )[:10]

    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(25).all()
    audit_logs = [
        {
            "id": lg.id,
            "actor_email": lg.actor_email,
            "actor_role": lg.actor_role,
            "action": lg.action,
            "entity_type": lg.entity_type,
            "entity_id": lg.entity_id,
            "details": lg.details,
            "created_at": lg.created_at.isoformat() if lg.created_at else None,
        }
        for lg in logs
    ]

    return {
        "total_inspections": total,
        "pass_percentage": pass_pct,
        "includes_demo_data": any(i.is_demo for i in inspections),
        "defect_categories": defect_categories,
        "product_failure_rates": product_failure_rates,
        "batch_performance": batch_performance,
        "recurring_deviations": recurring_deviations,
        "trend_over_time": trend_over_time,
        "audit_logs": audit_logs,
    }
