"""
Finance-SAHAYAK · Finance Data Routers
CRUD endpoints for all finance modules.
Frontend can call these directly for list/update operations.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from pydantic import BaseModel
from typing import Optional
from datetime import date
import logging

from app.database import get_db
from app.models.finance import (
    SalaryRecord, Employee, MedicalClaim, TourBill,
    ContingencyBill, ProcurementOrder, Indent,
    BudgetHead, AuditObservation, AuditLog
)

logger = logging.getLogger("finance.routes")
router = APIRouter(prefix="/api/finance", tags=["finance"])


# ── Salary ────────────────────────────────────────────────────
@router.get("/salary")
async def list_salary(
    month: Optional[str] = None,
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(SalaryRecord, Employee).join(Employee)
    if month:
        q = q.where(SalaryRecord.month == month)
    if status:
        q = q.where(SalaryRecord.status == status)
    rows = await db.execute(q.limit(100))
    result = []
    for sal, emp in rows.all():
        result.append({
            "id": sal.record_id,
            "eid": emp.emp_id,
            "name": emp.name,
            "desg": emp.designation,
            "basic": float(sal.basic or 0),
            "da": float(sal.da or 0),
            "hra": float(sal.hra or 0),
            "ta": float(sal.ta or 0),
            "gross": float(sal.gross or 0),
            "pf": float(sal.pf or 0),
            "nps": float(sal.nps or 0),
            "net": float(sal.net_pay or 0),
            "bank": emp.bank_account or "",
            "status": sal.status,
        })
    return {"records": result, "count": len(result)}


@router.patch("/salary/{record_id}/status")
async def update_salary_status(
    record_id: str,
    status: str,
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        update(SalaryRecord)
        .where(SalaryRecord.record_id == record_id)
        .values(status=status)
    )
    return {"ok": True, "record_id": record_id, "status": status}


# ── Medical Claims ────────────────────────────────────────────
@router.get("/medical")
async def list_medical(
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(MedicalClaim, Employee).join(Employee)
    if status:
        q = q.where(MedicalClaim.status == status)
    rows = await db.execute(q.limit(100))
    result = []
    for claim, emp in rows.all():
        result.append({
            "id": claim.claim_id,
            "name": emp.name,
            "desg": emp.designation,
            "hosp": claim.hospital,
            "diag": claim.diagnosis,
            "amt": float(claim.amount_claimed or 0),
            "adm": str(claim.admission_date) if claim.admission_date else "",
            "dis": str(claim.discharge_date) if claim.discharge_date else "",
            "cghs": claim.cghs_applicable,
            "status": claim.status,
            "days": claim.days_pending,
            "docs": (claim.documents_submitted or "").split(","),
        })
    return {"claims": result, "count": len(result)}


@router.patch("/medical/{claim_id}/status")
async def update_medical_status(
    claim_id: str,
    status: str,
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        update(MedicalClaim)
        .where(MedicalClaim.claim_id == claim_id)
        .values(status=status)
    )
    return {"ok": True, "claim_id": claim_id, "status": status}


# ── Tour & TA/DA ──────────────────────────────────────────────
@router.get("/tour")
async def list_tour(
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(TourBill, Employee).join(Employee)
    if status:
        q = q.where(TourBill.status == status)
    rows = await db.execute(q.limit(100))
    result = []
    for bill, emp in rows.all():
        result.append({
            "id": bill.bill_id,
            "name": emp.name,
            "desg": emp.designation,
            "dest": bill.destination,
            "from": str(bill.tour_from) if bill.tour_from else "",
            "to": str(bill.tour_to) if bill.tour_to else "",
            "days": bill.days,
            "purpose": bill.purpose,
            "mode": bill.travel_mode,
            "adv": float(bill.advance_drawn or 0),
            "act": float(bill.actual_amount or 0),
            "adj": float(bill.adjustment or 0),
            "status": bill.status,
            "pdays": bill.days_pending,
        })
    return {"bills": result, "count": len(result)}


@router.patch("/tour/{bill_id}/status")
async def update_tour_status(
    bill_id: str,
    status: str,
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        update(TourBill)
        .where(TourBill.bill_id == bill_id)
        .values(status=status)
    )
    return {"ok": True, "bill_id": bill_id, "status": status}


# ── Contingency Bills ─────────────────────────────────────────
@router.get("/contingency")
async def list_contingency(
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(ContingencyBill)
    if status:
        q = q.where(ContingencyBill.status == status)
    rows = await db.execute(q.limit(100))
    bills = rows.scalars().all()
    return {
        "bills": [
            {
                "id": b.bill_id,
                "head": b.budget_head,
                "amt": float(b.amount or 0),
                "payee": b.payee,
                "date": str(b.bill_date) if b.bill_date else "",
                "sanc": b.sanction_no,
                "quot": b.quotations,
                "status": b.status,
                "gst": b.gst_percent,
                "tds": b.tds_percent,
                "purpose": b.purpose,
                "flag": b.audit_flag,
            }
            for b in bills
        ],
        "count": len(bills),
    }


@router.patch("/contingency/{bill_id}/status")
async def update_cb_status(
    bill_id: str,
    status: str,
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        update(ContingencyBill)
        .where(ContingencyBill.bill_id == bill_id)
        .values(status=status)
    )
    return {"ok": True}


# ── Procurement ───────────────────────────────────────────────
@router.get("/procurement")
async def list_procurement(
    status: Optional[str] = None,
    method: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(ProcurementOrder)
    if status:
        q = q.where(ProcurementOrder.status == status)
    if method:
        q = q.where(ProcurementOrder.method == method)
    rows = await db.execute(q.limit(100))
    orders = rows.scalars().all()
    return {
        "orders": [
            {
                "id": o.order_id,
                "item": o.item_description,
                "qty": o.quantity,
                "rate": float(o.unit_rate or 0),
                "total": float(o.total_value or 0),
                "vendor": o.vendor,
                "cat": o.category,
                "method": o.method,
                "status": o.status,
                "bid": o.bid_reference,
                "fc": o.finance_concurrence,
            }
            for o in orders
        ],
        "count": len(orders),
    }


@router.patch("/procurement/{order_id}/concurrence")
async def give_finance_concurrence(
    order_id: str,
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        update(ProcurementOrder)
        .where(ProcurementOrder.order_id == order_id)
        .values(finance_concurrence=True, status="Approved")
    )
    return {"ok": True, "order_id": order_id}


# ── Budget ────────────────────────────────────────────────────
@router.get("/budget")
async def list_budget(
    fy: str = "2025-26",
    db: AsyncSession = Depends(get_db),
):
    q = select(BudgetHead).where(BudgetHead.fy == fy)
    rows = await db.execute(q)
    heads = rows.scalars().all()
    return {
        "heads": [
            {
                "code": h.code,
                "head": h.head_name,
                "alloc": float(h.allocation or 0),
                "exp": float(h.expenditure or 0),
                "sur": float(h.surrender or 0),
                "pct": h.utilisation_pct,
                "balance": h.balance,
            }
            for h in heads
        ],
        "count": len(heads),
    }


# ── Internal Audit ────────────────────────────────────────────
@router.get("/audit/observations")
async def list_audit_observations(
    risk: Optional[str] = None,
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(AuditObservation)
    if risk:
        q = q.where(AuditObservation.risk_level == risk)
    if status:
        q = q.where(AuditObservation.status == status)
    rows = await db.execute(q.limit(50))
    obs = rows.scalars().all()
    return {
        "observations": [
            {
                "id": o.obs_id,
                "para": o.para_no,
                "head": o.head,
                "cat": o.category,
                "risk": o.risk_level,
                "obs": o.observation,
                "due": str(o.due_date) if o.due_date else "",
                "resp": o.responsible,
                "amt": float(o.amount_involved or 0),
                "status": o.status,
            }
            for o in obs
        ],
        "count": len(obs),
    }


@router.patch("/audit/observations/{obs_id}/status")
async def update_obs_status(
    obs_id: str,
    status: str,
    atr_reply: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    values = {"status": status}
    if atr_reply:
        values["atr_reply"] = atr_reply
    await db.execute(
        update(AuditObservation)
        .where(AuditObservation.obs_id == obs_id)
        .values(**values)
    )
    return {"ok": True}


# ── Audit Log ─────────────────────────────────────────────────
@router.get("/auditlog")
async def get_audit_log(
    limit: int = Query(50, le=500),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.execute(
        select(AuditLog)
        .order_by(AuditLog.timestamp.desc())
        .limit(limit)
    )
    logs = rows.scalars().all()
    return {
        "logs": [
            {
                "ts": str(log.timestamp),
                "user": log.officer_id,
                "action": log.action,
                "agent": log.agent_name,
                "type": log.action_type,
                "outcome": log.outcome,
                "module": log.module,
            }
            for log in logs
        ],
        "count": len(logs),
    }
