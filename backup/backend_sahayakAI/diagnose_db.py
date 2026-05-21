#!/usr/bin/env python3
"""
Run: python3 diagnose_db.py
Prints exactly what your DB has so we can fix the agents precisely.
"""
import asyncio
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import text

DATABASE_URL = "postgresql+asyncpg://postgres:cdacsil@localhost:5434/hrmis"
S = "hrms"

engine = create_async_engine(DATABASE_URL, echo=False)
Sess   = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def q(session, sql, label):
    try:
        r = await session.execute(text(sql))
        rows = r.fetchall()
        print(f"\n{'─'*60}")
        print(f"  {label}  ({len(rows)} rows)")
        print(f"{'─'*60}")
        for row in rows:
            print(" ", dict(zip(r.keys(), row)))
        return rows
    except Exception as e:
        print(f"\n  ERROR [{label}]: {e}")
        return []

async def main():
    async with Sess() as s:

        print("\n" + "="*60)
        print("  SAHAYAK-AI — iHRMS LIVE DB DIAGNOSTIC")
        print("="*60)

        # ── Row counts ────────────────────────────────────────────
        tbls = ["employee","designation","store","grade_pay","dept",
                "leave_entry","leave_balance","leave_type","leave_status",
                "emp_salary","emp_deduction","emp_promotion",
                "emp_attendance","employee_posting_history",
                "grievance","letters","holiday","notifications"]
        print("\n📊 ROW COUNTS:")
        for t in tbls:
            try:
                c = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.{t}"))).scalar()
                print(f"  {t:<35} {c:>6} rows")
            except Exception as e:
                print(f"  {t:<35} ERROR: {e}")

        # ── employee — show id vs emp_id and name ─────────────────
        await q(s, f"""
            SELECT id, emp_id, title, first_name, middle_name, last_name,
                   designation, store_id, grade_pay_id, bacic_pay,
                   status, email_id, contact_no,
                   TO_CHAR(joining_date,'DD-Mon-YYYY') AS joining_date
            FROM {S}.employee LIMIT 5
        """, "EMPLOYEE — first 5 rows (note id vs emp_id)")

        # ── designation ───────────────────────────────────────────
        await q(s, f"SELECT desig_id, desig_name, grade FROM {S}.designation LIMIT 20",
                "DESIGNATION — all rows")

        # ── store (posting locations) ─────────────────────────────
        await q(s, f"SELECT store_id, store_name, address FROM {S}.store LIMIT 10",
                "STORE — first 10 (posting locations)")

        # ── grade_pay ─────────────────────────────────────────────
        await q(s, f"SELECT grade_pay_id, grade_name, grade_pay, starting_pay FROM {S}.grade_pay",
                "GRADE_PAY — all rows")

        # ── leave_type ────────────────────────────────────────────
        await q(s, f"SELECT leave_type_id, leave_type, leave_type_code, no_of_days FROM {S}.leave_type",
                "LEAVE_TYPE — all rows")

        # ── leave_status (is this a separate table?) ──────────────
        await q(s, f"SELECT * FROM {S}.leave_status LIMIT 10",
                "LEAVE_STATUS — all rows (status labels)")

        # ── leave_entry with JOIN ─────────────────────────────────
        await q(s, f"""
            SELECT le.leave_id, le.emp_id,
                   e.first_name||' '||COALESCE(e.last_name,'') AS emp_name,
                   lt.leave_type_code,
                   TO_CHAR(le.leave_from_date,'DD-Mon-YYYY') AS from_dt,
                   TO_CHAR(le.leave_to_date,'DD-Mon-YYYY')   AS to_dt,
                   le.no_of_days, le.status, le.leave_reason
            FROM {S}.leave_entry le
            LEFT JOIN {S}.employee   e  ON e.emp_id = le.emp_id
            LEFT JOIN {S}.leave_type lt ON lt.leave_type_id = le.leave_type_id
            ORDER BY le.leave_id DESC LIMIT 5
        """, "LEAVE_ENTRY — last 5 with JOINed names")

        # ── leave_balance with JOIN ───────────────────────────────
        await q(s, f"""
            SELECT lb.emp_id,
                   e.first_name||' '||COALESCE(e.last_name,'') AS name,
                   lt.leave_type_code,
                   lb.leave_balance, lb.leave_available, lb.leave_pending
            FROM {S}.leave_balance lb
            LEFT JOIN {S}.employee   e  ON e.emp_id = lb.emp_id
            LEFT JOIN {S}.leave_type lt ON lt.leave_type_id = lb.leave_type_id
            LIMIT 10
        """, "LEAVE_BALANCE — first 10 with names")

        # ── emp_salary with JOIN ──────────────────────────────────
        await q(s, f"""
            SELECT es.emp_id,
                   e.first_name||' '||COALESCE(e.last_name,'') AS name,
                   TO_CHAR(es.for_month,'Mon-YYYY') AS month,
                   es.basic, es.grade_pay, es.hra, es.ta,
                   es.gross_salary, es.net_pay
            FROM {S}.emp_salary es
            LEFT JOIN {S}.employee e ON e.emp_id = es.emp_id
            ORDER BY es.for_month DESC LIMIT 5
        """, "EMP_SALARY — last 5 with names")

        # ── grievance ─────────────────────────────────────────────
        await q(s, f"""
            SELECT complaint_id, full_name, complaint_summary, status
            FROM {S}.grievance LIMIT 5
        """, "GRIEVANCE — first 5")

        # ── letters ───────────────────────────────────────────────
        await q(s, f"""
            SELECT letter_id, letter_no,
                   TO_CHAR(letter_date,'DD-Mon-YYYY') AS date,
                   subject, sent_from, sent_to
            FROM {S}.letters ORDER BY letter_date DESC NULLS LAST LIMIT 5
        """, "LETTERS — last 5")

        # ── emp_attendance with JOIN ──────────────────────────────
        await q(s, f"""
            SELECT a.emp_id,
                   e.first_name||' '||COALESCE(e.last_name,'') AS name,
                   TO_CHAR(a.day,'DD-Mon-YYYY') AS day,
                   a.intime, a.outtime, a.status
            FROM {S}.emp_attendance a
            LEFT JOIN {S}.employee e ON e.emp_id = a.emp_id
            ORDER BY a.day DESC LIMIT 5
        """, "EMP_ATTENDANCE — last 5 with names")

        # ── CRITICAL: test lookup by id=1 ─────────────────────────
        print(f"\n{'─'*60}")
        print("  LOOKUP TEST: employee where id=1")
        print(f"{'─'*60}")
        await q(s, f"""
            SELECT e.id, e.emp_id,
                   e.first_name||' '||COALESCE(e.middle_name,'')||' '||COALESCE(e.last_name,'') AS full_name,
                   d.desig_name, st.store_name, gp.grade_name, gp.grade_pay, e.bacic_pay
            FROM {S}.employee e
            LEFT JOIN {S}.designation d  ON d.desig_id     = e.designation
            LEFT JOIN {S}.store       st ON st.store_id     = e.store_id
            LEFT JOIN {S}.grade_pay   gp ON gp.grade_pay_id = e.grade_pay_id
            WHERE e.id = 1
        """, "Employee id=1 full profile")

    print("\n" + "="*60)
    print("  DIAGNOSTIC COMPLETE — paste output to Claude")
    print("="*60 + "\n")

asyncio.run(main())
ls
