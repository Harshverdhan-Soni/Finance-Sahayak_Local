"""
Finance-SAHAYAK · Excel Agent Router
Mirrors SAHAYAK-AI pattern exactly:
  - Files stored in  backend/data/excel/
  - Auto-loaded on startup
  - /api/excel/files    GET  — list loaded files
  - /api/excel/upload   POST — upload + auto-load
  - /api/excel/reload   POST — reload all files from folder
  - /api/excel/chat     POST — ask a question about loaded data  ← used by main chat agent
  - /api/excel/health   GET  — status
  - /api/excel/files/{filename} DELETE
  - /api/excel/templates        GET
  - /api/excel/templates/{schema} GET — download blank template
"""

import io
import os
import json
import logging
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, UploadFile, HTTPException, Form
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.ollama_client import query_ollama, check_ollama_health
from app.config import get_settings

logger = logging.getLogger("finance.excel")
router = APIRouter(prefix="/api/excel", tags=["excel-agent"])
settings = get_settings()

# ── Data folder (mirrors SAHAYAK-AI: backend/data/excel/) ─────────
BASE_DIR    = Path(__file__).resolve().parent.parent.parent  # backend/
EXCEL_DIR   = BASE_DIR / "data" / "excel"
EXCEL_DIR.mkdir(parents=True, exist_ok=True)

# ── In-memory store: filename → parsed data ───────────────────────
_loaded_files: dict[str, dict] = {}

# ── Finance-specific prompt ───────────────────────────────────────
EXCEL_SYSTEM_PROMPT = """You are Finance-SAHAYAK's Excel Agent — an expert in reading government finance registers.

You have been given the contents of one or more Excel/CSV files. Answer the user's question using ONLY the data provided.

Rules:
- Apply GFR 2017, 7th CPC, CGHS, SR Rules, GeM guidelines when relevant
- Cite rule numbers when flagging compliance issues
- Use Indian number formatting (₹, Lakhs, Crores)
- Present tables in Markdown format when comparing multiple rows
- Always end compliance analysis with: *[Finance Officer approval mandatory per GFR 2017 Rule 21]*
- Be concise and action-oriented"""


# ── openpyxl import helper ────────────────────────────────────────
def _get_openpyxl():
    try:
        import openpyxl
        return openpyxl
    except ImportError:
        raise HTTPException(500, "openpyxl not installed — run: pip install openpyxl")


def _normalise_col(h: str) -> str:
    return str(h).strip().lower().replace(" ", "_").replace("-", "_")


def _detect_schema(headers: list[str]) -> str:
    schemas = {
        "salary":      ["emp_id","emp_name","basic","da","hra","net_pay","net","gross"],
        "budget":      ["head_name","allocation","expenditure","utilisation","budget"],
        "procurement": ["item_description","total_value","method","vendor","order_id"],
        "medical":     ["emp_name","amount_claimed","diagnosis","hospital","claim_id"],
        "tour":        ["destination","advance_drawn","tour_from","bill_id","ta"],
        "contingency": ["payee","amount","budget_head","bill_id","sanction"],
        "audit":       ["para_no","head","risk_level","obs_id","observation"],
    }
    norm = {_normalise_col(h) for h in headers}
    best, best_score = "generic", 0
    for key, keywords in schemas.items():
        score = sum(1 for k in keywords if any(k in n for n in norm))
        if score > best_score:
            best, best_score = key, score
    return best if best_score >= 2 else "generic"


