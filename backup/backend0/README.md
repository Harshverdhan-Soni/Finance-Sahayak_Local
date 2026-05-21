# Finance-SAHAYAK · Backend

Agentic AI backend for CDAC Finance Operations.  
FastAPI + PostgreSQL + Ollama (llama3.2) · GFR 2017 Compliant

---

## File Structure

```
finance-sahayak/
├── backend/                       ← this folder
│   ├── main.py                    ← FastAPI app entry point
│   ├── requirements.txt           ← Python dependencies
│   ├── .env.example               ← copy to .env and fill in
│   ├── README.md                  ← this file
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py              ← all settings (reads .env)
│   │   ├── database.py            ← async SQLAlchemy engine + Base
│   │   ├── ollama_client.py       ← Ollama LLM client + system prompt
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   └── finance.py         ← all ORM models (10 tables)
│   │   ├── agents/
│   │   │   ├── __init__.py
│   │   │   └── finance_agent.py   ← AI orchestrator (DB queries + LLM)
│   │   └── routers/
│   │       ├── __init__.py
│   │       ├── chat.py            ← POST /api/chat  (main AI endpoint)
│   │       ├── finance.py         ← all finance CRUD endpoints
│   │       │                         salary / medical / tour / CB /
│   │       │                         procurement / budget / audit / auditlog
│   │       └── health.py          ← GET /  and  GET /health
│   └── scripts/
│       ├── create_postgres_db.sh  ← creates DB + user in PostgreSQL
│       └── init_db.py             ← creates tables + seeds sample data
└── frontend/
    └── src/
        └── finance_sahayak.jsx    ← React frontend (single file)
```

---

## Prerequisites

- Python 3.11+
- PostgreSQL 14+ (running on port **5434** by default for CDAC setup; change in .env if needed)
- Ollama with llama3.2

---

## Setup — Step by Step

### 1. Install Ollama and pull model

```bash
# Install Ollama from https://ollama.com
ollama pull llama3.2
ollama serve          # keep this running
```

### 2. Create PostgreSQL database

```bash
# Edit the script if your postgres superuser is not 'postgres'
chmod +x scripts/create_postgres_db.sh
bash scripts/create_postgres_db.sh
```

Or manually:
```sql
CREATE USER finance_user WITH PASSWORD 'finance_pass';
CREATE DATABASE finance_sahayak OWNER finance_user;
GRANT ALL PRIVILEGES ON DATABASE finance_sahayak TO finance_user;
```

### 3. Configure environment

```bash
cp .env.example .env
# Edit .env — set DB_HOST, DB_PORT, DB_PASSWORD etc.
```

### 4. Install Python dependencies

```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 5. Seed sample data

```bash
python scripts/init_db.py
```

This creates all 10 tables and loads CDAC sample data:
- 8 employees, salary records, medical claims, tour bills
- Contingency bills, procurement orders, budget heads
- 8 internal audit observations

### 6. Start the backend

```bash
uvicorn main:app --reload --port 8000
```

You should see:
```
INFO  Starting Finance-SAHAYAK v2.0.0
INFO  DB: localhost:5434/finance_sahayak
INFO  Ollama: http://localhost:11434 model=llama3.2
INFO  Uvicorn running on http://0.0.0.0:8000
```

### 7. Start the frontend

```bash
cd ../frontend
npm run dev
# Open http://localhost:5173
```

---

## API Endpoints

| Method | URL | Description |
|--------|-----|-------------|
| GET | `/` | App info |
| GET | `/health` | DB + Ollama status |
| POST | `/api/chat` | **Main AI endpoint** |
| GET | `/api/finance/salary` | Salary records |
| GET | `/api/finance/medical` | Medical claims |
| GET | `/api/finance/tour` | TA/DA bills |
| GET | `/api/finance/contingency` | Contingency bills |
| GET | `/api/finance/procurement` | Procurement orders |
| GET | `/api/finance/budget` | Budget heads |
| GET | `/api/finance/audit/observations` | Audit paras |
| GET | `/api/finance/auditlog` | Immutable audit trail |

Interactive docs: http://localhost:8000/docs

---

## Works Without DB / Ollama

The app **degrades gracefully**:

| DB | Ollama | Behaviour |
|----|--------|-----------|
| ✓ | ✓ | Full live data + AI responses |
| ✓ | ✗ | Live DB data + structured offline response |
| ✗ | ✓ | AI response without DB context |
| ✗ | ✗ | Frontend sample data only (fully usable) |

---

## PostgreSQL Port Note

Default port is `5434` (as used in CDAC iHRMS setup).  
If your PostgreSQL runs on standard port `5432`, change in `.env`:
```
DB_PORT=5432
```

---

## Changing the LLM Model

Edit `.env`:
```
OLLAMA_MODEL=llama3.1        # or mistral, phi3, gemma2 etc.
```
Any model available via `ollama list` works.
