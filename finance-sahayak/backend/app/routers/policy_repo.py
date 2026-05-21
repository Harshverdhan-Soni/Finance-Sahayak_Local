"""
Finance-SAHAYAK · Policy Repository Router
Mirrors SAHAYAK-AI pattern exactly:
  - Built-in rules always available (GFR, 7th CPC, CGHS, SR Rules, GeM, CVC)
  - User documents stored in  backend/docs/policy/
  - Auto-loaded on startup; chunked for search
  - /api/policy/files    GET  — list uploaded docs
  - /api/policy/upload   POST — upload PDF/DOCX/TXT → save + index
  - /api/policy/reload   POST — reload all docs from folder
  - /api/policy/chat     POST — Q&A (built-in rules + uploaded docs)  ← used by main agent
  - /api/policy/files/{filename} DELETE
  - /api/policy/categories  GET
  - /api/policy/search      GET
  - /api/policy/rules/{cat} GET
  - /api/policy/{id}        GET
  - /api/policy/ask         POST
"""

import io
import os
import re
import logging
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, UploadFile, HTTPException, Query
from pydantic import BaseModel

from app.ollama_client import query_ollama
from app.config import get_settings

logger = logging.getLogger("finance.policy")
router = APIRouter(prefix="/api/policy", tags=["policy-repository"])
settings = get_settings()

# ── Docs folder (mirrors SAHAYAK-AI: backend/docs/policy/) ────────
BASE_DIR   = Path(__file__).resolve().parent.parent.parent   # backend/
POLICY_DIR = BASE_DIR / "docs" / "policy"
POLICY_DIR.mkdir(parents=True, exist_ok=True)

# ── In-memory doc store ───────────────────────────────────────────
# filename → { filename, size_kb, chunks: [str], full_text: str }
_uploaded_docs: dict[str, dict] = {}


# ── Text extraction helpers ───────────────────────────────────────
def _extract_text_from_file(path: Path) -> str:
    ext = path.suffix.lower()
    try:
        if ext == ".txt" or ext == ".md":
            return path.read_text(encoding="utf-8", errors="replace")
        elif ext == ".pdf":
            try:
                from pypdf import PdfReader
                reader = PdfReader(str(path))
                return "\n".join(p.extract_text() or "" for p in reader.pages)
            except ImportError:
                try:
                    import subprocess
                    result = subprocess.run(["pdftotext", str(path), "-"], capture_output=True)
                    return result.stdout.decode("utf-8", errors="replace")
                except Exception:
                    return f"[PDF: {path.name} — install pypdf to extract text: pip install pypdf]"
        elif ext in (".docx", ".doc"):
            try:
                import docx
                doc = docx.Document(str(path))
                return "\n".join(p.text for p in doc.paragraphs)
            except ImportError:
                return f"[DOCX: {path.name} — install python-docx to extract text: pip install python-docx]"
        else:
            return path.read_text(encoding="utf-8", errors="replace")
    except Exception as e:
        return f"[Could not read {path.name}: {e}]"


def _chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> list[str]:
    """Split text into overlapping chunks for search."""
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    chunks = []
    current = []
    current_len = 0
    for para in paragraphs:
        if current_len + len(para) > chunk_size and current:
            chunks.append("\n\n".join(current))
            # Keep last paragraph for overlap
            current = current[-1:] if len(current) > 1 else []
            current_len = sum(len(p) for p in current)
        current.append(para)
        current_len += len(para)
    if current:
        chunks.append("\n\n".join(current))
    return chunks or [text[:chunk_size]]


def _load_doc(path: Path) -> dict:
    text   = _extract_text_from_file(path)
    chunks = _chunk_text(text)
    return {
        "filename":  path.name,
        "path":      str(path),
        "size_kb":   round(path.stat().st_size / 1024, 1),
        "chunks":    chunks,
        "chunk_count": len(chunks),
        "full_text": text,
    }