def _parse_file(path: Path) -> dict:
    """Parse an Excel or CSV file and return structured data."""
    ext = path.suffix.lower()

    if ext == ".csv":
        import csv
        rows = []
        headers = []
        with open(path, newline="", encoding="utf-8-sig", errors="replace") as f:
            reader = csv.DictReader(f)
            headers = list(reader.fieldnames or [])
            for row in reader:
                rows.append(dict(row))
                if len(rows) >= 1000:
                    break
        sheets = [{"sheet": path.stem, "rows": rows, "headers": headers}]

    else:  # xlsx / xls / xlsm
        openpyxl = _get_openpyxl()
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        sheets = []
        for ws in wb.worksheets:
            iter_rows = ws.iter_rows(values_only=True)
            header_row = next(iter_rows, None)
            if not header_row:
                continue
            headers = [str(h).strip() if h is not None else f"Col{i}"
                       for i, h in enumerate(header_row)]
            rows = []
            for row in iter_rows:
                d = {headers[i]: (str(v) if v is not None else "")
                     for i, v in enumerate(row) if i < len(headers)}
                if any(v.strip() for v in d.values()):
                    rows.append(d)
                if len(rows) >= 1000:
                    break
            sheets.append({"sheet": ws.title, "rows": rows, "headers": headers})
        wb.close()

    # Build per-sheet summary
    for sh in sheets:
        sh["row_count"] = len(sh["rows"])
        sh["schema"]    = _detect_schema(sh["headers"])
        sh["columns"]   = sh["headers"]   # alias for frontend compat

    return {
        "filename": path.name,
        "path":     str(path),
        "size_kb":  round(path.stat().st_size / 1024, 1),
        "sheets":   sheets,
    }


def _build_data_context(query: str) -> str:
    """Serialise all loaded files into a text context for the LLM."""
    if not _loaded_files:
        return ""
    parts = []
    for fname, fdata in _loaded_files.items():
        for sh in fdata["sheets"]:
            rows = sh["rows"]
            headers = sh["headers"]
            schema  = sh["schema"]
            # Numeric stats
            stats = []
            for h in headers:
                vals = []
                for r in rows:
                    try:
                        vals.append(float(str(r.get(h,"")).replace(",","").replace("₹","")))
                    except Exception:
                        pass
                if vals:
                    stats.append(f"  {h}: sum={sum(vals):,.0f}  avg={sum(vals)/len(vals):,.2f}  min={min(vals):,.0f}  max={max(vals):,.0f}")

            lines = [
                f"=== File: {fname}  Sheet: {sh['sheet']}  Schema: {schema}  Rows: {len(rows)} ===",
                "Columns: " + ", ".join(headers),
            ]
            if stats:
                lines.append("Numeric stats:")
                lines.extend(stats)

            # Status distribution
            for h in headers:
                if "status" in h.lower() or "risk" in h.lower():
                    from collections import Counter
                    cnt = Counter(r.get(h, "—") for r in rows)
                    lines.append(f"Status ({h}): " + ", ".join(f"{k}={v}" for k, v in cnt.most_common(10)))

            # Sample rows (first 50 or all if fewer)
            lines.append(f"\nData rows (showing up to 50 of {len(rows)}):")
            for row in rows[:50]:
                lines.append("  " + " | ".join(f"{k}: {v}" for k, v in list(row.items())[:10]))

            parts.append("\n".join(lines))

    return "\n\n".join(parts)


def _load_folder() -> list[str]:
    """Load / reload all Excel + CSV files from EXCEL_DIR into memory."""
    loaded = []
    for ext in ("*.xlsx", "*.xls", "*.xlsm", "*.csv"):
        for path in EXCEL_DIR.glob(ext):
            try:
                _loaded_files[path.name] = _parse_file(path)
                loaded.append(path.name)
                logger.info(f"Excel Agent loaded: {path.name}")
            except Exception as e:
                logger.warning(f"Could not parse {path.name}: {e}")
    return loaded


# ── Auto-load on import ───────────────────────────────────────────
_load_folder()


