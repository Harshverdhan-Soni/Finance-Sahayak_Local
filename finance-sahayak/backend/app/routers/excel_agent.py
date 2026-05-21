"""
Finance-SAHAYAK · Excel Agent Router
POST /api/excel/upload   — parse uploaded Excel, return structured preview + AI analysis
POST /api/excel/analyze  — run deep AI analysis on already-parsed data
GET  /api/excel/templates — download blank Excel templates for each module
"""

import io
import json
import logging
from typing import Optional

from fastapi import APIRouter, File, UploadFile, HTTPException, Form
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.ollama_client import query_ollama
from app.config import get_settings

logger = logging.getLogger("finance.excel")
router = APIRouter(prefix="/api/excel", tags=["excel-agent"])
settings = get_settings()


# ── Schema types the agent recognises ────────────────────────────
SCHEMA_TYPES = {
    "salary": {
        "required_cols": ["emp_id", "emp_name", "basic", "da", "hra"],
        "display": "Salary Register",
        "icon": "💰",
        "prompt_context": "Government salary register — 7th CPC rules, PFMS compliance",
    },
    "budget": {
        "required_cols": ["head_name", "allocation", "expenditure"],
        "display": "Budget Statement",
        "icon": "📊",
        "prompt_context": "Budget utilisation — GFR 2017, lapsing risk, re-appropriation",
    },
    "procurement": {
        "required_cols": ["item_description", "total_value", "method"],
        "display": "Procurement Register",
        "icon": "🛒",
        "prompt_context": "Procurement register — GeM preference GFR Rule 149, CVC guidelines",
    },
    "medical": {
        "required_cols": ["emp_name", "amount_claimed", "diagnosis"],
        "display": "Medical Claims",
        "icon": "🏥",
        "prompt_context": "Medical claims — CGHS / CS(MA) Rules, 45-day SLA",
    },
    "tour": {
        "required_cols": ["emp_name", "destination", "advance_drawn"],
        "display": "TA/DA Bills",
        "icon": "✈️",
        "prompt_context": "Tour advance — SR Rule 170, 15-day settlement mandate",
    },
    "contingency": {
        "required_cols": ["payee", "amount", "budget_head"],
        "display": "Contingency Bills",
        "icon": "🗂",
        "prompt_context": "Contingency vouchers — GFR Rule 154/163, TDS/GST compliance",
    },
    "audit": {
        "required_cols": ["para_no", "head", "risk_level"],
        "display": "Audit Observations",
        "icon": "🔍",
        "prompt_context": "Audit ATR — CVC guidelines, recovery recommendations",
    },
}


def _try_import_openpyxl():
    try:
        import openpyxl
        return openpyxl
    except ImportError:
        raise HTTPException(500, "openpyxl not installed — run: pip install openpyxl")


def _normalise_header(h: str) -> str:
    return str(h).strip().lower().replace(" ", "_").replace("-", "_")


def _detect_schema(headers: list[str]) -> Optional[str]:
    """Auto-detect which finance module this Excel file belongs to."""
    norm = set(_normalise_header(h) for h in headers)
    best, best_score = None, 0
    for key, meta in SCHEMA_TYPES.items():
        hits = sum(1 for col in meta["required_cols"] if col in norm)
        if hits > best_score:
            best, best_score = key, hits
    return best if best_score >= 2 else "generic"


def _parse_excel_bytes(content: bytes) -> dict:
    """Parse Excel bytes → {headers, rows, sheet_name, row_count}"""
    openpyxl = _try_import_openpyxl()
    wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    ws = wb.active

    rows_iter = ws.iter_rows(values_only=True)
    header_row = next(rows_iter, None)
    if not header_row:
        raise HTTPException(400, "Excel file appears empty")

    headers = [str(h).strip() if h is not None else f"Col{i}" for i, h in enumerate(header_row)]

    data_rows = []
    for row in rows_iter:
        row_dict = {}
        for col_idx, val in enumerate(row):
            if col_idx < len(headers):
                row_dict[headers[col_idx]] = str(val) if val is not None else ""
        if any(v.strip() for v in row_dict.values()):
            data_rows.append(row_dict)
        if len(data_rows) >= 500:  # cap for safety
            break

    wb.close()
    return {
        "headers": headers,
        "rows": data_rows,
        "sheet_name": ws.title,
        "row_count": len(data_rows),
    }