def _load_folder() -> list[str]:
    """Load all docs from POLICY_DIR into memory."""
    loaded = []
    for ext in ("*.pdf", "*.docx", "*.doc", "*.txt", "*.md"):
        for path in POLICY_DIR.glob(ext):
            try:
                _uploaded_docs[path.name] = _load_doc(path)
                loaded.append(path.name)
                logger.info(f"Policy loaded: {path.name}")
            except Exception as e:
                logger.warning(f"Could not load {path.name}: {e}")
    return loaded


def _search_uploaded_docs(query: str, top_n: int = 3) -> list[str]:
    """Simple keyword search across uploaded doc chunks."""
    if not _uploaded_docs:
        return []
    q_words = set(query.lower().split())
    scored  = []
    for fname, doc in _uploaded_docs.items():
        for chunk in doc["chunks"]:
            cl = chunk.lower()
            score = sum(1 for w in q_words if w in cl)
            if score > 0:
                scored.append((score, f"[{fname}]\n{chunk}"))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [c for _, c in scored[:top_n]]


# ── Auto-load on import ───────────────────────────────────────────
_load_folder()


# ══════════════════════════════════════════════════════════════════
#  Built-in policy database (always available, no upload needed)
# ══════════════════════════════════════════════════════════════════
POLICY_DB = [
    {"id":"gfr-154","category":"procurement","act":"GFR 2017","rule_no":"Rule 154","title":"Procurement Thresholds & Quotation Requirements","summary":"Up to ₹25,000: single quotation. ₹25,001–₹2,50,000: 3 competitive quotations. Above ₹2,50,000: LTE/OTE mandatory.","full_text":"""Rule 154 — Procurement of Goods and Services

(1) Up to ₹25,000: Single quotation from a reliable supplier is sufficient.
(2) ₹25,001 to ₹2,50,000: Minimum THREE competitive quotations mandatory. Select L1.
(3) Above ₹2,50,000: Limited Tender Enquiry (LTE) or Open Tender Enquiry (OTE) mandatory.

Finance Concurrence:
    Above ₹1 Lakh:  Accounts Officer (AO) concurrence required
    Above ₹10 Lakh: Finance Controller (FC) concurrence required
    Above ₹1 Crore: Financial Advisor (FA) concurrence required

GeM Preference (GFR Rule 149):
    Check GeM availability BEFORE any procurement. GeM is mandatory where available.

Security Deposit: 5–10% of contract value for contracts above ₹50,000.
All payments via PFMS — no cash above ₹10,000.""","tags":["procurement","quotation","tender","gem","purchase","gfr"],"applicability":"All Central Government Ministries / Departments"},
    {"id":"gfr-149","category":"procurement","act":"GFR 2017","rule_no":"Rule 149","title":"GeM Mandatory Procurement","summary":"GeM procurement is mandatory for all categories available on the portal. Bypassing GeM is a GFR violation.","full_text":"""Rule 149 — Government e-Marketplace (GeM)

All Ministries/Departments must procure goods/services available on GeM through GeM only.
Prior to any procurement: check GeM availability and document the outcome.
If not on GeM: record GeM non-availability certificate before direct procurement.

Penalty: Bypassing GeM for available items = irregularity under GFR Rule 21.
         CAG / Internal Audit may raise a para; recovery from officer possible.

GeM Mandatory Categories (indicative):
  IT Hardware, Office Furniture, Vehicles (non-specialized), Air Tickets,
  Cleaning/Security/Manpower services, Printing, Stationery.""","tags":["gem","procurement","mandatory","marketplace"],"applicability":"All Central Government procuring entities"},
    {"id":"gfr-21","category":"audit","act":"GFR 2017","rule_no":"Rule 21","title":"Finance Officer Accountability & Audit Trail","summary":"Every Finance Officer is personally liable for losses from irregularity. All financial actions require an auditable trail.","full_text":"""Rule 21 — Responsibility for Loss

Every Government servant dealing with public money is personally responsible for any loss from irregularity or negligence.

Finance Officers must ensure:
  (a) All expenditure has prior sanction from competent authority
  (b) All bills supported by vouchers and acquittances
  (c) Payments made only to entitled persons
  (d) Audit trail maintained for all financial transactions

AI Advisory: All AI-generated recommendations require Finance Officer / DDO approval before action.""","tags":["audit","accountability","responsibility","gfr"],"applicability":"All Government Servants handling public funds"},
    {"id":"gfr-163","category":"contingency","act":"GFR 2017","rule_no":"Rule 163","title":"Contingency Voucher & Record Requirements","summary":"All contingency expenditure requires sanction, vouchers, GST invoices and TDS documentation.","full_text":"""Rule 163 — Contingency Expenditure

Every contingency item requires a sanction order from DDO or competent authority.

Vouchers must contain: Date + sequential number, payee name/address, nature of expenditure, budget head, GST Invoice (if applicable), TDS details.

Petty Cash: ₹10,000 per transaction limit. Above this: RTGS/NEFT via PFMS mandatory.

TDS Requirements:
  Professional Services: 10% (Section 194J)
  Contractors:           2%  (Section 194C)
  Rent > ₹2.4L/year:    10% (Section 194I)
  Deposit by 7th of following month.""","tags":["contingency","voucher","tds","gst","gfr"],"applicability":"All DDOs and Finance Officers"},
    {"id":"7cpc-da","category":"salary","act":"7th CPC","rule_no":"DA Order 2024","title":"Dearness Allowance — Current Rate","summary":"DA is 50% of Basic Pay (effective January 2024). Revised bi-annually (January and July).","full_text":"""Dearness Allowance (DA) — 7th CPC

Current Rate: 50% of Basic Pay (effective January 2024)
Revised bi-annually: January and July each year.

DA = 50% × Basic Pay
Example: Basic ₹67,700 → DA = ₹33,850

DA at 50% triggers merger rules:
  • Gratuity calculation: Basic + DA
  • HRA: recalculated at revised rates (X:30%, Y:20%, Z:10%)
  • NPS: 10% of (Basic + DA) — both employee and employer

NPS deduction: 10% of (Basic + DA)
PF (pre-2004 employees): 12% of Basic Pay only""","tags":["da","dearness allowance","salary","7cpc"],"applicability":"All Central Government regular employees"},
    {"id":"7cpc-hra","category":"salary","act":"7th CPC","rule_no":"HRA Order 2017","title":"House Rent Allowance — City Classification","summary":"X cities (Delhi, Mumbai etc): 27% of Basic. Y cities (Pune, etc): 18%. Z: 9%. Post DA merger: X=30%, Y=20%, Z=10%.","full_text":"""House Rent Allowance (HRA) — 7th CPC

City Classification:
  X Cities (>50 lakh population): 27% of Basic Pay → 30% post DA-50% merger
    Delhi, Mumbai, Chennai, Kolkata, Hyderabad, Bengaluru

  Y Cities (5–50 lakh): 18% of Basic Pay → 20% post DA-50% merger
    Pune, Ahmedabad, Surat, Jaipur, Lucknow, Kanpur, Nagpur, Indore, Bhopal,
    Patna, Vadodara, Coimbatore, Agra, Nashik, Faridabad, Ghaziabad, etc.

  Z Cities (all others): 9% of Basic Pay → 10% post DA-50% merger

CDAC Pune: Y City → HRA = 18% (or 20% post merger)

Conditions: Not entitled if in Government accommodation.
PAN of landlord mandatory for rent > ₹1 lakh/year.""","tags":["hra","house rent","salary","7cpc","city"],"applicability":"Central Government employees not in Government quarters"},
    {"id":"7cpc-pay-matrix","category":"salary","act":"7th CPC","rule_no":"Pay Matrix 2016","title":"Pay Matrix — Levels and Basic Pay","summary":"18 levels. Key CDAC levels: L7=₹44,900, L8=₹47,600, L10=₹56,100, L11=₹67,700, L12=₹78,800. Annual increment: 3% on 1 July.","full_text":"""7th CPC Pay Matrix — Key Levels

Level 6  (GP 4200): ₹35,400 – ₹1,12,400  — Tech Assistants, LDCs
Level 7  (GP 4600): ₹44,900 – ₹1,42,400  — Sr. Tech Assistants
Level 8  (GP 4800): ₹47,600 – ₹1,51,100  — Admin Officers
Level 10 (GP 5400): ₹56,100 – ₹1,77,500  — Scientist-B
Level 11 (GP 6600): ₹67,700 – ₹2,08,700  — Scientist-C / Dy. Director
Level 12 (GP 7600): ₹78,800 – ₹2,09,200  — Scientist-D / Director
Level 13 (GP 8700): ₹1,23,100 – ₹2,15,900 — Scientist-E / DDG
Level 14 (GP 10000): ₹1,44,200 – ₹2,18,200 — Scientist-F / DG

Annual Increment: 3% of Basic Pay, rounded to next ₹100, on 1 July.
MACP: Financial upgradation after 10, 20, 30 years of service.""","tags":["pay matrix","level","salary","7cpc","basic pay"],"applicability":"Central Government employees recruited after 01-01-2004"},
    {"id":"cghs-rules","category":"medical","act":"CS(MA) Rules / CGHS","rule_no":"CS(MA) Rule 5","title":"Medical Reimbursement — CGHS & CS(MA) Rules","summary":"CGHS: cashless at empanelled hospitals, reimbursement at CGHS rates. CS(MA): Govt hospital rates cap. SLA: 45 days settlement.","full_text":"""Medical Reimbursement — CGHS and CS(MA) Rules

CGHS Beneficiaries:
  • Cashless at CGHS empanelled hospitals
  • Reimbursement at CGHS package rates (not actual bill)
  • CGHS card mandatory

CS(MA) Rules (non-CGHS stations):
  • Reimbursement at Government hospital rates
  • Emergency at private: reimbursable up to Govt rate
  • Non-emergency non-empanelled: prior sanction required

SLA: Bill submission within 6 months of discharge.
     DDO/AO processing: within 45 days.
     Payment via PFMS within 3 days of approval.

Mandatory documents:
  ✓ Original discharge summary (hospital-stamped)
  ✓ Original itemised bills/receipts
  ✓ CGHS card copy
  ✓ Referral letter (for specialists)
  ✓ OT notes (for surgeries)""","tags":["medical","cghs","cs(ma)","reimbursement","hospital","sla"],"applicability":"Central Government employees and eligible dependents"},
    {"id":"sr-170","category":"tour","act":"SR Rules","rule_no":"SR Rule 170","title":"TA/DA Advance Settlement — 15-Day Mandate","summary":"Tour advance must be settled within 15 days of return. After 30 days: 10% DA deducted as penal recovery. No second advance until previous is adjusted.","full_text":"""SR Rule 170 — Tour Advance Adjustment

Timeline:
  15 days: Submit adjustment bill after return from tour
  30 days: If unsettled → 10% DA deducted per day as penal recovery

Penal Deduction = 10% × DA daily rate × overdue days

TA Entitlements:
  Level 6–8:  Economy air + AC-2 rail + ₹300/day DA
  Level 9–11: Economy air + AC-1 + ₹450/day DA
  Level 12–13: Business (domestic) + First Class + ₹500/day DA
  Level 14+:  Business + ₹600/day DA

Rules:
  • Second advance NOT allowed until previous advance adjusted
  • DDO must check outstanding advances before drawing
  • Mileage: Car ₹24/km, Motorcycle ₹12/km""","tags":["ta/da","tour","advance","sr rule","settlement","recovery"],"applicability":"All Central Government employees on official tour"},
    {"id":"pfms-payments","category":"payment","act":"PFMS Guidelines","rule_no":"MoF OM 2018","title":"PFMS — All Payments via e-Payment","summary":"All Central Government payments must go through PFMS. Cash above ₹10,000 prohibited. Bank accounts must be pre-validated.","full_text":"""PFMS — Payment Rules

All Central Government payments via PFMS (Public Financial Management System).
No cash payments above ₹10,000.

Bank Account Validation: Register in PFMS with IFSC + account number before payment.

Payroll via PFMS:
  1. Salary file in prescribed format
  2. Upload to PFMS by DDO
  3. Authorised by Drawing Officer
  4. Countersigned by PAO
  5. Electronic payment to bank

Reconciliation: Monthly PFMS reconciliation with cashbook.
Annual: Utilisation Certificates (UC) for all grants.""","tags":["pfms","payment","salary","e-payment","bank","rtgs"],"applicability":"All Central Government DDOs and Finance Officers"},
    {"id":"cvc-procurement","category":"integrity","act":"CVC Guidelines","rule_no":"CVC Circular 2020","title":"CVC — Procurement Integrity & Anti-Split Rules","summary":"Split procurement to avoid thresholds is prohibited. Tender committee mandatory above ₹2.5L. All tenders above ₹10L on CPPP.","full_text":"""CVC — Procurement Integrity

Anti-Split Rule: Splitting orders to avoid competitive bidding (e.g. 5×₹24,000 instead of 1×₹1,20,000) is a serious CVC violation.

Tender Committee:
  Above ₹2.5 Lakh:  3-member minimum
  Above ₹10 Lakh:   Senior officer as chair
  Above ₹1 Crore:   Finance Controller as member mandatory

CPPP: All tenders above ₹10 lakh must be published on Central Public Procurement Portal.

Conflict of Interest: Officer who prepares specification cannot be on evaluation committee.
Whistleblower: CVC Helpline 1800-11-0180.""","tags":["cvc","procurement","integrity","transparency","tender","split"],"applicability":"All Central Government procuring entities"},
    {"id":"gem-process","category":"procurement","act":"GeM Guidelines","rule_no":"GeM OM 2023","title":"GeM Procurement — Direct Purchase, L1, Bidding","summary":"Direct Purchase up to ₹25,000. L1 purchase ₹25,001–₹5L. Bidding above ₹5L. Reverse auction mandatory above ₹10L.","full_text":"""GeM Procurement Process

1. Direct Purchase (up to ₹25,000): Select lowest-price seller. No bidding.
2. L1 Purchase (₹25,001 to ₹5,00,000): Compare all sellers; order from L1. No negotiation.
3. Bidding (above ₹5,00,000): Create bid → invite registered sellers → award to compliant L1.

Reverse Auction: Mandatory for bids above ₹10,00,000. Minimum 1 hour duration.
MSME Preference: Price preference up to 15% for MSME vendors.
Payment: Within 10 days of delivery confirmation. Late payment: 1.5%/month interest.""","tags":["gem","procurement","bidding","l1","msme","reverse auction"],"applicability":"All Government entities procuring through GeM"},
]

