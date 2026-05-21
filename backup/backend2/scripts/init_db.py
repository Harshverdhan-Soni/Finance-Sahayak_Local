"""
Finance-SAHAYAK · Database Initialisation Script
Run once to create tables and load sample CDAC finance data.

Usage:
    cd finance-sahayak/backend
    python scripts/init_db.py
"""

import asyncio
import sys
import os

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy import text
from datetime import date, timedelta

from app.config import get_settings
from app.database import Base
from app.models.finance import (
    Employee, SalaryRecord, MedicalClaim, TourBill,
    ContingencyBill, ProcurementOrder, Indent,
    BudgetHead, AuditObservation
)

settings = get_settings()


async def create_schema(engine):
    """Create the finance_sahayak schema if needed."""
    async with engine.begin() as conn:
        await conn.execute(text("CREATE SCHEMA IF NOT EXISTS public"))
        await conn.run_sync(Base.metadata.create_all)
    print("✓ Tables created")


async def seed_employees(session: AsyncSession):
    employees = [
        Employee(emp_id="EMP001", name="SHRI RAJESH SHARMA",    designation="Scientist-D",    department="AI Research",     pay_level=11, basic_pay=67700,  bank_account="SBI ****4421", bank_name="SBI",  cghs_beneficiary=True),
        Employee(emp_id="EMP002", name="SMT MEERA KRISHNAN",    designation="Scientist-C",    department="AI Research",     pay_level=10, basic_pay=56100,  bank_account="PNB ****8832", bank_name="PNB",  cghs_beneficiary=True),
        Employee(emp_id="EMP003", name="SHRI AMIT VERMA",       designation="Tech Officer",   department="Systems Div.",    pay_level=8,  basic_pay=44900,  bank_account="BOB ****2210", bank_name="BOB",  cghs_beneficiary=False),
        Employee(emp_id="EMP004", name="KU SUNITA PATEL",       designation="Sr. Tech Asst.", department="Systems Div.",    pay_level=7,  basic_pay=35400,  bank_account="SBI ****7733", bank_name="SBI",  cghs_beneficiary=True),
        Employee(emp_id="EMP005", name="SHRI DINESH MISHRA",    designation="Admin Officer",  department="Administration",  pay_level=8,  basic_pay=47600,  bank_account="HDFC ****9921",bank_name="HDFC", cghs_beneficiary=True),
        Employee(emp_id="EMP006", name="SMT KAVITHA NAIR",      designation="Accounts Asst.", department="Finance Wing",    pay_level=6,  basic_pay=29200,  bank_account="SBI ****3344", bank_name="SBI",  cghs_beneficiary=True),
        Employee(emp_id="EMP007", name="SHRI PRADEEP KUMAR",    designation="Tech Officer",   department="HPC Centre",      pay_level=8,  basic_pay=44900,  bank_account="BOI ****8821", bank_name="BOI",  cghs_beneficiary=True),
        Employee(emp_id="EMP008", name="SMT ANITA SINGH",       designation="Programmer",     department="Software Div.",   pay_level=7,  basic_pay=35400,  bank_account="PNB ****5566", bank_name="PNB",  cghs_beneficiary=True),
    ]
    session.add_all(employees)
    await session.flush()
    print(f"✓ {len(employees)} employees seeded")
    return employees


async def seed_salary(session: AsyncSession, employees: list):
    records = []
    month = "MAR-2026"
    statuses = ["Pending", "Approved", "Pending", "Held", "Paid", "Pending", "Pending", "Approved"]
    for i, emp in enumerate(employees):
        basic = float(emp.basic_pay)
        da    = round(basic * 0.35, 2)
        hra   = round(basic * 0.20, 2)
        ta    = 3600 if emp.pay_level >= 8 else 1800
        gross = basic + da + hra + ta
        pf    = round(basic * 0.12, 2)
        nps   = round(basic * 0.10, 2)
        ded   = pf + nps
        net   = gross - ded
        rec   = SalaryRecord(
            record_id=f"SAL/MAR/26/{str(i+1).zfill(3)}",
            employee_id=emp.id,
            month=month,
            basic=basic, da=da, hra=hra, ta=ta, gross=round(gross,2),
            pf=pf, nps=nps, total_deductions=ded, net_pay=round(net,2),
            status=statuses[i],
        )
        records.append(rec)
    session.add_all(records)
    print(f"✓ {len(records)} salary records seeded")


