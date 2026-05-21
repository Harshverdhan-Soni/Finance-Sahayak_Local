"""
Finance-SAHAYAK · Finance Agent Orchestrator
Coordinates DB queries + Ollama LLM to answer finance queries.
Handles graceful fallback when DB or LLM is unavailable.
"""

import logging
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text, select, func

from app.ollama_client import query_ollama, route_to_agent
from app.models.finance import (
    Employee, SalaryRecord, MedicalClaim, TourBill,
    ContingencyBill, ProcurementOrder, BudgetHead,
    AuditObservation, Indent, AuditLog
)

logger = logging.getLogger("finance.agent")


async def run_finance_agent(
    message: str,
    history: list[dict],
    officer_id: str,
    db: Optional[AsyncSession] = None,
) -> dict:
    """
    Main entry point for the Finance-SAHAYAK agent.
    Returns: { response, agent_chain, tool_calls, db_context }
    """
    agent_chain = route_to_agent(message)
    tool_calls = []
    db_context = ""
    db_available = db is not None

    # ── Step 1: Query relevant DB tables based on intent ──────
    if db_available:
        try:
            db_context, tool_calls = await _gather_db_context(
                message, db, agent_chain
            )
        except Exception as e:
            logger.warning(f"DB query failed, continuing without context: {e}")
            db_available = False

    # ── Step 2: Call Ollama with context ──────────────────────
    try:
        response_text = await query_ollama(
            message=message,
            history=history,
            context=db_context,
            officer_id=officer_id,
        )
    except Exception as e:
        logger.warning(f"Ollama unavailable: {e}")
        response_text = _offline_response(message, db_context)

    # ── Step 3: Log to audit trail ────────────────────────────
    if db_available:
        try:
            await _log_interaction(db, officer_id, message, agent_chain)
        except Exception as e:
            logger.debug(f"Audit log failed: {e}")

    return {
        "response":    response_text,
        "agent_chain": agent_chain,
        "tool_calls":  tool_calls,
        "db_context":  bool(db_context),
    }


# ── DB context gatherers ──────────────────────────────────────
async def _gather_db_context(
    message: str,
    db: AsyncSession,
    agents: list[str],
) -> tuple[str, list[dict]]:
    """Query relevant tables and build context string for LLM."""
    msg = message.lower()
    context_parts = []
    tool_calls = []

    # Salary context
    if "salary" in agents or any(w in msg for w in ["salary", "pay", "7th cpc", "payroll"]):
        rows = await db.execute(
            select(SalaryRecord, Employee)
            .join(Employee, SalaryRecord.employee_id == Employee.id)
            .where(SalaryRecord.status.in_(["Pending", "Held"]))
            .limit(10)
        )
        records = rows.all()
        if records:
            lines = [f"Pending Salary Records (sample):\n"]
            for sal, emp in records:
                lines.append(
                    f"  - {sal.record_id}: {emp.name} ({emp.designation}) "
                    f"Net: ₹{sal.net_pay:,.0f} Status: {sal.status}"
                )
            context_parts.append("\n".join(lines))
            tool_calls.append({
                "tool": "query_salary_records",
                "args": {"status": "Pending,Held"},
                "result": f"{len(records)} pending records found"
            })

    # Medical claims context
    if "medical" in agents or any(w in msg for w in ["medical", "cghs", "claim", "hospital"]):
        rows = await db.execute(
            select(MedicalClaim, Employee)
            .join(Employee, MedicalClaim.employee_id == Employee.id)
            .where(MedicalClaim.status == "Pending")
            .limit(10)
        )
        claims = rows.all()
        if claims:
            lines = ["Pending Medical Claims:\n"]
            for claim, emp in claims:
                lines.append(
                    f"  - {claim.claim_id}: {emp.name} | {claim.diagnosis} | "
                    f"₹{claim.amount_claimed:,.0f} | CGHS: {claim.cghs_applicable} | "
                    f"Days pending: {claim.days_pending}"
                )
            context_parts.append("\n".join(lines))
            tool_calls.append({
                "tool": "query_medical_claims",
                "args": {"status": "Pending"},
                "result": f"{len(claims)} pending claims"
            })

    # TA/DA context
    if "tour" in agents or any(w in msg for w in ["tour", "ta/da", "travel", "advance"]):
        rows = await db.execute(
            select(TourBill, Employee)
            .join(Employee, TourBill.employee_id == Employee.id)
            .where(TourBill.status.in_(["Pending", "Overdue"]))
            .limit(10)
        )
        bills = rows.all()
        if bills:
            lines = ["Pending / Overdue TA/DA Bills:\n"]
            for bill, emp in bills:
                lines.append(
                    f"  - {bill.bill_id}: {emp.name} → {bill.destination} | "
                    f"Advance: ₹{bill.advance_drawn:,.0f} | Actual: ₹{bill.actual_amount:,.0f} | "
                    f"Days pending: {bill.days_pending} | Status: {bill.status}"
                )
            context_parts.append("\n".join(lines))
            tool_calls.append({
                "tool": "query_tour_bills",
                "args": {"status": "Pending,Overdue"},
                "result": f"{len(bills)} bills found"
            })

    # Procurement context
    if "procurement" in agents or any(w in msg for w in ["gem", "procurement", "concurrence", "po"]):
        rows = await db.execute(
            select(ProcurementOrder)
            .where(ProcurementOrder.status == "Pending")
            .limit(8)
        )
        orders = rows.scalars().all()
        if orders:
            lines = ["Pending Procurement Orders:\n"]
            for o in orders:
                lines.append(
                    f"  - {o.order_id}: {o.item_description[:60]} | "
                    f"₹{o.total_value:,.0f} | Method: {o.method} | FC: {o.finance_concurrence}"
                )
            context_parts.append("\n".join(lines))
            tool_calls.append({
                "tool": "query_procurement_orders",
                "args": {"status": "Pending"},
                "result": f"{len(orders)} pending orders"
            })

    # Budget context
    if "budget" in agents or any(w in msg for w in ["budget", "allocation", "utilisation", "lapsing"]):
        rows = await db.execute(select(BudgetHead).limit(15))
        heads = rows.scalars().all()
        if heads:
            total_alloc = sum(float(h.allocation or 0) for h in heads)
            total_exp   = sum(float(h.expenditure or 0) for h in heads)
            util_pct    = round(total_exp / total_alloc * 100, 1) if total_alloc else 0
            low_heads   = [h for h in heads if h.utilisation_pct < 65]
            lines = [
                f"Budget Summary FY 2025-26: Total ₹{total_alloc:.0f}L | "
                f"Spent ₹{total_exp:.0f}L | Utilisation {util_pct}%"
            ]
            if low_heads:
                lines.append(f"Low utilisation heads (<65%): "
                             + ", ".join(f"{h.head_name}({h.utilisation_pct}%)" for h in low_heads))
            context_parts.append("\n".join(lines))
            tool_calls.append({
                "tool": "query_budget_heads",
                "args": {"fy": "2025-26"},
                "result": f"{len(heads)} budget heads, {util_pct}% overall utilisation"
            })

    # Audit context
    if "audit" in agents or any(w in msg for w in ["audit", "atr", "observation", "para"]):
        rows = await db.execute(
            select(AuditObservation)
            .where(AuditObservation.status != "Resolved")
            .limit(10)
        )
        obs = rows.scalars().all()
        if obs:
            high_risk = [o for o in obs if o.risk_level == "High"]
            lines = [f"Open Audit Observations: {len(obs)} total, {len(high_risk)} High Risk\n"]
            for o in obs[:5]:
                lines.append(
                    f"  - {o.obs_id} Para {o.para_no}: {o.head} | "
                    f"{o.risk_level} Risk | ₹{o.amount_involved:,.0f} | {o.status}"
                )
            context_parts.append("\n".join(lines))
            tool_calls.append({
                "tool": "query_audit_observations",
                "args": {"status": "open"},
                "result": f"{len(obs)} open observations"
            })

    return "\n\n".join(context_parts), tool_calls