def _rows_to_summary_text(headers: list, rows: list, schema: str) -> str:
    """Convert parsed rows to a compact text summary for LLM."""
    lines = [f"Excel Sheet — Schema: {schema} | Rows: {len(rows)}"]
    lines.append("Columns: " + ", ".join(headers))
    lines.append("")

    # Compute numeric column stats
    numeric_stats = {}
    for h in headers:
        vals = []
        for row in rows:
            try:
                v = float(str(row.get(h, "")).replace(",", "").replace("₹", ""))
                vals.append(v)
            except Exception:
                pass
        if vals:
            numeric_stats[h] = {
                "min": min(vals), "max": max(vals),
                "sum": sum(vals), "avg": sum(vals) / len(vals),
                "count": len(vals),
            }

    if numeric_stats:
        lines.append("Numeric column statistics:")
        for col, stats in numeric_stats.items():
            lines.append(
                f"  {col}: min={stats['min']:,.0f}  max={stats['max']:,.0f}"
                f"  sum={stats['sum']:,.0f}  avg={stats['avg']:,.2f}"
            )
        lines.append("")

    # Status column analysis
    for h in headers:
        if "status" in h.lower() or "flag" in h.lower():
            from collections import Counter
            counts = Counter(row.get(h, "") for row in rows)
            lines.append(f"Status distribution ({h}):")
            for k, v in counts.most_common():
                lines.append(f"  {k}: {v}")
            lines.append("")

    # First 10 rows sample
    lines.append("Sample rows (first 10):")
    for row in rows[:10]:
        lines.append("  " + " | ".join(f"{k}: {v}" for k, v in list(row.items())[:8]))

    return "\n".join(lines)


def _build_analysis_prompt(schema: str, summary: str, user_question: str = "") -> str:
    meta = SCHEMA_TYPES.get(schema, {"prompt_context": "Government finance data"})
    q = user_question.strip() or "Perform a complete GFR-compliant compliance review."
    return (
        f"Finance-SAHAYAK Excel Analysis — {meta['prompt_context']}\n\n"
        f"{summary}\n\n"
        f"Finance Officer Question: {q}\n\n"
        f"Provide:\n"
        f"1. Executive summary (3-4 sentences)\n"
        f"2. Key statistics and patterns\n"
        f"3. Compliance issues / flags (with rule citations)\n"
        f"4. Action items prioritised by urgency\n"
        f"5. Recommendations with GFR / regulatory basis\n\n"
        f"Use markdown. Always end: *[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
    )


# ── Template workbooks ────────────────────────────────────────────
TEMPLATES = {
    "salary": {
        "headers": ["emp_id","emp_name","designation","pay_level","basic","da_35pct","hra_20pct","ta","gross","pf_12pct","nps_10pct","total_deductions","net_pay","bank_account","bank_name","status","remarks"],
        "sample": [["EMP001","SHRI RAMESH SHARMA","Scientist-D","10","67700","23695","13540","3600","108535","8124","6770","14894","93641","SBI XXXXXX4421","State Bank of India","Pending",""]],
        "display": "Salary Register",
    },
    "budget": {
        "headers": ["code","head_name","fy","allocation_lakhs","expenditure_lakhs","surrender_lakhs","utilisation_pct","balance_lakhs","remarks"],
        "sample": [["2202","Salaries & Wages","2025-26","484","362","0","74.8","122","On track"]],
        "display": "Budget Statement",
    },
    "procurement": {
        "headers": ["order_id","item_description","quantity","unit_rate","total_value","vendor","category","method","gem_bid_ref","finance_concurrence","status","remarks"],
        "sample": [["GEM/26/041","Servers Dell PowerEdge R750","4","420000","1680000","Dell India Pvt. Ltd.","IT Infrastructure","GeM","GEM-2026-04122","No","Pending",""]],
        "display": "Procurement Register",
    },
    "medical": {
        "headers": ["claim_id","emp_name","designation","hospital","diagnosis","admission_date","discharge_date","amount_claimed","amount_eligible","cghs_applicable","status","days_pending","documents","remarks"],
        "sample": [["MED/26/041","SHRI RAJESH SHARMA","Scientist-D","AIIMS Delhi","Cardiac Catheterization","05-Jan-2026","09-Jan-2026","84200","84200","Yes","Pending","79","Discharge Summary, Bills, CGHS Card",""]],
        "display": "Medical Claims",
    },
    "tour": {
        "headers": ["bill_id","emp_name","designation","destination","tour_from","tour_to","days","purpose","travel_mode","advance_drawn","actual_amount","adjustment","status","days_pending","remarks"],
        "sample": [["TA/26/089","SHRI RAJESH SHARMA","Scientist-D","Delhi","15-Mar-2026","17-Mar-2026","3","Ministry Review Meeting","Air","12000","14800","2800","Pending","4",""]],
        "display": "TA/DA Bills",
    },
    "contingency": {
        "headers": ["bill_id","budget_head","amount","payee","purpose","bill_date","sanction_no","quotations","gst_percent","tds_percent","status","audit_flag","remarks"],
        "sample": [["CB/26/112","Contingency — Office Supplies","18400","M/s Sharma Stationery","Stationery for Q4","15-Mar-2026","CDAC/AO/2026/412","1","18","0","Pending","No","GeM not available"]],
        "display": "Contingency Bills",
    },
}


