"""
Finance-SAHAYAK · ORM Models
Maps to PostgreSQL tables in the finance_sahayak schema.
"""

from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime,
    Text, ForeignKey, Enum, Numeric, Date
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum

from app.database import Base


# ── Enums ─────────────────────────────────────────────────────
class RecordStatus(str, enum.Enum):
    PENDING    = "Pending"
    APPROVED   = "Approved"
    REJECTED   = "Rejected"
    SETTLED    = "Settled"
    PAID       = "Paid"
    HELD       = "Held"
    OVERDUE    = "Overdue"
    DRAFT      = "Draft"
    PROCESSING = "Processing"
    COMPLETED  = "Completed"
    SANCTIONED = "Sanctioned"
    IN_PROGRESS = "In Progress"
    UNDER_AUDIT = "Under Audit"
    RETURNED   = "Returned"

class RiskLevel(str, enum.Enum):
    HIGH   = "High"
    MEDIUM = "Medium"
    LOW    = "Low"


# ── Employee (master) ─────────────────────────────────────────
class Employee(Base):
    __tablename__ = "employees"

    id          = Column(Integer, primary_key=True, index=True)
    emp_id      = Column(String(20), unique=True, nullable=False, index=True)
    name        = Column(String(120), nullable=False)
    designation = Column(String(100))
    department  = Column(String(100))
    pay_level   = Column(Integer)           # 7th CPC Pay Level 1-18
    basic_pay   = Column(Numeric(12, 2))
    bank_account= Column(String(30))
    bank_name   = Column(String(50))
    cghs_beneficiary = Column(Boolean, default=False)
    is_active   = Column(Boolean, default=True)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())

    salary_records  = relationship("SalaryRecord", back_populates="employee")
    medical_claims  = relationship("MedicalClaim", back_populates="employee")
    tour_bills      = relationship("TourBill", back_populates="employee")


# ── Salary ────────────────────────────────────────────────────
class SalaryRecord(Base):
    __tablename__ = "salary_records"

    id          = Column(Integer, primary_key=True, index=True)
    record_id   = Column(String(30), unique=True, index=True)   # SAL/MAR/26/001
    employee_id = Column(Integer, ForeignKey("employees.id"))
    month       = Column(String(10))                             # MAR-2026
    basic       = Column(Numeric(12, 2))
    da          = Column(Numeric(12, 2))
    hra         = Column(Numeric(12, 2))
    ta          = Column(Numeric(12, 2))
    gross       = Column(Numeric(12, 2))
    pf          = Column(Numeric(12, 2))
    nps         = Column(Numeric(12, 2))
    total_deductions = Column(Numeric(12, 2))
    net_pay     = Column(Numeric(12, 2))
    status      = Column(String(20), default="Pending")
    pfms_uploaded = Column(Boolean, default=False)
    remarks     = Column(Text)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())

    employee    = relationship("Employee", back_populates="salary_records")


# ── Medical Claims ────────────────────────────────────────────
class MedicalClaim(Base):
    __tablename__ = "medical_claims"

    id          = Column(Integer, primary_key=True, index=True)
    claim_id    = Column(String(20), unique=True, index=True)    # MED/26/041
    employee_id = Column(Integer, ForeignKey("employees.id"))
    hospital    = Column(String(150))
    diagnosis   = Column(String(200))
    admission_date  = Column(Date)
    discharge_date  = Column(Date)
    amount_claimed  = Column(Numeric(12, 2))
    amount_eligible = Column(Numeric(12, 2))
    cghs_applicable = Column(Boolean, default=False)
    status      = Column(String(20), default="Pending")
    days_pending= Column(Integer, default=0)
    documents_submitted = Column(Text)     # comma-separated
    remarks     = Column(Text)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())

    employee    = relationship("Employee", back_populates="medical_claims")


# ── Tour & TA/DA ──────────────────────────────────────────────
class TourBill(Base):
    __tablename__ = "tour_bills"

    id          = Column(Integer, primary_key=True, index=True)
    bill_id     = Column(String(20), unique=True, index=True)    # TA/26/089
    employee_id = Column(Integer, ForeignKey("employees.id"))
    destination = Column(String(100))
    tour_from   = Column(Date)
    tour_to     = Column(Date)
    days        = Column(Integer)
    purpose     = Column(String(200))
    travel_mode = Column(String(20))       # Air / Train / Road
    advance_drawn = Column(Numeric(12, 2))
    actual_amount = Column(Numeric(12, 2))
    adjustment  = Column(Numeric(12, 2))   # +recovery / -refund
    status      = Column(String(20), default="Pending")
    days_pending= Column(Integer, default=0)
    remarks     = Column(Text)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())

    employee    = relationship("Employee", back_populates="tour_bills")


