"""
Finance-SAHAYAK · ORM Models
All Finance-SAHAYAK tables — no foreign keys to avoid
conflicts with existing SAHAYAK-AI / HRMS tables in hrmis DB.
Each table is fully self-contained.
"""

from sqlalchemy import (
    Column, String, Integer, Float, Boolean,
    DateTime, Text, Numeric, Date
)
from sqlalchemy.sql import func
import enum

from app.database import Base


# ── Employee (Finance copy — independent of HRMS employees) ───
class FsEmployee(Base):
    __tablename__ = "fs_employees"

    id           = Column(Integer, primary_key=True, autoincrement=True)
    emp_id       = Column(String(20), unique=True, nullable=False, index=True)
    name         = Column(String(120), nullable=False)
    designation  = Column(String(100))
    department   = Column(String(100))
    pay_level    = Column(Integer)
    basic_pay    = Column(Numeric(12, 2))
    bank_account = Column(String(30))
    bank_name    = Column(String(50))
    cghs_beneficiary = Column(Boolean, default=False)
    is_active    = Column(Boolean, default=True)
    created_at   = Column(DateTime(timezone=True), server_default=func.now())


# ── Salary Records ────────────────────────────────────────────
class FsSalaryRecord(Base):
    __tablename__ = "fs_salary_records"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    record_id        = Column(String(30), unique=True, index=True)
    emp_id           = Column(String(20), index=True)   # soft ref to fs_employees.emp_id
    emp_name         = Column(String(120))
    designation      = Column(String(100))
    month            = Column(String(10))
    basic            = Column(Numeric(12, 2))
    da               = Column(Numeric(12, 2))
    hra              = Column(Numeric(12, 2))
    ta               = Column(Numeric(12, 2))
    gross            = Column(Numeric(12, 2))
    pf               = Column(Numeric(12, 2))
    nps              = Column(Numeric(12, 2))
    total_deductions = Column(Numeric(12, 2))
    net_pay          = Column(Numeric(12, 2))
    bank_account     = Column(String(30))
    status           = Column(String(20), default="Pending")
    pfms_uploaded    = Column(Boolean, default=False)
    remarks          = Column(Text)
    created_at       = Column(DateTime(timezone=True), server_default=func.now())
    updated_at       = Column(DateTime(timezone=True), onupdate=func.now())


# ── Medical Claims ────────────────────────────────────────────
class FsMedicalClaim(Base):
    __tablename__ = "fs_medical_claims"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    claim_id         = Column(String(20), unique=True, index=True)
    emp_id           = Column(String(20), index=True)
    emp_name         = Column(String(120))
    designation      = Column(String(100))
    hospital         = Column(String(150))
    diagnosis        = Column(String(200))
    admission_date   = Column(Date)
    discharge_date   = Column(Date)
    amount_claimed   = Column(Numeric(12, 2))
    amount_eligible  = Column(Numeric(12, 2))
    cghs_applicable  = Column(Boolean, default=False)
    status           = Column(String(20), default="Pending")
    days_pending     = Column(Integer, default=0)
    documents        = Column(Text)
    remarks          = Column(Text)
    created_at       = Column(DateTime(timezone=True), server_default=func.now())
    updated_at       = Column(DateTime(timezone=True), onupdate=func.now())


# ── Tour & TA/DA ──────────────────────────────────────────────
class FsTourBill(Base):
    __tablename__ = "fs_tour_bills"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    bill_id        = Column(String(20), unique=True, index=True)
    emp_id         = Column(String(20), index=True)
    emp_name       = Column(String(120))
    designation    = Column(String(100))
    destination    = Column(String(100))
    tour_from      = Column(Date)
    tour_to        = Column(Date)
    days           = Column(Integer)
    purpose        = Column(String(200))
    travel_mode    = Column(String(20))
    advance_drawn  = Column(Numeric(12, 2))
    actual_amount  = Column(Numeric(12, 2))
    adjustment     = Column(Numeric(12, 2))
    status         = Column(String(20), default="Pending")
    days_pending   = Column(Integer, default=0)
    remarks        = Column(Text)
    created_at     = Column(DateTime(timezone=True), server_default=func.now())
    updated_at     = Column(DateTime(timezone=True), onupdate=func.now())


