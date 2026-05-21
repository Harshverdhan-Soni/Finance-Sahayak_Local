# backend/agents/salary_agent.py
# Real data: grade_pay in emp_salary is often 0.0, hra/ta are NULL
# This is NHM Meghalaya — consolidated salary, not 7th pay commission splits
import re, logging
from sqlalchemy import text
from ihrms_db import AsyncSessionLocal

logger = logging.getLogger(__name__)
S = "hrms"

class SalaryAgent:
    @staticmethod
    async def fetch(message: str) -> tuple[str, list]:
        tool_calls = []
        lines = []

        emp_filter = ""
        nhm = re.search(r'\b(nhm\d+)\b', message, re.IGNORECASE)
        alnum = re.search(r'\b([0-9]{7,}[A-Z])\b', message)
        if nhm:
            eid = nhm.group(1).lower()
            emp_filter = f"AND LOWER(es.emp_id) = '{eid}'"
        elif alnum:
            emp_filter = f"AND es.emp_id = '{alnum.group(1)}'"

        async with AsyncSessionLocal() as session:
            try:
                q = text(f"""
                    SELECT
                        es.emp_id,
                        e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS emp_name,
                        COALESCE(d.desig_name,'N/A')              AS designation,
                        COALESCE(st.store_name,'N/A')             AS location,
                        TO_CHAR(es.for_month,'Mon-YYYY')          AS salary_month,
                        COALESCE(es.basic,0)                      AS basic,
                        COALESCE(es.grade_pay,0)                  AS grade_pay,
                        COALESCE(es.hra,0)                        AS hra,
                        COALESCE(es.ta,0)                         AS ta,
                        COALESCE(es.dra,0)                        AS da,
                        COALESCE(es.npa,0)                        AS npa,
                        COALESCE(es.arrear,0)                     AS arrear,
                        COALESCE(es.gross_salary,0)               AS gross,
                        COALESCE(es.total_deduction,0)            AS deductions,
                        COALESCE(es.net_pay,0)                    AS net_pay,
                        COALESCE(es.remarks,'')                   AS remarks,
                        CASE es.status WHEN 1 THEN 'Active'
                                       ELSE 'Status-'||es.status::text END AS pay_status
                    FROM   {S}.emp_salary  es
                    LEFT JOIN {S}.employee    e  ON e.emp_id  = es.emp_id
                    LEFT JOIN {S}.designation d  ON d.desig_id = e.designation
                    LEFT JOIN {S}.store       st ON st.store_id = e.store_id AND e.store_id > 0
                    WHERE 1=1 {emp_filter}
                    ORDER BY es.for_month DESC
                    LIMIT 10
                """)
                rows = (await session.execute(q)).fetchall()

                tool_calls.append({
                    "tool":   "fetch_salary_records",
                    "args":   {"filter": emp_filter or "latest 10",
                               "joins":  "employee+designation+store"},
                    "result": f"{len(rows)} salary records fetched"
                })

                if rows:
                    lines.append("=== SALARY RECORDS ===")
                    for r in rows:
                        lines.append(
                            f"\n  Employee    : {r[1]} ({r[0]})"
                            f"\n  Designation : {r[2]}  |  Location: {r[3]}"
                            f"\n  Month       : {r[4]}"
                            f"\n  Basic Pay   : ₹{r[5]:>10,.2f}"
                            + (f"\n  Grade Pay   : ₹{r[6]:>10,.2f}" if r[6] else "")
                            + (f"\n  HRA         : ₹{r[7]:>10,.2f}" if r[7] else "")
                            + (f"\n  TA          : ₹{r[8]:>10,.2f}" if r[8] else "")
                            + (f"\n  DA          : ₹{r[9]:>10,.2f}" if r[9] else "")
                            + (f"\n  NPA         : ₹{r[10]:>10,.2f}" if r[10] else "")
                            + (f"\n  Arrear      : ₹{r[11]:>10,.2f}" if r[11] else "")
                            + f"\n  ─────────────────────────────"
                            f"\n  Gross Pay   : ₹{r[12]:>10,.2f}"
                            + (f"\n  Deductions  : ₹{r[13]:>10,.2f}" if r[13] else "")
                            + f"\n  Net Pay     : ₹{r[14]:>10,.2f}"
                            + (f"\n  Remarks     : {r[15]}" if r[15] else "")
                            + f"\n  {'─'*38}"
                        )
                else:
                    lines.append("No salary records found.")

                # ── Deductions ────────────────────────────────────
                if emp_filter:
                    # extract emp_id string for deduction query
                    eid_val = nhm.group(1).lower() if nhm else alnum.group(1) if alnum else None
                    if eid_val:
                        ded_q = text(f"""
                            SELECT epf, direct_tax, prof_tax, leave_without_pay
                            FROM {S}.emp_deduction
                            WHERE LOWER(emp_id) = '{eid_val}'
                            LIMIT 1
                        """)
                        ded = (await session.execute(ded_q)).fetchone()
                        tool_calls.append({
                            "tool": "fetch_deductions",
                            "args": {"emp_id": eid_val},
                            "result": "1 deduction record" if ded else "no deduction record"
                        })
                        if ded:
                            lines.append(f"\n=== DEDUCTIONS for {eid_val} ===")
                            lines.append(f"  EPF          : ₹{ded[0] or 0:>8,.2f}")
                            lines.append(f"  Income Tax   : ₹{ded[1] or 0:>8,.2f}")
                            lines.append(f"  Prof. Tax    : ₹{ded[2] or 0:>8,.2f}")
                            lines.append(f"  LWP Deduct   : ₹{ded[3] or 0:>8,.2f}")

            except Exception as e:
                logger.error(f"SalaryAgent error: {e}")
                lines.append(f"DB error: {e}")

        return "\n".join(lines), tool_calls