# ── Schema templates ──────────────────────────────────────────────
TEMPLATES = {
    "salary":      {"display":"Salary Register",       "headers":["emp_id","emp_name","designation","pay_level","basic","da_35pct","hra_20pct","ta","gross","pf_12pct","nps_10pct","total_deductions","net_pay","bank_account","status","remarks"],"sample":[["EMP001","SHRI RAMESH SHARMA","Scientist-D","11","67700","23695","13540","3600","108535","8124","6770","14894","93641","SBI XXXXXX4421","Pending",""]]},
    "budget":      {"display":"Budget Statement",      "headers":["code","head_name","fy","allocation_lakhs","expenditure_lakhs","surrender_lakhs","utilisation_pct","balance_lakhs","remarks"],"sample":[["2202","Salaries & Wages","2025-26","484","362","0","74.8","122","On track"]]},
    "procurement": {"display":"Procurement Register",  "headers":["order_id","item_description","quantity","unit_rate","total_value","vendor","category","method","gem_bid_ref","finance_concurrence","status","remarks"],"sample":[["GEM/26/041","Servers Dell PowerEdge R750","4","420000","1680000","Dell India Pvt. Ltd.","IT Infrastructure","GeM","GEM-2026-04122","No","Pending",""]]},
    "medical":     {"display":"Medical Claims",         "headers":["claim_id","emp_name","designation","hospital","diagnosis","admission_date","discharge_date","amount_claimed","amount_eligible","cghs_applicable","status","days_pending","documents","remarks"],"sample":[["MED/26/041","SHRI RAJESH SHARMA","Scientist-D","AIIMS Delhi","Cardiac Catheterization","05-Jan-2026","09-Jan-2026","84200","84200","Yes","Pending","79","Discharge Summary, Bills",""]]},
    "tour":        {"display":"TA/DA Bills",            "headers":["bill_id","emp_name","designation","destination","tour_from","tour_to","days","purpose","travel_mode","advance_drawn","actual_amount","adjustment","status","days_pending","remarks"],"sample":[["TA/26/089","SHRI RAJESH SHARMA","Scientist-D","Delhi","15-Mar-2026","17-Mar-2026","3","Ministry Meeting","Air","12000","14800","2800","Pending","4",""]]},
    "contingency": {"display":"Contingency Bills",     "headers":["bill_id","budget_head","amount","payee","purpose","bill_date","sanction_no","quotations","gst_percent","tds_percent","status","remarks"],"sample":[["CB/26/112","Office Supplies","18400","M/s Sharma Stationery","Stationery Q4","15-Mar-2026","CDAC/AO/2026/412","1","18","0","Pending",""]]},
    "audit":       {"display":"Audit Observations",    "headers":["obs_id","para_no","head","category","risk_level","observation","due_date","responsible","amount_involved","status","remarks"],"sample":[["IA/Q4/26/001","1","GeM Bypass","Compliance","High","LTE used without GeM check","30-Apr-2026","PO","380000","Pending",""]]},
}


def _create_template(schema: str) -> bytes:
    openpyxl = _get_openpyxl()
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    tmpl = TEMPLATES.get(schema)
    if not tmpl:
        raise HTTPException(404, f"No template for '{schema}'")
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = tmpl["display"]
    hfill = PatternFill("solid", fgColor="1A2E25")
    hfont = Font(bold=True, color="34D399", size=10)
    sfill = PatternFill("solid", fgColor="0C1A14")
    thin  = Side(border_style="thin", color="2E4038")
    bdr   = Border(left=thin, right=thin, top=thin, bottom=thin)
    for ci, h in enumerate(tmpl["headers"], 1):
        c = ws.cell(row=1, column=ci, value=h)
        c.font = hfont; c.fill = hfill
        c.alignment = Alignment(horizontal="center"); c.border = bdr
        ws.column_dimensions[get_column_letter(ci)].width = max(14, len(h)+3)
    for ri, row in enumerate(tmpl["sample"], 2):
        for ci, v in enumerate(row, 1):
            c = ws.cell(row=ri, column=ci, value=v)
            c.fill = sfill; c.font = Font(color="C9C4B8", size=9); c.border = bdr
    buf = io.BytesIO(); wb.save(buf); buf.seek(0)
    return buf.read()


# ══════════════════════════════════════════════════════════════════
#  API Routes
# ══════════════════════════════════════════════════════════════════

@router.get("/health")
async def excel_health():
    ollama = await check_ollama_health()
    return {
        "status": "ok",
        "files_loaded": len(_loaded_files),
        "data_folder": str(EXCEL_DIR),
        "ollama": ollama,
    }


@router.get("/files")
async def list_files():
    """Return metadata for all loaded files — same response shape as SAHAYAK-AI."""
    files = []
    for fname, fdata in _loaded_files.items():
        files.append({
            "filename": fname,
            "size_kb":  fdata["size_kb"],
            "sheets": [
                {
                    "sheet":   sh["sheet"],
                    "rows":    sh["row_count"],
                    "columns": sh["headers"],
                    "schema":  sh["schema"],
                }
                for sh in fdata["sheets"]
            ],
        })
    return {"files": files, "count": len(files), "data_folder": str(EXCEL_DIR)}


