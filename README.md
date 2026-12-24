# 19 — Pharmacy, Formulation & Science Workbench

All 19 modules organized as a single ascending workflow from problem framing to final reporting, sharing one `Experiment_ID` project ledger.

## Local Development

### 1. Start the Python Backend (FastAPI + SQLite)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Start the Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Click **Load Sample Data** to test all 19 steps in 2 minutes.

## Deploying Frontend to Hostinger + Separate Python Backend
1. Build the static frontend:
   ```bash
   cd frontend
   npm run build
   ```
   Upload `frontend/dist/` to Hostinger `public_html/`.
2. Deploy `backend/` to a Python host (Render, Railway, Fly.io, or VPS) with:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port $PORT
   ```
3. Configure your Hostinger/reverse-proxy `/api` route (or set `VITE_API_BASE_URL` before `npm run build`) to point to your Python backend URL.
4. Optional Supabase Auth: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env`.
