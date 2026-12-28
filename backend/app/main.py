import threading
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from app.config import (
    APP_NAME,
    APP_VERSION,
    CORS_ORIGINS,
    DATABASE_URL,
    GEMINI_MODEL,
    COMPANY_NAME,
    COMPANY_LOCATION,
    IS_VERCEL,
    IS_EPHEMERAL_SQLITE,
    MAX_UPLOAD_SIZE_MB,
    is_gemini_configured,
)
from app.database import Base, engine, SessionLocal, get_db
from app.seed_data import seed_database
from app.auth import require_roles
from app.models import User
from app.routers import (
    auth_router,
    products_router,
    dashboard_router,
    inspections_router,
    ai_router,
    approvals_router,
    reports_router,
    analytics_router,
)

_db_lock = threading.Lock()
_db_initialized = False


def _sqlite_file_missing() -> bool:
    if not DATABASE_URL.startswith("sqlite:///"):
        return False
    db_file = DATABASE_URL[len("sqlite:///"):]
    if not db_file or db_file == ":memory:":
        return False
    return not Path(db_file).exists()


def ensure_db_initialized():
    global _db_initialized
    if _db_initialized and not _sqlite_file_missing():
        return
    with _db_lock:
        if _db_initialized and not _sqlite_file_missing():
            return
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            seed_database(db, force_reset=False)
        finally:
            db.close()
        _db_initialized = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_db_initialized()
    yield


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description="AI-Based Manufacturing Compliance & Quality Reporting Platform",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def ensure_db_middleware(request: Request, call_next):
    ensure_db_initialized()
    return await call_next(request)


app.include_router(auth_router.router)
app.include_router(products_router.router)
app.include_router(dashboard_router.router)
app.include_router(inspections_router.router)
app.include_router(ai_router.router)
app.include_router(approvals_router.router)
app.include_router(reports_router.router)
app.include_router(analytics_router.router)


@app.get("/api")
def api_root():
    return {
        "status": "ok",
        "app": APP_NAME,
        "version": APP_VERSION,
        "docs": "/api/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health_check():
    if DATABASE_URL.startswith("sqlite"):
        db_engine_label = (
            "SQLite (Vercel /tmp ephemeral)" if IS_EPHEMERAL_SQLITE else "SQLite (PostgreSQL-ready)"
        )
    else:
        db_engine_label = "PostgreSQL / External SQL"

    return {
        "status": "ok",
        "app": APP_NAME,
        "version": APP_VERSION,
        "company_name": COMPANY_NAME,
        "company_location": COMPANY_LOCATION,
        "ai_mode": "LIVE_GEMINI" if is_gemini_configured() else "DEMO_MODE",
        "gemini_model": GEMINI_MODEL,
        "database": db_engine_label,
        "deployment": "vercel_serverless" if IS_VERCEL else "local",
        "storage_persistence": "ephemeral_tmp_sqlite" if IS_EPHEMERAL_SQLITE else "persistent",
        "max_upload_size_mb": MAX_UPLOAD_SIZE_MB,
    }


@app.post("/api/system/reset-demo")
def reset_demo_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Administrator")),
):
    seed_database(db, force_reset=True)
    return {"status": "reset_complete", "message": "Demo database restored to initial clean state."}