CATEGORIES = {
    "procurement": {"label":"Procurement & GeM",     "icon":"🛒","color":"#3B82F6"},
    "salary":      {"label":"Salary & Pay (7th CPC)","icon":"💰","color":"#10B981"},
    "medical":     {"label":"Medical (CGHS/CS(MA))", "icon":"🏥","color":"#EF4444"},
    "tour":        {"label":"Tour & TA/DA (SR Rules)","icon":"✈️","color":"#D97706"},
    "contingency": {"label":"Contingency (GFR)",     "icon":"🗂","color":"#A78BFA"},
    "audit":       {"label":"Audit (GFR/CAG)",       "icon":"🔍","color":"#F59E0B"},
    "payment":     {"label":"PFMS & Payments",       "icon":"🏦","color":"#14B8A6"},
    "integrity":   {"label":"CVC Integrity",         "icon":"⚖️","color":"#64748B"},
}


def _search_builtin(query: str, category: str = "") -> list:
    q = query.lower()
    results = []
    for p in POLICY_DB:
        if category and p["category"] != category:
            continue
        score = 0
        if q in p["title"].lower():   score += 10
        if q in p["rule_no"].lower(): score += 8
        if q in p["act"].lower():     score += 6
        if q in p["summary"].lower(): score += 4
        for tag in p["tags"]:
            if q in tag: score += 3
        if q in p["full_text"].lower(): score += 2
        if score > 0:
            results.append({**p, "_score": score})
    results.sort(key=lambda x: x["_score"], reverse=True)
    return results


