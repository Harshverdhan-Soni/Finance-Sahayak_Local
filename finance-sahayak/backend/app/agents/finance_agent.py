"""
Finance-SAHAYAK · Finance Agent
Mirrors SAHAYAK-AI routing pattern:
  1. Policy keywords  → Policy Agent  (/api/policy/chat internal call)
  2. Excel keywords   → Excel Agent   (/api/excel/chat internal call)
  3. Default          → Finance DB + Ollama
"""
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.ollama_client import query_ollama, route_to_agent
from app.models.finance import (
    FsEmployee, FsSalaryRecord, FsMedicalClaim, FsTourBill,
    FsContingencyBill, FsProcurementOrder,
    FsBudgetHead, FsAuditObservation, FsAuditLog
)

logger = logging.getLogger("finance.agent")

# ── Keyword lists — same approach as SAHAYAK-AI callBackend() ────
POLICY_KEYWORDS = [
    "policy","rule","gfr","cghs","leave rule","ta/da","tour policy",
    "compliance","regulation","eligible","entitled","circular","guideline",
    "as per","allowed","permitted","violation","penalty","section","clause",
    "act","schedule","annexure","7th cpc","sr rule","gem rule","pfms rule",
    "cvc","procurement rule","how many days","what is the rate","what is the limit",
]

EXCEL_KEYWORDS = [
    "excel","csv","file","sheet","spreadsheet","column","row","upload",
    "salary sheet","total","average","sum","loaded file","register",
    "show me the data","analyse the","analyze the","from the file",
]


async def run_finance_agent(message: str, history: list, officer_id: str, db: AsyncSession = None) -> dict:
    msg_lower = message.lower()

    # ── 1. Policy route ──────────────────────────────────────────
    is_policy = any(k in msg_lower for k in POLICY_KEYWORDS)
    if is_policy:
        try:
            from app.routers.policy_repo import policy_chat, PolicyChatRequest
            req = PolicyChatRequest(
                message=message,
                history=[{"role": h.get("role","user"), "text": h.get("text","")} for h in history[-6:]],
            )
            result = await policy_chat(req)
            if result.get("policy_used"):
                sources = result.get("sources", [])
                source_tag = f"\n\n---\n📋 *Policy sources: {', '.join(sources)}*" if sources else ""
                return {
                    "response":    result["answer"] + source_tag,
                    "agent_chain": ["policy_agent"],
                    "tool_calls":  [{"tool":"policy_search","args":{"query":message},"result":f"{len(sources)} sources"}],
                    "db_context":  True,
                }
        except Exception as e:
            logger.warning(f"Policy agent error: {e}")

    # ── 2. Excel route ───────────────────────────────────────────
    is_excel = any(k in msg_lower for k in EXCEL_KEYWORDS)
    if is_excel:
        try:
            from app.routers.excel_agent import excel_chat, ExcelChatRequest, _loaded_files
            if _loaded_files:
                req = ExcelChatRequest(
                    message=message,
                    history=[{"role": h.get("role","user"), "text": h.get("text","")} for h in history[-6:]],
                )
                result = await excel_chat(req)
                files_used = result.get("files_used", [])
                return {
                    "response":    result["response"],
                    "agent_chain": ["excel_agent"],
                    "tool_calls":  [{"tool":"excel_query","args":{"query":message},"result":','.join(files_used)}],
                    "db_context":  True,
                }
        except Exception as e:
            logger.warning(f"Excel agent error: {e}")

    # ── 3. Default: Finance DB + Ollama ──────────────────────────
    agent_chain = route_to_agent(message)
    tool_calls  = []
    db_context  = ""

    if db:
        try:
            db_context, tool_calls = await _gather_db_context(message, db, agent_chain)
        except Exception as e:
            logger.warning(f"DB query failed: {e}")

    try:
        response_text = await query_ollama(
            message=message, history=history,
            context=db_context, officer_id=officer_id,
        )
    except Exception as e:
        logger.warning(f"Ollama unavailable: {e}")
        response_text = _offline_response(message, db_context)

    if db:
        try:
            log = FsAuditLog(
                officer_id=officer_id,
                action=f"AI Query: {message[:200]}",
                module=",".join(agent_chain),
                agent_name=agent_chain[0],
                action_type="AI Query",
                outcome="Response generated",
            )
            db.add(log)
            await db.flush()
        except Exception:
            pass

    return {
        "response":    response_text,
        "agent_chain": agent_chain,
        "tool_calls":  tool_calls,
        "db_context":  bool(db_context),
    }


