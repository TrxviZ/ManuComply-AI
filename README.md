# ManuComply AI — Manufacturing Compliance & Reporting Platform

A full-stack industrial SaaS web application built with **React + Vite + Tailwind CSS + Recharts** and **Python + FastAPI + SQLAlchemy (SQLite / PostgreSQL-ready) + ReportLab + OpenPyXL + Gemini API**.

Configured to deploy as a **single unified project on Vercel** directly from **GitHub** (serving both the Vite React UI and the FastAPI serverless API under `/api/*`), and also runnable locally in **VS Code / Windows**.

---

## Project Structure

```text
ManuComply-AI/
├── api/
│   └── index.py                 # Vercel Python serverless entrypoint (FastAPI ASGI)
├── vercel.json                  # Unified Vercel build & routing config (Vite + FastAPI)
├── requirements.txt             # Root Python deps (used by Vercel Python runtime)
├── .env.example                 # Environment variable template
├── .gitignore                   # Keeps secrets, DBs, venv & node_modules out of Git
├── sample_docs/                 # Ready-to-upload sample CSV, Excel & PDF sheets
├── setup_windows.bat            # 1-click Windows local setup
├── run_windows.bat              # 1-click Windows local launcher
├── .vscode/                     # VS Code tasks & Python settings
├── backend/
│   ├── init_db.py               # Standalone DB creation & demo seed script
│   ├── requirements.txt         # Local backend deps
│   └── app/                     # FastAPI app, validation engine, AI service, PDF/Excel reports
└── frontend/
    ├── package.json
    ├── vite.config.js           # Proxies /api -> http://127.0.0.1:8000 locally
    └── src/                     # All 8 UI modules + RBAC Auth + Recharts analytics
```

---

## Step-by-Step: Upload to GitHub & Publish on Vercel

### Part 1: Upload to GitHub
1. Extract **`ManuComply-AI-GitHub-Vercel.zip`** on your computer.
2. Create a **new empty repository** on [GitHub](https://github.com/new) (e.g., `manucomply-ai`). Leave *README / .gitignore / License* unchecked.
3. Upload the project files to the repository root (so `vercel.json`, `requirements.txt`, `api/`, `backend/`, and `frontend/` sit directly at the top level of the repo):
   * **Using Git CLI (recommended — preserves `.gitignore` and `.vscode`):**
     ```bash
     cd ManuComply-AI
     git init
     git add .
     git commit -m "Initial commit: ManuComply AI (Vercel-ready)"
     git branch -M main
     git remote add origin https://github.com/<your-username>/manucomply-ai.git
     git push -u origin main
     ```
   * **Or via GitHub Web UI:** Click **uploading an existing file**, open the extracted `ManuComply-AI` folder, drag all files/folders inside it into GitHub, and commit.

### Part 2: Deploy & Publish on Vercel
1. Go to [vercel.com](https://vercel.com), sign in with GitHub, and click **Add New → Project**.
2. Import your **`manucomply-ai`** GitHub repository.
3. Vercel automatically reads **`vercel.json`** (`frontend/dist` build + `api/index.py` serverless backend). Leave **Root Directory** as `./` (default) and **Framework Preset** as detected (or `Other`).
4. Under **Environment Variables**, add:
   * `JWT_SECRET_KEY` *(required for production security — enter any long random string)*
   * `GEMINI_API_KEY` *(optional — leave unset to run in clearly labelled **DEMO MODE**)*
   * `GEMINI_MODEL` *(optional — defaults to `gemini-2.5-flash`)*
   * `DATABASE_URL` *(optional — if unset, uses ephemeral `/tmp/manucomply.db` SQLite seeded automatically for live demos; for permanent saved data across cold starts, create a free PostgreSQL DB on Neon or Supabase, paste `postgresql://...`, and uncomment `psycopg2-binary>=2.9.9` in root `requirements.txt`)*
5. Click **Deploy**. Wait ~1–2 minutes for Vite and Python to build, then open your live `https://<project>.vercel.app` URL!
6. Verify deployment health at `https://<project>.vercel.app/api/health`.

> **Serverless Upload Note:** Vercel serverless functions cap request bodies at ~4.5 MB, so `MAX_UPLOAD_SIZE_MB` defaults to `4` when `VERCEL` is detected (and `15` locally).

---

## Demo Login Accounts (All use Password: `Password@123`)

| Role | Email | Permissions |
| :--- | :--- | :--- |
| **Quality Inspector** | `inspector@manucomply.ai` | Upload docs, validate inspections, submit for review, ask AI, export reports |
| **Quality Manager** | `manager@manucomply.ai` | All Inspector actions + Approve / Reject inspections & concession overrides |
| **Administrator** | `admin@manucomply.ai` | Full access + Delete inspections + Reset Demo Database |

---

## Run Locally on Windows / VS Code

### Option A: 1-Click Batch Scripts
1. Double-click **`setup_windows.bat`** (creates venv, installs Python + Node deps, initializes SQLite, creates `.env`).
2. Double-click **`run_windows.bat`** and open **`http://localhost:5173`**.

### Option B: VS Code Manual Commands
* **Terminal 1 (Backend):**
  ```powershell
  cd backend
  python -m venv venv
  .\venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  python init_db.py
  uvicorn app.main:app --reload --port 8000
  ```
* **Terminal 2 (Frontend):**
  ```powershell
  cd frontend
  npm install
  npm run dev
  ```
*(After install, press `Ctrl + Shift + P` → **Tasks: Run Task** → **Run Full Stack (Backend + Frontend)**.)*

---

## End-to-End Test Workflow
1. Log in as **Quality Inspector** (`inspector@manucomply.ai`).
2. Open **Document Upload** and upload `sample_docs/industrial_steel_shaft_inspection.csv` (or click **Load Reference Shaft Demo**).
3. Verify extracted measurements (`Diameter: 20.18 mm` vs `20.00 ± 0.10 mm`) and click **Run Deterministic Validation & Save Record**.
4. Confirm `Diameter` fails deterministically while `Length`, `Hardness`, and `Surface Roughness` pass, inspect the AI explanation, and click **Submit for Manager Approval**.
5. Switch role via the top-right **Profile Menu → Quality Manager**, open **Approval Center**, enter comments, and **Reject** (or check the concession override box to approve).
6. Preview and download real **PDF** & **Excel** reports in **Compliance Reports**, and check updated KPIs in **Overview** and **Analytics**.