def _build_policy_context(query: str) -> tuple[str, list]:
    """
    Build context for the LLM:
    1. Top matching built-in rules
    2. Top matching uploaded doc chunks
    Returns (context_text, sources_list)
    """
    builtin_matches = _search_builtin(query)[:3]
    uploaded_chunks = _search_uploaded_docs(query, top_n=3)

    parts = []
    sources = []

    for p in builtin_matches:
        parts.append(f"=== {p['act']} {p['rule_no']}: {p['title']} ===\n{p['full_text']}")
        sources.append(f"{p['act']} {p['rule_no']}")

    for chunk in uploaded_chunks:
        parts.append(f"=== Uploaded Policy Document ===\n{chunk}")
        fname = chunk.split("\n")[0].strip("[]")
        if fname not in sources:
            sources.append(fname)

    return "\n\n".join(parts), sources


# ══════════════════════════════════════════════════════════════════
#  API Routes
# ══════════════════════════════════════════════════════════════════

@router.get("/files")
async def list_policy_files():
    """List uploaded user policy documents — mirrors SAHAYAK-AI."""
    files = [
        {
            "filename":  doc["filename"],
            "size_kb":   doc["size_kb"],
            "chunks":    doc["chunk_count"],
            "status":    "active",
        }
        for doc in _uploaded_docs.values()
    ]
    return {"files": files, "count": len(files), "docs_folder": str(POLICY_DIR)}


