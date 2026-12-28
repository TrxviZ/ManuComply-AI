from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Inspection, ApprovalLog, User
from app.schemas import ApprovalSubmitRequest, ApprovalDecisionRequest
from app.auth import get_current_user, require_roles
from app.serializers import serialize_inspection, write_audit

router = APIRouter(prefix="/api/approvals", tags=["Approvals"])


@router.get("")
def list_approvals(
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Inspection).order_by(Inspection.created_at.desc())
    if status_filter and status_filter != "ALL":
        q = q.filter(Inspection.approval_status == status_filter)
    rows = q.all()
    return {"approvals": [serialize_inspection(r, include_details=True) for r in rows]}


@router.post("/{inspection_id}/submit")
def submit_for_approval(
    inspection_id: int,
    payload: ApprovalSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found.")
    if insp.approval_status == "APPROVED":
        raise HTTPException(status_code=400, detail="Inspection is already approved.")

    insp.approval_status = "PENDING_APPROVAL"
    insp.submitted_by = current_user.full_name
    insp.submitted_at = datetime.now(timezone.utc)

    db.add(ApprovalLog(
        inspection_id=insp.id,
        action="SUBMITTED",
        actor_name=current_user.full_name,
        actor_role=current_user.role,
        comment=payload.comment.strip() or "Submitted for Quality Manager review.",
    ))
    write_audit(db, current_user.email, current_user.role, "APPROVAL_SUBMITTED", "Inspection", insp.inspection_code, payload.comment.strip() or "Submitted for approval.")
    db.commit()
    db.refresh(insp)
    return serialize_inspection(insp, include_details=True)


@router.post("/{inspection_id}/decide")
def decide_approval(
    inspection_id: int,
    payload: ApprovalDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Quality Manager", "Administrator")),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found.")

    # Governance guard: Failed or Incomplete product CANNOT be approved without explicit concession confirmation
    concession = False
    if payload.decision == "APPROVED" and insp.overall_status != "PASS":
        if not payload.confirm_failed_override:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Cannot approve an inspection with deterministic status '{insp.overall_status}' without "
                    "explicit concession override confirmation and documented engineering justification."
                ),
            )
        if len(payload.comment.strip()) < 10:
            raise HTTPException(
                status_code=400,
                detail="Approving a failed/incomplete batch under concession requires a justification of at least 10 characters.",
            )
        concession = True

    insp.approval_status = payload.decision
    insp.reviewed_by = current_user.full_name
    insp.reviewed_role = current_user.role
    insp.reviewed_at = datetime.now(timezone.utc)
    insp.approval_comment = payload.comment.strip()
    insp.concession_override = concession
    insp.report_generated = True
    insp.report_generated_at = datetime.now(timezone.utc)

    db.add(ApprovalLog(
        inspection_id=insp.id,
        action=f"{payload.decision}_CONCESSION" if concession else payload.decision,
        actor_name=current_user.full_name,
        actor_role=current_user.role,
        comment=payload.comment.strip(),
    ))
    write_audit(
        db,
        current_user.email,
        current_user.role,
        f"INSPECTION_{payload.decision}",
        "Inspection",
        insp.inspection_code,
        f"{payload.decision}{' (CONCESSION OVERRIDE)' if concession else ''}: {payload.comment.strip()}",
    )
    db.commit()
    db.refresh(insp)
    return serialize_inspection(insp, include_details=True)