# ── Contingency Bills ─────────────────────────────────────────
class ContingencyBill(Base):
    __tablename__ = "contingency_bills"

    id          = Column(Integer, primary_key=True, index=True)
    bill_id     = Column(String(20), unique=True, index=True)    # CB/26/214
    budget_head = Column(String(150))
    amount      = Column(Numeric(12, 2))
    payee       = Column(String(150))
    purpose     = Column(Text)
    bill_date   = Column(Date)
    sanction_no = Column(String(30))
    quotations  = Column(Integer, default=0)
    gst_percent = Column(Float, default=18.0)
    tds_percent = Column(Float, default=0.0)
    status      = Column(String(20), default="Pending")
    audit_flag  = Column(Boolean, default=False)
    remarks     = Column(Text)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())


# ── Procurement ───────────────────────────────────────────────
class ProcurementOrder(Base):
    __tablename__ = "procurement_orders"

    id              = Column(Integer, primary_key=True, index=True)
    order_id        = Column(String(20), unique=True, index=True)
    item_description= Column(String(300))
    quantity        = Column(Integer)
    unit_rate       = Column(Numeric(14, 2))
    total_value     = Column(Numeric(14, 2))
    vendor          = Column(String(150))
    category        = Column(String(100))
    method          = Column(String(20))   # GeM / LTE / OT / SingleSrc / RC
    bid_reference   = Column(String(100))
    finance_concurrence = Column(Boolean, default=False)
    gem_order_id    = Column(String(50))
    status          = Column(String(20), default="Pending")
    remarks         = Column(Text)
    created_at      = Column(DateTime(timezone=True), server_default=func.now())
    updated_at      = Column(DateTime(timezone=True), onupdate=func.now())


# ── Indent ────────────────────────────────────────────────────
class Indent(Base):
    __tablename__ = "indents"

    id              = Column(Integer, primary_key=True, index=True)
    indent_id       = Column(String(20), unique=True, index=True)
    raised_by       = Column(String(100))
    department      = Column(String(100))
    item_description= Column(String(300))
    estimated_value = Column(Numeric(14, 2))
    budget_head     = Column(String(150))
    urgency         = Column(String(10))   # High / Medium / Low
    suggested_method= Column(String(30))
    status          = Column(String(20), default="Pending")
    indent_date     = Column(Date)
    remarks         = Column(Text)
    created_at      = Column(DateTime(timezone=True), server_default=func.now())


# ── Budget Heads ──────────────────────────────────────────────
class BudgetHead(Base):
    __tablename__ = "budget_heads"

    id          = Column(Integer, primary_key=True, index=True)
    code        = Column(String(10), unique=True)      # A.01, B.01 etc.
    head_name   = Column(String(150))
    fy          = Column(String(10))                   # 2025-26
    allocation  = Column(Numeric(14, 2))
    expenditure = Column(Numeric(14, 2), default=0)
    surrender   = Column(Numeric(14, 2), default=0)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())

    @property
    def utilisation_pct(self) -> float:
        if self.allocation and self.allocation > 0:
            return round(float(self.expenditure / self.allocation * 100), 1)
        return 0.0

    @property
    def balance(self) -> float:
        return float(self.allocation - self.expenditure)


# ── Internal Audit ────────────────────────────────────────────
class AuditObservation(Base):
    __tablename__ = "audit_observations"

    id          = Column(Integer, primary_key=True, index=True)
    obs_id      = Column(String(20), unique=True, index=True)
    para_no     = Column(Integer)
    head        = Column(String(150))
    category    = Column(String(30))   # Financial / Compliance / Procedural
    risk_level  = Column(String(10))   # High / Medium / Low
    observation = Column(Text)
    due_date    = Column(Date)
    responsible = Column(String(100))
    amount_involved = Column(Numeric(14, 2), default=0)
    status      = Column(String(20), default="Pending")
    atr_reply   = Column(Text)
    fy_quarter  = Column(String(10))   # Q4-2025-26
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())


# ── Audit Log (immutable) ─────────────────────────────────────
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id          = Column(Integer, primary_key=True, index=True)
    timestamp   = Column(DateTime(timezone=True), server_default=func.now())
    officer_id  = Column(String(30))
    officer_name= Column(String(120))
    action      = Column(Text, nullable=False)
    module      = Column(String(50))
    record_ref  = Column(String(50))   # claim id / bill id etc.
    agent_name  = Column(String(50))
    action_type = Column(String(30))   # Approval / AI Check / AI Action / Rejection
    outcome     = Column(String(100))
    ip_address  = Column(String(45))