@router.post("/upload")
async def upload_policy_doc(file: UploadFile = File(...)):
    """
    Upload a policy document (PDF/DOCX/TXT).
    Saves to backend/docs/policy/ and indexes it.
    Mirrors SAHAYAK-AI /api/policy/upload.
    """
    fname = file.filename or "policy.pdf"
    ext   = fname.rsplit(".", 1)[-1].lower()
    if ext not in ("pdf","docx","doc","txt","md"):
        raise HTTPException(400, "Only PDF, Word (.docx), or Text files supported")

    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 50 MB)")

    dest = POLICY_DIR / fname
    dest.write_bytes(content)

    try:
        doc = _load_doc(dest)
        _uploaded_docs[fname] = doc
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(400, f"Could not index document: {e}")

    return {
        "filename": fname,
        "size_kb":  doc["size_kb"],
        "chunks":   doc["chunk_count"],
        "saved_to": str(dest),
        "message":  f"Document indexed — {doc['chunk_count']} searchable sections",
    }


@router.post("/reload")
async def reload_policy_folder():
    """Reload all docs from backend/docs/policy/ — mirrors SAHAYAK-AI."""
    _uploaded_docs.clear()
    loaded = _load_folder()
    return {"count": len(loaded), "loaded": loaded, "docs_folder": str(POLICY_DIR)}