# ── Contingency Bills ─────────────────────────────────────────
class FsContingencyBill(Base):
    __tablename__ = "fs_contingency_bills"

    id           = Column(Integer, primary_key=True, autoincrement=True)
    bill_id      = Column(String(20), unique=True, index=True)
    budget_head  = Column(String(150))
    amount       = Column(Numeric(12, 2))
    payee        = Column(String(150))
    purpose      = Column(Text)
    bill_date    = Column(Date)
    sanction_no  = Column(String(30))
    quotations   = Column(Integer, default=0)
    gst_percent  = Column(Float, default=18.0)
    tds_percent  = Column(Float, default=0.0)
    status       = Column(String(20), default="Pending")
    audit_flag   = Column(Boolean, default=False)
    remarks      = Column(Text)
    created_at   = Column(DateTime(timezone=True), server_default=func.now())
    updated_at   = Column(DateTime(timezone=True), onupdate=func.now())


# ── Procurement Orders ────────────────────────────────────────
class FsProcurementOrder(Base):
    __tablename__ = "fs_procurement_orders"

    id                  = Column(Integer, primary_key=True, autoincrement=True)
    order_id            = Column(String(20), unique=True, index=True)
    item_description    = Column(String(300))
    quantity            = Column(Integer)
    unit_rate           = Column(Numeric(14, 2))
    total_value         = Column(Numeric(14, 2))
    vendor              = Column(String(150))
    category            = Column(String(100))
    method              = Column(String(20))
    bid_reference       = Column(String(100))
    finance_concurrence = Column(Boolean, default=False)
    status              = Column(String(20), default="Pending")
    remarks             = Column(Text)
    created_at          = Column(DateTime(timezone=True), server_default=func.now())
    updated_at          = Column(DateTime(timezone=True), onupdate=func.now())


# ── Indent ────────────────────────────────────────────────────
class FsIndent(Base):
    __tablename__ = "fs_indents"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    indent_id        = Column(String(20), unique=True, index=True)
    raised_by        = Column(String(100))
    department       = Column(String(100))
    item_description = Column(String(300))
    estimated_value  = Column(Numeric(14, 2))
    budget_head      = Column(String(150))
    urgency          = Column(String(10))
    suggested_method = Column(String(30))
    status           = Column(String(20), default="Pending")
    indent_date      = Column(Date)
    remarks          = Column(Text)
    created_at       = Column(DateTime(timezone=True), server_default=func.now())


# ── Budget Heads ──────────────────────────────────────────────
class FsBudgetHead(Base):
    __tablename__ = "fs_budget_heads"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    code        = Column(String(10), unique=True)
    head_name   = Column(String(150))
    fy          = Column(String(10))
    allocation  = Column(Numeric(14, 2))
    expenditure = Column(Numeric(14, 2), default=0)
    surrender   = Column(Numeric(14, 2), default=0)
    created_at  = Column(DateTime(timezone=True), server_default=func.now())
    updated_at  = Column(DateTime(timezone=True), onupdate=func.now())

    @property
    def utilisation_pct(self) -> float:
        if self.allocation and float(self.allocation) > 0:
            return round(float(self.expenditure or 0) / float(self.allocation) * 100, 1)
        return 0.0

    @property
    def balance(self) -> float:
        return float(self.allocation or 0) - float(self.expenditure or 0)


# ── Internal Audit Observations ───────────────────────────────
class FsAuditObservation(Base):
    __tablename__ = "fs_audit_observations"

    id              = Column(Integer, primary_key=True, autoincrement=True)
    obs_id          = Column(String(20), unique=True, index=True)
    para_no         = Column(Integer)
    head            = Column(String(150))
    category        = Column(String(30))
    risk_level      = Column(String(10))
    observation     = Column(Text)
    due_date        = Column(Date)
    responsible     = Column(String(100))
    amount_involved = Column(Numeric(14, 2), default=0)
    status          = Column(String(20), default="Pending")
    atr_reply       = Column(Text)
    fy_quarter      = Column(String(10))
    created_at      = Column(DateTime(timezone=True), server_default=func.now())
    updated_at      = Column(DateTime(timezone=True), onupdate=func.now())


# ── Immutable Audit Log ───────────────────────────────────────
class FsAuditLog(Base):
    __tablename__ = "fs_audit_logs"

    id           = Column(Integer, primary_key=True, autoincrement=True)
    timestamp    = Column(DateTime(timezone=True), server_default=func.now())
    officer_id   = Column(String(30))
    officer_name = Column(String(120))
    action       = Column(Text, nullable=False)
    module       = Column(String(50))
    record_ref   = Column(String(50))
    agent_name   = Column(String(50))
    action_type  = Column(String(30))
    outcome      = Column(String(100))
