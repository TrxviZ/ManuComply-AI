import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Inspection, User
from app.schemas import AIChatRequest
from app.auth import get_current_user
from app.ai_service import generate_deviation_analysis, answer_quality_question
from app.serializers import serialize_inspection, write_audit

router = APIRouter(prefix="/api/ai", tags=["GenAI Assistant"])


@router.post("/analyze/{inspection_id}")
def rerun_ai_analysis(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found.")
    ctx = serialize_inspection(insp, include_details=True)
    ai_out = generate_deviation_analysis(ctx)
    insp.ai_mode = ai_out["ai_mode"]
    insp.ai_summary = ai_out["summary"]
    insp.ai_root_causes = json.dumps(ai_out["root_causes"])
    insp.ai_recommendations = json.dumps(ai_out["recommendations"])
    insp.ai_deviation_notes = ai_out["deviation_notes"]
    write_audit(db, current_user.email, current_user.role, "AI_ANALYSIS_REFRESHED", "Inspection", insp.inspection_code, f"Mode: {ai_out['ai_mode']}")
    db.commit()
    db.refresh(insp)
    return serialize_inspection(insp, include_details=True)


@router.post("/chat")
def ai_quality_chat(
    payload: AIChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    insp = db.query(Inspection).filter(Inspection.id == payload.inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Selected inspection record not found.")
    ctx = serialize_inspection(insp, include_details=True)
    history = [{"role": h.role, "content": h.content} for h in payload.history]
    return answer_quality_question(ctx, payload.message, history)