@router.delete("/files/{filename}")
async def delete_policy_doc(filename: str):
    _uploaded_docs.pop(filename, None)
    path = POLICY_DIR / filename
    if path.exists():
        path.unlink()
    return {"deleted": filename}


class PolicyChatRequest(BaseModel):
    message: str
    history: list[dict] = []


@router.post("/chat")
async def policy_chat(req: PolicyChatRequest):
    """
    Main Policy Agent chat endpoint.
    Called by:
      - PolicyRepository.jsx directly
      - The main Finance-SAHAYAK /api/chat when it detects policy keywords
    Mirrors SAHAYAK-AI /api/policy/chat.
    """
    context, sources = _build_policy_context(req.message)
    policy_used = bool(context)

    prompt = (
        "You are Finance-SAHAYAK's Policy Expert — specialist in Indian Central Government finance rules.\n\n"
        + (f"POLICY REFERENCE:\n{context}\n\n" if context else "")
        + f"Finance Officer Question: {req.message}\n\n"
        "Provide:\n1. Direct answer with rule citation\n2. Specific limits/timelines\n"
        "3. Compliance action steps\n4. Audit risk if applicable\n\n"
        "Use markdown. Cite rule numbers explicitly.\n"
        "*[Policy Advisory — verify current circulars before action]*"
    )

    try:
        answer = await query_ollama(message=prompt, history=[], officer_id="POLICY-AGENT")
    except Exception as e:
        if sources:
            p = _search_builtin(req.message)
            if p:
                answer = (
                    f"## {p[0]['act']} — {p[0]['rule_no']}\n\n"
                    f"**{p[0]['title']}**\n\n{p[0]['summary']}\n\n"
                    f"---\n{p[0]['full_text'][:1000]}\n\n"
                    f"*(Ollama offline — raw policy text shown)*"
                )
            else:
                answer = f"⚠️ Ollama offline. Start `ollama serve` and retry.\n\nSources found: {', '.join(sources)}"
        else:
            answer = "⚠️ Ollama offline and no matching policy found. Start `ollama serve` and retry."

    return {
        "answer":      answer,
        "sources":     sources,
        "policy_used": policy_used,
        "uploaded_docs_searched": len(_uploaded_docs),
    }