@router.post("/upload")
async def upload_excel(file: UploadFile = File(...)):
    """
    Save file to backend/data/excel/ and load it into memory.
    Mirrors SAHAYAK-AI upload behaviour exactly.
    """
    fname = file.filename or "upload.xlsx"
    ext   = fname.rsplit(".", 1)[-1].lower()
    if ext not in ("xlsx", "xls", "xlsm", "csv"):
        raise HTTPException(400, "Only .xlsx, .xls, .xlsm, .csv supported")

    content = await file.read()
    if len(content) > 20 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 20 MB)")

    dest = EXCEL_DIR / fname
    dest.write_bytes(content)

    try:
        fdata = _parse_file(dest)
        _loaded_files[fname] = fdata
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(400, f"Could not parse file: {e}")

    sheets_info = [
        {"sheet": sh["sheet"], "rows": sh["row_count"],
         "columns": sh["headers"], "schema": sh["schema"]}
        for sh in fdata["sheets"]
    ]
    return {
        "filename": fname,
        "size_kb":  fdata["size_kb"],
        "sheets":   sheets_info,
        "saved_to": str(dest),
    }


@router.post("/reload")
async def reload_folder():
    """
    Reload all files from backend/data/excel/ — mirrors SAHAYAK-AI /reload.
    Place files in the folder manually and call this.
    """
    _loaded_files.clear()
    loaded = _load_folder()
    return {"count": len(loaded), "loaded": loaded, "data_folder": str(EXCEL_DIR)}


@router.delete("/files/{filename}")
async def delete_file(filename: str):
    """Remove a file from memory and optionally from disk."""
    _loaded_files.pop(filename, None)
    path = EXCEL_DIR / filename
    if path.exists():
        path.unlink()
    return {"deleted": filename}


class ExcelChatRequest(BaseModel):
    message: str
    history: list[dict] = []
    max_rows: int = 100


@router.post("/chat")
async def excel_chat(req: ExcelChatRequest):
    """
    Main Excel Agent chat endpoint.
    Called by:
      - ExcelAgent.jsx directly
      - The main Finance-SAHAYAK /api/chat agent when it detects Excel keywords
    Mirrors SAHAYAK-AI /api/excel/chat exactly.
    """
    if not _loaded_files:
        return {
            "response": "No Excel files loaded. Upload a file or place files in `backend/data/excel/` and click Reload.",
            "files_used": [],
            "agent": "excel_agent",
        }

    data_context = _build_data_context(req.message)
    files_used   = list(_loaded_files.keys())

    prompt = (
        f"{EXCEL_SYSTEM_PROMPT}\n\n"
        f"LOADED EXCEL DATA:\n{data_context}\n\n"
        f"Question: {req.message}"
    )

    history = [{"role": h.get("role","user"), "content": h.get("text","")}
               for h in req.history[-6:]]

    try:
        response = await query_ollama(
            message=prompt,
            history=[],   # context already in prompt
            officer_id="EXCEL-AGENT",
        )
    except Exception as e:
        response = (
            f"**Excel Agent — Ollama Offline**\n\n"
            f"Loaded files: {', '.join(files_used)}\n\n"
            f"Start Ollama (`ollama serve`) to get AI analysis.\n\n"
            f"Raw data context is available — {sum(len(f['sheets']) for f in _loaded_files.values())} sheet(s) loaded."
        )

    return {
        "response":   response,
        "files_used": files_used,
        "agent":      "excel_agent",
    }


# ── Templates ─────────────────────────────────────────────────────

@router.get("/templates")
async def list_templates():
    return {
        "templates": [
            {"key": k, "display": v["display"], "cols": len(v["headers"])}
            for k, v in TEMPLATES.items()
        ]
    }


@router.get("/templates/{schema}")
async def download_template(schema: str):
    xlsx = _create_template(schema)
    return StreamingResponse(
        io.BytesIO(xlsx),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="finance_sahayak_{schema}_template.xlsx"'},
    )
