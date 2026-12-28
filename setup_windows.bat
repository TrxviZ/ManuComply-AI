@echo off
echo ============================================================
echo   ManuComply AI - Windows One-Time Setup
echo ============================================================

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo [INFO] Created .env from .env.example (Edit .env to add GEMINI_API_KEY if desired).
)

echo.
echo [1/3] Setting up Python Backend Virtual Environment...
cd backend
python -m venv venv
call venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt
python init_db.py
cd ..

echo.
echo [2/3] Installing Frontend Node Dependencies...
cd frontend
call npm install
cd ..

echo.
echo [3/3] Setup Complete!
echo Run "run_windows.bat" to launch both Backend and Frontend.
pause