async def seed_medical(session: AsyncSession, employees: list):
    claims = [
        MedicalClaim(claim_id="MED/26/041", employee_id=employees[0].id, hospital="AIIMS Delhi",            diagnosis="Cardiac Catheterization",  admission_date=date(2026,1,5),  discharge_date=date(2026,1,9),  amount_claimed=84200,  cghs_applicable=True,  status="Pending",     days_pending=79, documents_submitted="Discharge Summary,Bills,CGHS Card"),
        MedicalClaim(claim_id="MED/26/038", employee_id=employees[1].id, hospital="KEM Hospital Mumbai",    diagnosis="Maternity & Delivery",       admission_date=date(2026,2,10), discharge_date=date(2026,2,12), amount_claimed=22400,  cghs_applicable=True,  status="Approved",    days_pending=42, documents_submitted="Discharge Summary,Bills"),
        MedicalClaim(claim_id="MED/26/035", employee_id=employees[2].id, hospital="Narayana Health Pune",   diagnosis="Knee Replacement Surgery",   admission_date=date(2026,1,15), discharge_date=date(2026,1,22), amount_claimed=148600, cghs_applicable=False, status="Under Audit", days_pending=65, documents_submitted="Discharge,OT Notes,Bills,Referral"),
        MedicalClaim(claim_id="MED/26/030", employee_id=employees[3].id, hospital="Sassoon Hospital Pune",  diagnosis="Appendectomy",               admission_date=date(2026,3,1),  discharge_date=date(2026,3,4),  amount_claimed=8600,   cghs_applicable=True,  status="Settled",     days_pending=0,  documents_submitted="Discharge Summary,Bills"),
        MedicalClaim(claim_id="MED/26/027", employee_id=employees[4].id, hospital="Jehangir Hospital Pune", diagnosis="Cataract Surgery (both)",    admission_date=date(2026,2,20), discharge_date=date(2026,2,20), amount_claimed=34800,  cghs_applicable=True,  status="Pending",     days_pending=29, documents_submitted="OT Certificate,Bills"),
    ]
    session.add_all(claims)
    print(f"✓ {len(claims)} medical claims seeded")


async def seed_tour(session: AsyncSession, employees: list):
    bills = [
        TourBill(bill_id="TA/26/089", employee_id=employees[0].id, destination="Delhi",     tour_from=date(2026,3,15), tour_to=date(2026,3,17), days=3, purpose="Ministry Review Meeting", travel_mode="Air",   advance_drawn=12000, actual_amount=14800, adjustment=2800,   status="Pending",  days_pending=4),
        TourBill(bill_id="TA/26/081", employee_id=employees[1].id, destination="Bengaluru", tour_from=date(2026,3,1),  tour_to=date(2026,3,4),  days=4, purpose="IEEE Conference",         travel_mode="Air",   advance_drawn=18000, actual_amount=16400, adjustment=-1600, status="Pending",  days_pending=17),
        TourBill(bill_id="TA/26/074", employee_id=employees[2].id, destination="Mumbai",    tour_from=date(2026,2,20), tour_to=date(2026,2,21), days=2, purpose="Client Interaction NPCI", travel_mode="Train", advance_drawn=5000,  actual_amount=4800,  adjustment=-200,  status="Settled",  days_pending=0),
        TourBill(bill_id="TA/26/066", employee_id=employees[3].id, destination="Hyderabad", tour_from=date(2026,2,5),  tour_to=date(2026,2,7),  days=3, purpose="Training NIELIT",         travel_mode="Train", advance_drawn=7000,  actual_amount=8200,  adjustment=1200,  status="Overdue",  days_pending=44),
        TourBill(bill_id="TA/26/058", employee_id=employees[4].id, destination="Chennai",   tour_from=date(2026,1,25), tour_to=date(2026,1,26), days=2, purpose="Audit Review Meeting",    travel_mode="Air",   advance_drawn=9000,  actual_amount=9000,  adjustment=0,     status="Approved", days_pending=0),
    ]
    session.add_all(bills)
    print(f"✓ {len(bills)} tour bills seeded")