async def _gather_db_context(message: str, db: AsyncSession, agents: list) -> tuple:
    msg  = message.lower()
    parts = []
    calls = []

    if "salary" in agents or any(w in msg for w in ["salary","pay","payroll"]):
        rows = await db.execute(select(FsSalaryRecord).where(FsSalaryRecord.status.in_(["Pending","Held"])).limit(10))
        recs = rows.scalars().all()
        if recs:
            parts.append("Pending Salary Records:\n" + "\n".join(
                f"  - {r.record_id}: {r.emp_name} ({r.designation}) Net: ₹{r.net_pay:,.0f} Status: {r.status}"
                for r in recs))
            calls.append({"tool":"query_salary_records","args":{"status":"Pending,Held"},"result":f"{len(recs)} records"})

    if "medical" in agents or any(w in msg for w in ["medical","cghs","claim","hospital"]):
        rows = await db.execute(select(FsMedicalClaim).where(FsMedicalClaim.status=="Pending").limit(10))
        claims = rows.scalars().all()
        if claims:
            parts.append("Pending Medical Claims:\n" + "\n".join(
                f"  - {c.claim_id}: {c.emp_name} | {c.diagnosis} | ₹{c.amount_claimed:,.0f} | Days: {c.days_pending}"
                for c in claims))
            calls.append({"tool":"query_medical_claims","args":{"status":"Pending"},"result":f"{len(claims)} claims"})

    if "tour" in agents or any(w in msg for w in ["tour","ta/da","travel","advance"]):
        rows = await db.execute(select(FsTourBill).where(FsTourBill.status.in_(["Pending","Overdue"])).limit(10))
        bills = rows.scalars().all()
        if bills:
            parts.append("Pending TA/DA Bills:\n" + "\n".join(
                f"  - {b.bill_id}: {b.emp_name} → {b.destination} | Advance: ₹{b.advance_drawn:,.0f} | {b.status}"
                for b in bills))
            calls.append({"tool":"query_tour_bills","args":{"status":"Pending,Overdue"},"result":f"{len(bills)} bills"})

    if "procurement" in agents or any(w in msg for w in ["gem","procurement","purchase"]):
        rows = await db.execute(select(FsProcurementOrder).where(FsProcurementOrder.status=="Pending").limit(8))
        orders = rows.scalars().all()
        if orders:
            parts.append("Pending Procurement:\n" + "\n".join(
                f"  - {o.order_id}: {o.item_description[:60]} | ₹{o.total_value:,.0f} | {o.method}"
                for o in orders))
            calls.append({"tool":"query_procurement","args":{"status":"Pending"},"result":f"{len(orders)} orders"})

    if "budget" in agents or any(w in msg for w in ["budget","allocation","utilisation"]):
        rows = await db.execute(select(FsBudgetHead).limit(15))
        heads = rows.scalars().all()
        if heads:
            total_alloc = sum(float(h.allocation or 0) for h in heads)
            total_exp   = sum(float(h.expenditure or 0) for h in heads)
            util = round(total_exp / total_alloc * 100, 1) if total_alloc else 0
            low  = [h for h in heads if h.utilisation_pct < 65]
            parts.append(f"Budget FY 2025-26: ₹{total_alloc:.0f}L | Spent ₹{total_exp:.0f}L | {util}%"
                        + (f"\nLow utilisation: {', '.join(h.head_name+'('+str(h.utilisation_pct)+'%)' for h in low)}" if low else ""))
            calls.append({"tool":"query_budget","args":{"fy":"2025-26"},"result":f"{len(heads)} heads, {util}% utilisation"})

    if "audit" in agents or any(w in msg for w in ["audit","atr","observation"]):
        rows = await db.execute(select(FsAuditObservation).where(FsAuditObservation.status!="Resolved").limit(10))
        obs = rows.scalars().all()
        if obs:
            high = [o for o in obs if o.risk_level=="High"]
            parts.append(f"Open Audit Observations: {len(obs)} total, {len(high)} High Risk\n" + "\n".join(
                f"  - {o.obs_id} Para {o.para_no}: {o.head} | {o.risk_level}"
                for o in obs[:5]))
            calls.append({"tool":"query_audit","args":{"status":"open"},"result":f"{len(obs)} observations"})

    return "\n\n".join(parts), calls


def _offline_response(message: str, db_context: str) -> str:
    return (
        "**Finance-SAHAYAK — Offline Mode**\n\n"
        "Ollama LLM is unavailable. Run: `ollama serve`\n\n"
        + (f"**Finance DB Context:**\n{db_context}" if db_context else "")
        + "\n\n*[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
    )
