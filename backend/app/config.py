import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent

# Load .env from project root or backend folder (local development)
for env_candidate in [PROJECT_ROOT / ".env", BASE_DIR / ".env"]:
    if env_candidate.exists():
        load_dotenv(env_candidate)
        break

APP_NAME = "ManuComply AI"
APP_VERSION = "1.0.0"
COMPANY_NAME = os.getenv("COMPANY_NAME", "PrecisionCore Industrial Manufacturing Pvt. Ltd.")
COMPANY_LOCATION = os.getenv("COMPANY_LOCATION", "Coimbatore Industrial Estate, Tamil Nadu, India")

IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
_BASE_WRITABLE = os.access(BASE_DIR, os.W_OK)
USE_TMP_STORAGE = IS_VERCEL or not _BASE_WRITABLE

def _normalize_db_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url

_env_db_url = os.getenv("DATABASE_URL", "").strip()
if _env_db_url:
    DATABASE_URL = _normalize_db_url(_env_db_url)
elif USE_TMP_STORAGE:
    DATABASE_URL = "sqlite:////tmp/manucomply.db"
else:
    DATABASE_URL = f"sqlite:///{(BASE_DIR / 'manucomply.db').as_posix()}"

IS_EPHEMERAL_SQLITE = USE_TMP_STORAGE and DATABASE_URL.startswith("sqlite")

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "manucomply-dev-secret-change-in-production-2026")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

if USE_TMP_STORAGE:
    UPLOAD_DIR = Path("/tmp/manucomply_uploads")
else:
    UPLOAD_DIR = BASE_DIR / "uploads"

try:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    UPLOAD_DIR = Path("/tmp/manucomply_uploads")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

_default_upload_mb = "4" if IS_VERCEL else "15"
MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", _default_upload_mb))
MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024
ALLOWED_EXTENSIONS = {".pdf", ".csv", ".xlsx", ".xls", ".jpg", ".jpeg", ".png"}

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if o.strip()
]

for _v_env in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
    _host = os.getenv(_v_env, "").strip()
    if _host:
        _origin = _host if _host.startswith("http") else f"https://{_host}"
        if _origin not in CORS_ORIGINS:
            CORS_ORIGINS.append(_origin)


def is_gemini_configured() -> bool:
    return bool(GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here")
