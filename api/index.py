"""
Vercel Serverless Function entrypoint for ManuComply AI (FastAPI).
Mounts the existing backend/app package cleanly so both local uvicorn
and Vercel serverless deployments share the exact same codebase.
"""
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = PROJECT_ROOT / "backend"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app, ensure_db_initialized  # noqa: E402

# Ensure SQLite / PostgreSQL schema and demo seed records exist on cold start
ensure_db_initialized()

__all__ = ["app"]