async def _log_interaction(
    db: AsyncSession,
    officer_id: str,
    message: str,
    agents: list[str],
):
    """Write a record to the immutable audit log."""
    log = AuditLog(
        officer_id=officer_id,
        action=f"AI Query: {message[:200]}",
        module=",".join(agents),
        agent_name=agents[0] if agents else "coordinator",
        action_type="AI Query",
        outcome="Response generated",
    )
    db.add(log)
    await db.flush()


def _offline_response(message: str, db_context: str) -> str:
    """Structured fallback when Ollama is not reachable."""
    msg = message.lower()

    if any(w in msg for w in ["salary", "pay", "7th cpc"]):
        return (
            "**Salary Query — Finance-SAHAYAK (Offline Mode)**\n\n"
            "Ollama LLM is currently unavailable. Please ensure:\n"
            "1. Ollama is running: `ollama serve`\n"
            "2. Model is available: `ollama pull llama3.2`\n\n"
            "**Standard 7th CPC components:**\n"
            "- DA: 35% of Basic Pay\n- HRA: 20% (Class-Y city)\n"
            "- NPS: 10% | PF: 12%\n\n"
            + (f"**From Finance DB:**\n{db_context}" if db_context else "")
            + "\n\n*[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
        )

    if any(w in msg for w in ["medical", "cghs", "claim"]):
        return (
            "**Medical Claims — Finance-SAHAYAK (Offline Mode)**\n\n"
            "**CGHS Key Rules:**\n"
            "- SLA: 45 days from submission\n"
            "- CGHS beneficiaries: Full CGHS schedule rate\n"
            "- Non-CGHS: Govt. hospital rate applicable\n"
            "- High-value claims (>₹1L): Medical Board certificate required\n\n"
            + (f"**From Finance DB:**\n{db_context}" if db_context else "")
            + "\n\n*[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
        )

    return (
        "**Finance-SAHAYAK — Offline Mode**\n\n"
        "The Ollama LLM service is currently unavailable.\n\n"
        "To restore full AI functionality:\n"
        "```\nollama serve\nollama pull llama3.2\n```\n\n"
        + (f"**Available Finance DB Context:**\n{db_context}" if db_context else
           "Finance DB data not available either. Please check backend services.")
        + "\n\n*[AI Advisory — Finance Officer approval mandatory per GFR 2017 Rule 21]*"
    )
