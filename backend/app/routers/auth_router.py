from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.schemas import LoginRequest
from app.auth import verify_password, create_access_token, get_current_user
from app.serializers import write_audit
from app.seed_data import DEMO_USERS

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.get("/demo-accounts")
def get_demo_accounts():
    return {
        "accounts": [
            {
                "full_name": u["full_name"],
                "email": u["email"],
                "role": u["role"],
                "department": u["department"],
                "demo_password": u["password"],
            }
            for u in DEMO_USERS
        ]
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    token = create_access_token(user)
    write_audit(db, user.email, user.role, "USER_LOGIN", "User", str(user.id), f"{user.full_name} logged in.")
    db.commit()
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
            "department": user.department,
        },
    }


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role,
        "department": current_user.department,
    }
