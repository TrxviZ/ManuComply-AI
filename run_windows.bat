@echo off
echo ============================================================
echo   Launching ManuComply AI (Backend: 8000 | Frontend: 5173)
echo ============================================================

start "ManuComply Backend (FastAPI)" cmd /k "cd /d %~dp0backend && call venv\Scripts\activate.bat && uvicorn app.main:app --reload --port 8000"
timeout /t 2 /nobreak >nul
start "ManuComply Frontend (Vite React)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Both servers are starting...
echo Web App: http://localhost:5173
echo API Docs: http://127.0.0.1:8000/docs