# ── Browse / Search routes ────────────────────────────────────────

@router.get("/categories")
async def list_categories():
    counts = {}
    for p in POLICY_DB:
        counts[p["category"]] = counts.get(p["category"], 0) + 1
    return {
        "categories": [
            {**v, "key": k, "count": counts.get(k, 0)}
            for k, v in CATEGORIES.items()
        ],
        "total_policies": len(POLICY_DB),
        "uploaded_docs": len(_uploaded_docs),
    }


@router.get("/search")
async def search_policies(
    q: str = Query(..., min_length=2),
    category: str = Query(default=""),
):
    results = _search_builtin(q, category)
    return {
        "query":   q,
        "results": [
            {"id":r["id"],"act":r["act"],"rule_no":r["rule_no"],
             "title":r["title"],"summary":r["summary"],
             "category":r["category"],"tags":r["tags"],
             "applicability":r["applicability"]}
            for r in results
        ],
        "count": len(results),
    }


@router.get("/rules/{category}")
async def rules_by_category(category: str):
    policies = [p for p in POLICY_DB if p["category"] == category]
    return {
        "category": category,
        "meta": CATEGORIES.get(category, {}),
        "policies": [
            {"id":p["id"],"act":p["act"],"rule_no":p["rule_no"],
             "title":p["title"],"summary":p["summary"],
             "tags":p["tags"],"applicability":p["applicability"]}
            for p in policies
        ],
        "count": len(policies),
    }


@router.get("/{policy_id}")
async def get_policy(policy_id: str):
    p = next((p for p in POLICY_DB if p["id"] == policy_id), None)
    if not p:
        raise HTTPException(404, f"Policy '{policy_id}' not found")
    return p


class PolicyAskRequest(BaseModel):
    question: str
    category: str = ""
    policy_ids: list[str] = []


@router.post("/ask")
async def ask_policy(req: PolicyAskRequest):
    """AI Q&A grounded in policy database + uploaded docs."""
    if not req.question.strip():
        raise HTTPException(400, "Question cannot be empty")
    context, sources = _build_policy_context(req.question)
    prompt = (
        "You are Finance-SAHAYAK's Policy Expert.\n\n"
        + (f"POLICY REFERENCE:\n{context}\n\n" if context else "")
        + f"Question: {req.question}\n\n"
        "Answer precisely with rule citations, limits, timelines, and compliance steps.\n"
        "*[Policy Advisory — Finance Officer verification of current circulars mandatory]*"
    )
    try:
        answer = await query_ollama(message=prompt, history=[], officer_id="POLICY-AGENT")
    except Exception:
        answer = "⚠️ Ollama offline. Start `ollama serve` and retry."

    return {
        "question": req.question,
        "answer":   answer,
        "sources":  [
            {"id":p["id"],"act":p["act"],"rule_no":p["rule_no"],"title":p["title"]}
            for p in _search_builtin(req.question)[:3]
        ],
    }