async def seed_contingency(session: AsyncSession):
    bills = [
        ContingencyBill(bill_id="CB/26/214", budget_head="Office Stationery & Printing",  amount=28400,  payee="Modern Stationers Pune",   purpose="Annual stationery Q4",       bill_date=date(2026,3,12), sanction_no="DDO/26/142", quotations=3, status="Pending",    gst_percent=18, tds_percent=0,  audit_flag=False),
        ContingencyBill(bill_id="CB/26/208", budget_head="Vehicle Fuel & Maintenance",    amount=42800,  payee="HP Petrol Pump & Auto",    purpose="Official vehicles Q4",       bill_date=date(2026,3,8),  sanction_no="DDO/26/138", quotations=1, status="Approved",   gst_percent=18, tds_percent=0,  audit_flag=False),
        ContingencyBill(bill_id="CB/26/198", budget_head="Computer & Peripherals Repair", amount=86000,  payee="TechCare Solutions Pune",  purpose="Server room AC + network",   bill_date=date(2026,3,1),  sanction_no="DDO/26/131", quotations=3, status="Pending",    gst_percent=18, tds_percent=2,  audit_flag=False),
        ContingencyBill(bill_id="CB/26/188", budget_head="Workshop & Training Expenses",  amount=124000, payee="Multiple Vendors",          purpose="AI Workshop — 2 batches",   bill_date=date(2026,2,20), sanction_no="DDO/26/124", quotations=3, status="Under Audit",gst_percent=18, tds_percent=10, audit_flag=True),
        ContingencyBill(bill_id="CB/26/175", budget_head="Electricity & Water Charges",   amount=18600,  payee="MSEDCL / Municipal Corp",  purpose="CDAC HQ utility Feb 2026",  bill_date=date(2026,2,15), sanction_no="Auto",       quotations=0, status="Settled",    gst_percent=0,  tds_percent=0,  audit_flag=False),
    ]
    session.add_all(bills)
    print(f"✓ {len(bills)} contingency bills seeded")


async def seed_procurement(session: AsyncSession):
    orders = [
        ProcurementOrder(order_id="GEM/26/041", item_description="Servers Dell PowerEdge R750 × 4",      quantity=4,  unit_rate=420000,  total_value=1680000,  vendor="Dell India Pvt. Ltd.",    category="IT Infrastructure", method="GeM",       status="Pending",    bid_reference="GeM Bid #GEM-2026-04122", finance_concurrence=False),
        ProcurementOrder(order_id="GEM/26/038", item_description="Laptops HP EliteBook × 25",            quantity=25, unit_rate=82000,   total_value=2050000,  vendor="HP India Sales",           category="IT Equipment",      method="GeM",       status="Approved",   bid_reference="GeM Bid #GEM-2026-03894", finance_concurrence=True),
        ProcurementOrder(order_id="LTE/26/014", item_description="Network Switches Cisco SG350 × 10",   quantity=10, unit_rate=38000,   total_value=380000,   vendor="Cisco Systems India",      category="Networking",        method="LTE",       status="Processing", bid_reference="LTE-2026-014",            finance_concurrence=False),
        ProcurementOrder(order_id="GEM/26/033", item_description="UPS Systems 5KVA × 8",                quantity=8,  unit_rate=65000,   total_value=520000,   vendor="Numeric UPS Systems",      category="Power Equipment",   method="GeM",       status="Pending",    bid_reference="GeM Bid #GEM-2026-03321", finance_concurrence=False),
        ProcurementOrder(order_id="OT/26/008",  item_description="Custom ASIC Fabrication — RISC-V",    quantity=1,  unit_rate=8400000, total_value=8400000,  vendor="SCL Mohali (Govt. PSU)",   category="R&D Components",    method="SingleSrc", status="Sanctioned", bid_reference="MoU-Based Single Source", finance_concurrence=True),
    ]
    session.add_all(orders)
    print(f"✓ {len(orders)} procurement orders seeded")


async def seed_budget(session: AsyncSession):
    heads = [
        BudgetHead(code="A.01", head_name="Salaries & Allowances",       fy="2025-26", allocation=4840, expenditure=3622, surrender=0),
        BudgetHead(code="A.02", head_name="Professional Services",        fy="2025-26", allocation=6280, expenditure=4456, surrender=0),
        BudgetHead(code="B.01", head_name="Capital — IT Infrastructure",  fy="2025-26", allocation=3860, expenditure=2282, surrender=200),
        BudgetHead(code="B.02", head_name="Capital — Civil Works",        fy="2025-26", allocation=2840, expenditure=1640, surrender=400),
        BudgetHead(code="C.01", head_name="Travel & Transportation",      fy="2025-26", allocation=840,  expenditure=674,  surrender=0),
        BudgetHead(code="C.02", head_name="Contingency & Office Exp.",    fy="2025-26", allocation=620,  expenditure=442,  surrender=0),
        BudgetHead(code="D.01", head_name="R&D Projects",                 fy="2025-26", allocation=6820, expenditure=4284, surrender=0),
        BudgetHead(code="D.02", head_name="HPC / Cloud Infrastructure",   fy="2025-26", allocation=2480, expenditure=1962, surrender=0),
        BudgetHead(code="E.01", head_name="Training & Skill Dev.",        fy="2025-26", allocation=580,  expenditure=388,  surrender=0),
        BudgetHead(code="F.01", head_name="Manpower (Contract/Cons.)",    fy="2025-26", allocation=1640, expenditure=1024, surrender=0),
    ]
    session.add_all(heads)
    print(f"✓ {len(heads)} budget heads seeded")


