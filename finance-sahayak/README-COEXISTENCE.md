# Running Finance-SAHAYAK alongside SAHAYAK-AI

Both applications share **Ollama** and the **PostgreSQL Docker container** without conflict.
Each gets its own ports for everything else.

## Port Map

| Service                      | Port  | Notes                                     |
|------------------------------|-------|-------------------------------------------|
| SAHAYAK-AI backend (FastAPI) | 8000  | unchanged                                 |
| **Finance-SAHAYAK backend**  | **8001** | ← changed from 8000                   |
| SAHAYAK-AI frontend (Vite)   | 5173  | unchanged                                 |
| **Finance-SAHAYAK frontend** | **5174** | ← changed from default 5173           |
| Ollama                       | 11434 | shared — both apps call it independently  |
| PostgreSQL (Docker)          | 5434  | shared — Finance-SAHAYAK uses its own tables |

## Why sharing Ollama and PostgreSQL is safe

**Ollama** is a stateless HTTP server. Each request is independent — two apps
calling it simultaneously is identical to two browser tabs. No config change needed.

**PostgreSQL** is a multi-client database. Finance-SAHAYAK creates its own tables
(`finance_*` prefix) in the same `hrmis` database and reads the `hrms` schema
in read-only mode. It never touches SAHAYAK-AI tables.

## One-time setup

### 1. Create the Finance-SAHAYAK `.env`

```bash
cd finance-sahayak/backend
cp .env.example .env
# Edit .env if your DB password or paths differ
```

The key lines (already set correctly in `.env.example`):
```
API_PORT=8001
CORS_ORIGINS=http://localhost:5174,http://localhost:5173,http://localhost:3000
```

### 2. Frontend env (already created at `frontend/.env.local`)

```
VITE_BACKEND_URL=http://localhost:8001
```

No further action needed — Vite picks this up automatically.

## Starting both apps

Open **4 terminal tabs**:

### Tab 1 — SAHAYAK-AI backend (unchanged)
```bash
cd sahayak-ai/backend
source venv/bin/activate
uvicorn main:app --reload --port 8000
```

### Tab 2 — Finance-SAHAYAK backend
```bash
cd finance-sahayak/backend
source venv/bin/activate
# Option A — reads API_PORT=8001 from .env automatically:
python main.py
# Option B — explicit (same result):
uvicorn main:app --reload --port 8001
```

### Tab 3 — SAHAYAK-AI frontend (unchanged)
```bash
cd sahayak-ai/frontend
npm run dev        # starts on 5173
```

### Tab 4 — Finance-SAHAYAK frontend
```bash
cd finance-sahayak/frontend
npm run dev        # starts on 5174 (strictPort=true)
```

### Ollama & Docker (one instance, shared)
```bash
# Already running? Nothing to do.
ollama serve                          # if not already running
docker start <your-postgres-container>  # if not already running
```

## Verify everything is up

```bash
curl http://localhost:8000/health   # SAHAYAK-AI
curl http://localhost:8001/health   # Finance-SAHAYAK
```

Both should return `{"status":"healthy",...}`.

## Changes made to Finance-SAHAYAK

| File | What changed |
|------|-------------|
| `backend/app/config.py` | `api_port` default: `8000` → **`8001`**; `cors_origins` includes `5174` |
| `backend/main.py` | Startup log shows active port; `python main.py` now works (uses `uvicorn.run`) |
| `backend/.env.example` | `API_PORT=8001`, `CORS_ORIGINS` updated, explanation comments added |
| `frontend/vite.config.js` | `server.port: 5174`, `strictPort: true`, proxy `/api/*` → `8001` |
| `frontend/src/app.jsx` | `BACKEND` reads `VITE_BACKEND_URL` env var, falls back to `localhost:8001` |
| `frontend/.env.local` | `VITE_BACKEND_URL=http://localhost:8001` (new file) |
