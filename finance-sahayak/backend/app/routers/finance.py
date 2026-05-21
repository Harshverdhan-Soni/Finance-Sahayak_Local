from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from typing import Optional
import logging

from app.database import get_db
from app.models.finance import (
    FsEmployee, FsSalaryRecord, FsMedicalClaim, FsTourBill,
    FsContingencyBill, FsProcurementOrder, FsIndent,
    FsBudgetHead, FsAuditObservation, FsAuditLog
)

logger = logging.getLogger("finance.routes")
router = APIRouter(prefix="/api/finance", tags=["finance"])


@router.get("/salary")
async def list_salary(status: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(FsSalaryRecord)
    if status:
        q = q.where(FsSalaryRecord.status == status)
    rows = await db.execute(q.limit(100))
    records = rows.scalars().all()
    return {"records": [{"id": r.record_id, "eid": r.emp_id, "name": r.emp_name, "desg": r.designation, "basic": float(r.basic or 0), "da": float(r.da or 0), "hra": float(r.hra or 0), "ta": float(r.ta or 0), "gross": float(r.gross or 0), "pf": float(r.pf or 0), "nps": float(r.nps or 0), "net": float(r.net_pay or 0), "bank": r.bank_account or "", "status": r.status} for r in records], "count": len(records)}


@router.patch("/salary/{record_id}/status")
async def update_salary_status(record_id: str, status: str, db: AsyncSession = Depends(get_db)):
    await db.execute(update(FsSalaryRecord).where(FsSalaryRecord.record_id == record_id).values(status=status))
    return {"ok": True}


@router.get("/medical")
async def list_medical(status: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(FsMedicalClaim)
    if status:
        q = q.where(FsMedicalClaim.status == status)
    rows = await db.execute(q.limit(100))
    claims = rows.scalars().all()
    return {"claims": [{"id": c.claim_id, "name": c.emp_name, "desg": c.designation, "hosp": c.hospital, "diag": c.diagnosis, "amt": float(c.amount_claimed or 0), "adm": str(c.admission_date) if c.admission_date else "", "dis": str(c.discharge_date) if c.discharge_date else "", "cghs": c.cghs_applicable, "status": c.status, "days": c.days_pending, "docs": (c.documents or "").split(",")} for c in claims], "count": len(claims)}


@router.patch("/medical/{claim_id}/status")
async def update_medical_status(claim_id: str, status: str, db: AsyncSession = Depends(get_db)):
    await db.execute(update(FsMedicalClaim).where(FsMedicalClaim.claim_id == claim_id).values(status=status))
    return {"ok": True}


@router.get("/tour")
async def list_tour(status: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(FsTourBill)
    if status:
        q = q.where(FsTourBill.status == status)
    rows = await db.execute(q.limit(100))
    bills = rows.scalars().all()
    return {"bills": [{"id": b.bill_id, "name": b.emp_name, "desg": b.designation, "dest": b.destination, "from": str(b.tour_from) if b.tour_from else "", "to": str(b.tour_to) if b.tour_to else "", "days": b.days, "purpose": b.purpose, "mode": b.travel_mode, "adv": float(b.advance_drawn or 0), "act": float(b.actual_amount or 0), "adj": float(b.adjustment or 0), "status": b.status, "pdays": b.days_pending} for b in bills], "count": len(bills)}


@router.patch("/tour/{bill_id}/status")
async def update_tour_status(bill_id: str, status: str, db: AsyncSession = Depends(get_db)):
    await db.execute(update(FsTourBill).where(FsTourBill.bill_id == bill_id).values(status=status))
    return {"ok": True}


@router.get("/contingency")
async def list_contingency(status: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(FsContingencyBill)
    if status:
        q = q.where(FsContingencyBill.status == status)
    rows = await db.execute(q.limit(100))
    bills = rows.scalars().all()
    return {"bills": [{"id": b.bill_id, "head": b.budget_head, "amt": float(b.amount or 0), "payee": b.payee, "date": str(b.bill_date) if b.bill_date else "", "sanc": b.sanction_no, "quot": b.quotations, "status": b.status, "gst": b.gst_percent, "tds": b.tds_percent, "purpose": b.purpose, "flag": b.audit_flag} for b in bills], "count": len(bills)}


@router.patch("/contingency/{bill_id}/status")
async def update_cb_status(bill_id: str, status: str, db: AsyncSession = Depends(get_db)):
    await db.execute(update(FsContingencyBill).where(FsContingencyBill.bill_id == bill_id).values(status=status))
    return {"ok": True}


@router.get("/procurement")
async def list_procurement(status: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(FsProcurementOrder)
    if status:
        q = q.where(FsProcurementOrder.status == status)
    rows = await db.execute(q.limit(100))
    orders = rows.scalars().all()
    return {"orders": [{"id": o.order_id, "item": o.item_description, "qty": o.quantity, "rate": float(o.unit_rate or 0), "total": float(o.total_value or 0), "vendor": o.vendor, "cat": o.category, "method": o.method, "status": o.status, "bid": o.bid_reference, "fc": o.finance_concurrence} for o in orders], "count": len(orders)}


@router.patch("/procurement/{order_id}/concurrence")
async def give_concurrence(order_id: str, db: AsyncSession = Depends(get_db)):
    await db.execute(update(FsProcurementOrder).where(FsProcurementOrder.order_id == order_id).values(finance_concurrence=True, status="Approved"))
    return {"ok": True}


@router.get("/budget")
async def list_budget(fy: str = "2025-26", db: AsyncSession = Depends(get_db)):
    rows = await db.execute(select(FsBudgetHead).where(FsBudgetHead.fy == fy))
    heads = rows.scalars().all()
    return {"heads": [{"code": h.code, "head": h.head_name, "alloc": float(h.allocation or 0), "exp": float(h.expenditure or 0), "sur": float(h.surrender or 0), "pct": h.utilisation_pct, "balance": h.balance} for h in heads], "count": len(heads)}


@router.get("/audit/observations")
async def list_audit(risk: Optional[str] = None, status: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(FsAuditObservation)
    if risk:
        q = q.where(FsAuditObservation.risk_level == risk)
    if status:
        q = q.where(FsAuditObservation.status == status)
    rows = await db.execute(q.limit(50))
    obs = rows.scalars().all()
    return {"observations": [{"id": o.obs_id, "para": o.para_no, "head": o.head, "cat": o.category, "risk": o.risk_level, "obs": o.observation, "due": str(o.due_date) if o.due_date else "", "resp": o.responsible, "amt": float(o.amount_involved or 0), "status": o.status} for o in obs], "count": len(obs)}


@router.patch("/audit/observations/{obs_id}/status")
async def update_obs_status(obs_id: str, status: str, db: AsyncSession = Depends(get_db)):
    await db.execute(update(FsAuditObservation).where(FsAuditObservation.obs_id == obs_id).values(status=status))
    return {"ok": True}


@router.get("/auditlog")
async def get_audit_log(limit: int = Query(50, le=500), db: AsyncSession = Depends(get_db)):
    rows = await db.execute(select(FsAuditLog).order_by(FsAuditLog.timestamp.desc()).limit(limit))
    logs = rows.scalars().all()
    return {"logs": [{"ts": str(log.timestamp), "user": log.officer_id, "action": log.action, "agent": log.agent_name, "type": log.action_type, "outcome": log.outcome} for log in logs], "count": len(logs)}