def _create_template_workbook(schema: str) -> bytes:
    openpyxl = _try_import_openpyxl()
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter

    tmpl = TEMPLATES.get(schema)
    if not tmpl:
        raise HTTPException(404, f"No template for schema '{schema}'")

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = tmpl["display"]

    header_fill = PatternFill("solid", fgColor="1A2E25")
    header_font = Font(bold=True, color="34D399", size=10)
    sample_fill = PatternFill("solid", fgColor="0C1A14")
    thin = Side(border_style="thin", color="2E4038")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    # Header row
    for col_idx, h in enumerate(tmpl["headers"], 1):
        cell = ws.cell(row=1, column=col_idx, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = border
        ws.column_dimensions[get_column_letter(col_idx)].width = max(15, len(h) + 4)

    # Sample row
    for row_idx, sample_row in enumerate(tmpl["sample"], 2):
        for col_idx, val in enumerate(sample_row, 1):
            cell = ws.cell(row=row_idx, column=col_idx, value=val)
            cell.fill = sample_fill
            cell.font = Font(color="C9C4B8", size=9)
            cell.border = border

    ws.row_dimensions[1].height = 22

    # Instructions sheet
    ws2 = wb.create_sheet("Instructions")
    ws2["A1"] = f"Finance-SAHAYAK · {tmpl['display']} Template"
    ws2["A1"].font = Font(bold=True, size=12, color="10B981")
    ws2["A3"] = "Instructions:"
    ws2["A3"].font = Font(bold=True)
    instructions = [
        "1. Fill data in the first sheet starting from row 2 (row 1 = headers, do not modify).",
        "2. Keep column headers exactly as they are — the Excel Agent uses them to detect schema.",
        "3. Date format: DD-MMM-YYYY (e.g. 15-Mar-2026)",
        "4. Currency: plain numbers without ₹ or commas (e.g. 84200, not ₹84,200)",
        "5. Status values: Pending / Approved / Rejected / Paid / Settled / Held",
        "6. Upload via Finance-SAHAYAK → Excel Agent → Upload tab",
        f"7. This template covers: {tmpl['display']}",
        "",
        "Rules applied during analysis:",
        "  • GFR 2017 (General Financial Rules)",
        "  • 7th CPC (Pay Commission)",
        "  • CGHS / CS(MA) Medical Rules",
        "  • SR Rules (TA/DA)",
        "  • GeM procurement preference",
        "  • CVC transparency guidelines",
    ]
    for i, line in enumerate(instructions, 4):
        ws2[f"A{i}"] = line
        ws2[f"A{i}"].font = Font(size=10, color="C9C4B8" if line.startswith(" ") else "F8F5EE")

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()


# ── Routes ────────────────────────────────────────────────────────

@router.post("/upload")
async def upload_excel(
    file: UploadFile = File(...),
    question: str = Form(default=""),
    schema_hint: str = Form(default=""),
):
    """
    Upload an Excel file (.xlsx / .xls).
    Returns parsed preview, auto-detected schema, column stats,
    and an AI compliance analysis.
    """
    if not file.filename or not file.filename.lower().endswith((".xlsx", ".xls", ".xlsm")):
        raise HTTPException(400, "Please upload an Excel file (.xlsx or .xls)")

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:  # 10 MB cap
        raise HTTPException(413, "File too large (max 10 MB)")

    try:
        parsed = _parse_excel_bytes(content)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Excel parse error: {e}")
        raise HTTPException(400, f"Could not read Excel file: {e}")

    schema = schema_hint.strip() or _detect_schema(parsed["headers"])
    summary = _rows_to_summary_text(parsed["headers"], parsed["rows"], schema)

    # Compute numeric stats for frontend charts
    numeric_stats = {}
    for h in parsed["headers"]:
        vals = []
        for row in parsed["rows"]:
            try:
                v = float(str(row.get(h, "")).replace(",", "").replace("₹", ""))
                vals.append(v)
            except Exception:
                pass
        if vals:
            numeric_stats[h] = {
                "min": round(min(vals), 2),
                "max": round(max(vals), 2),
                "sum": round(sum(vals), 2),
                "avg": round(sum(vals) / len(vals), 2),
                "count": len(vals),
            }

    # Status distribution
    status_dist = {}
    for h in parsed["headers"]:
        if "status" in h.lower() or "risk" in h.lower() or "flag" in h.lower():
            from collections import Counter
            cnt = Counter(row.get(h, "—") for row in parsed["rows"])
            status_dist[h] = dict(cnt.most_common())

    # AI analysis
    ai_analysis = ""
    try:
        prompt = _build_analysis_prompt(schema, summary, question)
        ai_analysis = await query_ollama(message=prompt, history=[])
    except Exception as e:
        logger.warning(f"Ollama unavailable: {e}")
        meta = SCHEMA_TYPES.get(schema, {})
        ai_analysis = (
            f"## Excel Analysis — {meta.get('display', schema.title())} ({parsed['row_count']} rows)\n\n"
            f"**Ollama LLM offline** — showing structural analysis only.\n\n"
            f"**Columns detected:** {', '.join(parsed['headers'])}\n\n"
            f"**Auto-detected schema:** `{schema}`\n\n"
            f"**Numeric columns:** {', '.join(numeric_stats.keys())}\n\n"
            f"Start Ollama (`ollama serve`) for full GFR compliance analysis.\n\n"
            f"*[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
        )

    return {
        "filename": file.filename,
        "sheet_name": parsed["sheet_name"],
        "row_count": parsed["row_count"],
        "headers": parsed["headers"],
        "preview_rows": parsed["rows"][:50],   # first 50 for table display
        "schema": schema,
        "schema_display": SCHEMA_TYPES.get(schema, {}).get("display", schema.title()),
        "numeric_stats": numeric_stats,
        "status_distribution": status_dist,
        "ai_analysis": ai_analysis,
        "summary_text": summary,
    }


@router.post("/analyze")
async def reanalyze(payload: dict):
    """Re-run AI analysis on already-parsed data with a new question."""
    schema = payload.get("schema", "generic")
    summary = payload.get("summary_text", "")
    question = payload.get("question", "")

    if not summary:
        raise HTTPException(400, "summary_text required")

    prompt = _build_analysis_prompt(schema, summary, question)
    try:
        text = await query_ollama(message=prompt, history=[])
    except Exception:
        text = "⚠️ Ollama offline. Start with `ollama serve` and retry."

    return {"ai_analysis": text}


@router.get("/templates")
async def list_templates():
    """List available blank Excel templates."""
    return {
        "templates": [
            {"key": k, "display": v["display"], "cols": len(v["headers"])}
            for k, v in TEMPLATES.items()
        ]
    }


@router.get("/templates/{schema}")
async def download_template(schema: str):
    """Download a blank Excel template for the given schema."""
    xlsx_bytes = _create_template_workbook(schema)
    tmpl = TEMPLATES.get(schema, {})
    filename = f"finance_sahayak_{schema}_template.xlsx"
    return StreamingResponse(
        io.BytesIO(xlsx_bytes),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
