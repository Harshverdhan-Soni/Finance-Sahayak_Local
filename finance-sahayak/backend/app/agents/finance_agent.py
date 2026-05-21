import logging
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.ollama_client import query_ollama, route_to_agent
from app.models.finance import (
    FsEmployee, FsSalaryRecord, FsMedicalClaim, FsTourBill,
    FsContingencyBill, FsProcurementOrder,
    FsBudgetHead, FsAuditObservation, FsAuditLog
)

logger = logging.getLogger("finance.agent")


async def run_finance_agent(message, history, officer_id, db=None):
    agent_chain = route_to_agent(message)
    tool_calls = []
    db_context = ""

    if db:
        try:
            db_context, tool_calls = await _gather_db_context(message, db, agent_chain)
        except Exception as e:
            logger.warning(f"DB query failed: {e}")

    try:
        response_text = await query_ollama(message=message, history=history, context=db_context, officer_id=officer_id)
    except Exception as e:
        logger.warning(f"Ollama unavailable: {e}")
        response_text = _offline_response(message, db_context)

    if db:
        try:
            log = FsAuditLog(officer_id=officer_id, action=f"AI Query: {message[:200]}", module=",".join(agent_chain), agent_name=agent_chain[0], action_type="AI Query", outcome="Response generated")
            db.add(log)
            await db.flush()
        except Exception as e:
            logger.debug(f"Audit log failed: {e}")

    return {"response": response_text, "agent_chain": agent_chain, "tool_calls": tool_calls, "db_context": bool(db_context)}


async def _gather_db_context(message, db, agents):
    msg = message.lower()
    context_parts = []
    tool_calls = []

    if "salary" in agents or any(w in msg for w in ["salary", "pay", "payroll"]):
        rows = await db.execute(select(FsSalaryRecord).where(FsSalaryRecord.status.in_(["Pending", "Held"])).limit(10))
        records = rows.scalars().all()
        if records:
            lines = ["Pending Salary Records:"]
            for r in records:
                lines.append(f"  - {r.record_id}: {r.emp_name} ({r.designation}) Net: ₹{r.net_pay:,.0f} Status: {r.status}")
            context_parts.append("\n".join(lines))
            tool_calls.append({"tool": "query_salary_records", "args": {"status": "Pending,Held"}, "result": f"{len(records)} records found"})

    if "medical" in agents or any(w in msg for w in ["medical", "cghs", "claim", "hospital"]):
        rows = await db.execute(select(FsMedicalClaim).where(FsMedicalClaim.status == "Pending").limit(10))
        claims = rows.scalars().all()
        if claims:
            lines = ["Pending Medical Claims:"]
            for c in claims:
                lines.append(f"  - {c.claim_id}: {c.emp_name} | {c.diagnosis} | ₹{c.amount_claimed:,.0f} | CGHS: {c.cghs_applicable} | Days: {c.days_pending}")
            context_parts.append("\n".join(lines))
            tool_calls.append({"tool": "query_medical_claims", "args": {"status": "Pending"}, "result": f"{len(claims)} claims found"})

    if "tour" in agents or any(w in msg for w in ["tour", "ta/da", "travel", "advance"]):
        rows = await db.execute(select(FsTourBill).where(FsTourBill.status.in_(["Pending", "Overdue"])).limit(10))
        bills = rows.scalars().all()
        if bills:
            lines = ["Pending/Overdue TA/DA Bills:"]
            for b in bills:
                lines.append(f"  - {b.bill_id}: {b.emp_name} → {b.destination} | Advance: ₹{b.advance_drawn:,.0f} | Days: {b.days_pending} | {b.status}")
            context_parts.append("\n".join(lines))
            tool_calls.append({"tool": "query_tour_bills", "args": {"status": "Pending,Overdue"}, "result": f"{len(bills)} bills found"})

    if "procurement" in agents or any(w in msg for w in ["gem", "procurement", "purchase"]):
        rows = await db.execute(select(FsProcurementOrder).where(FsProcurementOrder.status == "Pending").limit(8))
        orders = rows.scalars().all()
        if orders:
            lines = ["Pending Procurement Orders:"]
            for o in orders:
                lines.append(f"  - {o.order_id}: {o.item_description[:60]} | ₹{o.total_value:,.0f} | {o.method} | FC: {o.finance_concurrence}")
            context_parts.append("\n".join(lines))
            tool_calls.append({"tool": "query_procurement", "args": {"status": "Pending"}, "result": f"{len(orders)} orders found"})

    if "budget" in agents or any(w in msg for w in ["budget", "allocation", "utilisation"]):
        rows = await db.execute(select(FsBudgetHead).limit(15))
        heads = rows.scalars().all()
        if heads:
            total_alloc = sum(float(h.allocation or 0) for h in heads)
            total_exp = sum(float(h.expenditure or 0) for h in heads)
            util = round(total_exp / total_alloc * 100, 1) if total_alloc else 0
            low = [h for h in heads if h.utilisation_pct < 65]
            lines = [f"Budget FY 2025-26: Total ₹{total_alloc:.0f}L | Spent ₹{total_exp:.0f}L | {util}%"]
            if low:
                lines.append("Low utilisation: " + ", ".join(f"{h.head_name}({h.utilisation_pct}%)" for h in low))
            context_parts.append("\n".join(lines))
            tool_calls.append({"tool": "query_budget", "args": {"fy": "2025-26"}, "result": f"{len(heads)} heads, {util}% utilisation"})

    if "audit" in agents or any(w in msg for w in ["audit", "atr", "observation"]):
        rows = await db.execute(select(FsAuditObservation).where(FsAuditObservation.status != "Resolved").limit(10))
        obs = rows.scalars().all()
        if obs:
            high = [o for o in obs if o.risk_level == "High"]
            lines = [f"Open Audit Observations: {len(obs)} total, {len(high)} High Risk"]
            for o in obs[:5]:
                lines.append(f"  - {o.obs_id} Para {o.para_no}: {o.head} | {o.risk_level} | ₹{o.amount_involved:,.0f} | {o.status}")
            context_parts.append("\n".join(lines))
            tool_calls.append({"tool": "query_audit", "args": {"status": "open"}, "result": f"{len(obs)} observations"})

    return "\n\n".join(context_parts), tool_calls


def _offline_response(message, db_context):
    return (
        "**Finance-SAHAYAK — Offline Mode**\n\n"
        "Ollama LLM is unavailable. Run: `ollama serve`\n\n"
        + (f"**Finance DB Context:**\n{db_context}" if db_context else "")
        + "\n\n*[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
    )
