# backend/agents/employee_agent.py
import re, logging
from sqlalchemy import text
from ihrms_db import AsyncSessionLocal

logger = logging.getLogger(__name__)
S = "hrms"

class EmployeeAgent:
    @staticmethod
    async def fetch(message: str) -> tuple[str, list]:
        tool_calls = []
        lines = []

        # ── Parse what the user is looking for ───────────────────
        # Matches: "id 1", "id=690", "nhm0002098", "2016700166Q"
        where_clause = ""
        search_term  = ""

        # Integer id (primary key)
        int_match = re.search(r'\bid\s*[=:]?\s*(\d+)\b', message, re.IGNORECASE)
        # nhm-style emp_id
        nhm_match = re.search(r'\b(nhm\d+)\b', message, re.IGNORECASE)
        # alphanumeric emp_id like 2016700166Q
        alnum_match = re.search(r'\b([0-9]{7,}[A-Z])\b', message)
        # Name search
        name_match = re.search(r'(?:name|employee|staff|details\s+of)\s+["\']?([A-Za-z ]{3,})["\']?',
                                message, re.IGNORECASE)

        if int_match:
            val = int_match.group(1)
            where_clause = f"WHERE e.id = {val}"
            search_term  = f"id={val}"
        elif nhm_match:
            val = nhm_match.group(1).lower()
            where_clause = f"WHERE LOWER(e.emp_id) = '{val}'"
            search_term  = f"emp_id={val}"
        elif alnum_match:
            val = alnum_match.group(1)
            where_clause = f"WHERE e.emp_id = '{val}'"
            search_term  = f"emp_id={val}"
        elif name_match:
            val = name_match.group(1).strip()
            where_clause = f"WHERE LOWER(e.first_name||' '||COALESCE(e.last_name,'')) LIKE LOWER('%{val}%')"
            search_term  = f"name LIKE %{val}%"

        limit = "LIMIT 1" if where_clause else "LIMIT 10"

        async with AsyncSessionLocal() as session:
            try:
                q = text(f"""
                    SELECT
                        e.id,
                        e.emp_id,
                        TRIM(COALESCE(e.title,'')||' '||e.first_name||' '||
                             COALESCE(NULLIF(e.middle_name,''),'')||' '||
                             COALESCE(NULLIF(e.last_name),''  )) AS full_name,
                        COALESCE(d.desig_name, 'N/A')            AS designation,
                        CASE WHEN e.store_id > 0
                             THEN COALESCE(st.store_name,'N/A')
                             ELSE 'Not Assigned'
                        END                                       AS posting,
                        COALESCE(gp.grade_name, 'N/A')           AS grade,
                        COALESCE(gp.grade_pay::text, 'N/A')      AS grade_pay,
                        COALESCE(e.bacic_pay::text, 'N/A')       AS basic_pay,
                        COALESCE(e.email_id, 'N/A')              AS email,
                        COALESCE(e.contact_no, 'N/A')            AS contact,
                        COALESCE(TO_CHAR(e.joining_date,'DD-Mon-YYYY'),'N/A') AS joining_date,
                        COALESCE(TO_CHAR(e.birth_date,'DD-Mon-YYYY'),'N/A')   AS dob,
                        CASE e.status WHEN 1 THEN 'Active' ELSE 'Inactive' END AS status,
                        COALESCE(e.gender,'N/A')                 AS gender
                    FROM   {S}.employee     e
                    LEFT JOIN {S}.designation d
                           ON d.desig_id = e.designation
                    LEFT JOIN {S}.store       st
                           ON st.store_id = e.store_id AND e.store_id > 0
                    LEFT JOIN {S}.grade_pay   gp
                           ON gp.grade_pay_id = e.grade_pay_id
                    {where_clause}
                    ORDER BY e.id
                    {limit}
                """)
                rows = (await session.execute(q)).fetchall()

                tool_calls.append({
                    "tool":   "fetch_employee_profile",
                    "args":   {"search": search_term or "recent 10",
                               "joins":  "designation + store + grade_pay"},
                    "result": f"{len(rows)} employee record(s) fetched"
                })

                if rows:
                    lines.append("=== EMPLOYEE PROFILE(S) ===")
                    for r in rows:
                        lines.append(
                            f"\n  Integer PK (id) : {r[0]}"
                            f"\n  Employee ID     : {r[1]}"
                            f"\n  Full Name       : {r[2]}"
                            f"\n  Designation     : {r[3]}"
                            f"\n  Posted At       : {r[4]}"
                            f"\n  Grade / Pay Band: {r[5]}  |  Grade Pay: ₹{r[6]}"
                            f"\n  Basic Pay       : ₹{r[7]}"
                            f"\n  Email           : {r[8]}"
                            f"\n  Contact         : {r[9]}"
                            f"\n  Joining Date    : {r[10]}"
                            f"\n  Date of Birth   : {r[11]}"
                            f"\n  Status          : {r[12]}"
                            f"\n  Gender          : {r[13]}"
                            f"\n  {'─'*40}"
                        )
                else:
                    lines.append(f"No employee found for: '{search_term or message}'")
                    # Show hint: first 10 employees
                    hint = (await session.execute(text(f"""
                        SELECT id, emp_id,
                               first_name||' '||COALESCE(last_name,'') AS name
                        FROM {S}.employee ORDER BY id LIMIT 10
                    """))).fetchall()
                    lines.append("\nAvailable employees (first 10):")
                    for h in hint:
                        lines.append(f"  id={h[0]}  emp_id={h[1]}  name={h[2]}")

                # ── Leave summary for the found employee ──────────
                if rows and where_clause:
                    eid = rows[0][1]   # emp_id string
                    lb = (await session.execute(text(f"""
                        SELECT lt.leave_type_code,
                               lb.leave_balance, lb.leave_available, lb.leave_pending
                        FROM   {S}.leave_balance lb
                        JOIN   {S}.leave_type lt ON lt.leave_type_id = lb.leave_type_id
                        WHERE  lb.emp_id = '{eid}'
                        ORDER  BY lt.leave_type_code
                    """))).fetchall()
                    tool_calls.append({
                        "tool":   "fetch_leave_balance_for_employee",
                        "args":   {"emp_id": eid},
                        "result": f"{len(lb)} leave balance rows"
                    })
                    if lb:
                        lines.append(f"\n=== LEAVE BALANCES for {eid} ===")
                        for b in lb:
                            lines.append(f"  {b[0]:<6} Total:{b[1]}  Available:{b[2]}  Pending:{b[3]}")

            except Exception as e:
                logger.error(f"EmployeeAgent error: {e}")
                lines.append(f"DB error: {e}")

        return "\n".join(lines), tool_calls