async def seed_audit(session: AsyncSession):
    obs = [
        AuditObservation(obs_id="IA/Q4/26/001", para_no=1, head="Salary Overpayment",          category="Financial",  risk_level="High",   observation="4 employees paid at incorrect pay level post-promotion. Excess: ₹1,84,200. Recovery pending.", due_date=date(2026,4,30), responsible="AO Finance",         amount_involved=184200, status="Pending",     fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/002", para_no=2, head="Medical Claim Admissibility",  category="Compliance", risk_level="High",   observation="MED/26/035 (₹1,48,600) — non-empanelled hospital. CGHS admissibility in question.",           due_date=date(2026,4,30), responsible="FC",                 amount_involved=148600, status="Pending",     fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/003", para_no=3, head="GeM Procurement Bypass",       category="Compliance", risk_level="High",   observation="LTE/26/014 (₹3.8L) — GeM availability not checked before LTE. Non-compliance MoF OM.",        due_date=date(2026,4,30), responsible="PO",                 amount_involved=380000, status="In Progress", fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/004", para_no=4, head="TA/DA Overdue Recovery",       category="Procedural", risk_level="Medium", observation="22 TA/DA bills not settled within 15 days. Exposure: ₹62,000. 10% DA deduction not applied.",  due_date=date(2026,4,30), responsible="AO Finance",         amount_involved=62000,  status="Pending",     fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/005", para_no=5, head="Bank Reconciliation Lapse",    category="Compliance", risk_level="High",   observation="Q3 FY 2025-26 bank reconciliation incomplete. Unreconciled: ₹4.2L. GFR Rule 77.",              due_date=date(2026,4,30), responsible="Accounts Officer",   amount_involved=420000, status="Pending",     fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/006", para_no=6, head="Security Deposit Non-Recovery",category="Financial",  risk_level="Medium", observation="Contractor SD ₹19,000 not recovered before work order. GFR Rule 202 violation.",                due_date=date(2026,4,30), responsible="AO Finance",         amount_involved=19000,  status="In Progress", fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/007", para_no=7, head="Capital Expenditure Lapsing",  category="Financial",  risk_level="Medium", observation="₹6Cr capital budget at risk of lapsing. Re-appropriation not filed despite FC instructions.",   due_date=date(2026,4,15), responsible="Finance Controller", amount_involved=60000000,status="Pending",    fy_quarter="Q4-2025-26"),
        AuditObservation(obs_id="IA/Q4/26/008", para_no=8, head="TDS Non-Deposit",              category="Compliance", risk_level="Medium", observation="TDS ₹24,600 deducted Nov 2025 — not deposited within 7 days. Interest liability accruing.",    due_date=date(2026,4,30), responsible="AO",                 amount_involved=24600,  status="Resolved",    fy_quarter="Q4-2025-26"),
    ]
    session.add_all(obs)
    print(f"✓ {len(obs)} audit observations seeded")


async def main():
    print(f"\n{'='*55}")
    print(f"  Finance-SAHAYAK · DB Initialisation")
    print(f"  DB: {settings.ihrms_host}:{settings.ihrms_port}/{settings.ihrms_db}")
    print(f"{'='*55}\n")

    engine = create_async_engine(settings.db_url, echo=False)
    SessionLocal = async_sessionmaker(engine, expire_on_commit=False)

    try:
        await create_schema(engine)

        async with SessionLocal() as session:
            async with session.begin():
                employees = await seed_employees(session)
                await seed_salary(session, employees)
                await seed_medical(session, employees)
                await seed_tour(session, employees)
                await seed_contingency(session)
                await seed_procurement(session)
                await seed_budget(session)
                await seed_audit(session)

        print(f"\n✓ All data seeded successfully!")
        print(f"\nYou can now start the backend:")
        print(f"  uvicorn main:app --reload --port 8000\n")

    except Exception as e:
        print(f"\n✗ Error: {e}")
        print(f"\nMake sure PostgreSQL is running and the DB exists:")
        print(f"  createdb -h {settings.ihrms_host} -p {settings.ihrms_port} -U {settings.ihrms_user} {settings.ihrms_db}")
        raise
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
