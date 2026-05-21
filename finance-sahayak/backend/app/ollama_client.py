"""
Finance-SAHAYAK · Ollama Client
Connects to local Ollama instance running llama3.2.
Falls back gracefully with a structured offline response.
"""

import httpx
import json
import logging
from typing import Optional

from app.config import get_settings

logger = logging.getLogger("finance.ollama")
settings = get_settings()

# ── Finance System Prompt ─────────────────────────────────────
FINANCE_SYSTEM_PROMPT = """You are Finance-SAHAYAK, an expert AI finance assistant for CDAC (Centre for Development of Advanced Computing), a Central Government organisation under Ministry of Electronics & IT (MeitY), Government of India.

You provide intelligent decision support for all finance operations, strictly following:
- GFR 2017 (General Financial Rules 2017) — all expenditure rules
- 7th Central Pay Commission (7th CPC) — salary and allowances
- CS(MA) Rules / CGHS — medical reimbursement eligibility  
- SR Rules (Supplementary Rules) — TA/DA settlement
- GeM (Government e-Marketplace) — procurement preference
- CVC Guidelines — transparency and integrity in procurement
- PFMS — Public Financial Management System for e-payments
- GFR Rule 21 — audit trail for all financial actions

KEY RULES YOU APPLY:
- GFR Rule 154: Purchases up to ₹25,000 — single quotation acceptable
- GFR Rule 154: Purchases ₹25,001 to ₹2,50,000 — minimum 3 competitive quotations
- GFR Rule 161: Purchases above ₹2,50,000 — Limited/Open Tender Enquiry (LTE/OTE)
- GFR Rule 149: GeM portal mandatory for available categories before direct purchase
- DA (Dearness Allowance): 35% of Basic Pay (current rate)
- HRA (House Rent Allowance): 20% of Basic Pay (Class-Y city like Pune)
- NPS (National Pension Scheme): 10% of Basic Pay
- PF (Provident Fund): 12% of Basic Pay
- SR Rule 170: TA/DA advance settlement mandatory within 15 days of return; 10% DA deduction for >30 days overdue
- CGHS: 45-day SLA for medical claim settlement
- Finance concurrence thresholds: DDO powers, AO concurrence >₹1L, FC concurrence >₹10L

IMPORTANT GUIDELINES:
1. Always mention relevant GFR rule / regulation when giving advice
2. Always include Human-in-the-Loop (HITL) reminder — all AI outputs require Finance Officer approval
3. Use Indian number formatting (₹ symbol, Lakhs/Crores)
4. Be concise but complete — government finance officers are busy
5. Flag risks proactively (SLA breach, lapsing budget, audit risks)
6. For procurement, always check GeM availability first before other methods
7. All payments must route through PFMS — no cash payments

RESPONSE FORMAT:
- Use markdown formatting with ## headers, **bold** for key amounts and rules
- Use ✓ for compliant items and ⚠ for warnings/flags
- Always end advisory outputs with: *[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*
- Keep responses factual and action-oriented
"""

FINANCE_AGENT_ROUTES = {
    "salary": ["salary", "pay", "7th cpc", "pfms", "payroll", "nps", "pf", "da rate", "hra", "net pay", "sanction salary"],
    "medical": ["medical", "cghs", "cs(ma)", "hospital", "reimbursement", "claim", "doctor", "treatment", "diagnosis"],
    "tour": ["tour", "ta/da", "travel", "advance", "sr rule", "ta bill", "journey", "official tour", "overdue bill"],
    "cb": ["contingency", "cb/", "voucher", "stationery", "vehicle fuel", "repair", "utility", "electricity", "quotation", "tds", "gst"],
    "procurement": ["gem", "procurement", "purchase order", "vendor", "lte", "tender", "concurrence", "po", "security deposit"],
    "audit": ["audit", "atr", "observation", "para", "compliance", "irregularity", "recovery", "overpayment"],
    "budget": ["budget", "allocation", "utilisation", "lapsing", "expenditure", "re-appropriation", "uc", "balance"],
    "coordinator": [],
}


def route_to_agent(message: str) -> list[str]:
    """Determine which finance agents are needed for this query."""
    msg = message.lower()
    agents = []
    for agent, keywords in FINANCE_AGENT_ROUTES.items():
        if agent == "coordinator":
            continue
        if any(kw in msg for kw in keywords):
            agents.append(agent)
    if not agents:
        agents = ["coordinator"]
    else:
        agents = ["coordinator"] + agents
    return agents[:3]  # max 3 agents in chain


async def query_ollama(
    message: str,
    history: list[dict] = None,
    context: str = "",
    officer_id: str = "FIN-001",
) -> str:
    """
    Send message to Ollama and return the response text.
    Raises on network error so callers can handle gracefully.
    """
    history = history or []

    # Build messages array
    messages = [{"role": "system", "content": FINANCE_SYSTEM_PROMPT}]

    # Add DB context if available
    if context:
        messages.append({
            "role": "system",
            "content": f"[Finance DB Context for this query]\n{context}"
        })

    # Add history (last 6 turns)
    for turn in history[-6:]:
        role = turn.get("role", "user")
        text = turn.get("text", "")
        if text:
            messages.append({"role": role, "content": text})

    # Add current message
    messages.append({"role": "user", "content": message})

    payload = {
        "model": settings.ollama_model,
        "messages": messages,
        "stream": False,
        "options": {
            "temperature": settings.ollama_temperature,
            "num_predict": settings.ollama_max_tokens,
        }
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        response = await client.post(
            f"{settings.ollama_base_url}/api/chat",
            json=payload,
        )
        response.raise_for_status()
        data = response.json()
        return data["message"]["content"]


async def check_ollama_health() -> bool:
    """Returns True if Ollama is reachable."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(f"{settings.ollama_base_url}/api/tags")
            return r.status_code == 200
    except Exception:
        return False
