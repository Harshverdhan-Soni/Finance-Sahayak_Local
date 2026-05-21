# backend/agents/leave_agent.py
import re, logging
from sqlalchemy import text
from ihrms_db import AsyncSessionLocal

logger = logging.getLogger(__name__)
S = "hrms"

# Real leave_status from DB: 1=Submitted, 2=Approved by RA, 3=Rejected by RA,
#                            4=Approved by HR, 5=Rejected by HR, 6=Cancelled by HR
# Note: status=0 and status=24 seen in data — handle with COALESCE
STATUS_SQL = """
    COALESCE(ls.leave_status,
        CASE le.status
            WHEN 0 THEN 'Draft'
            WHEN 1 THEN 'Submitted'
            WHEN 2 THEN 'Approved by RA'
            WHEN 3 THEN 'Rejected by RA'
            WHEN 4 THEN 'Approved by HR'
            WHEN 5 THEN 'Rejected by HR'
            WHEN 6 THEN 'Cancelled'
            ELSE 'Status-'||le.status::text
        END
    )
"""

class LeaveAgent:
    @staticmethod
    async def fetch(message: str) -> tuple[str, list]:
        tool_calls = []
        lines = []

        # Parse emp_id from message
        emp_filter_le = ""
        emp_filter_lb = ""
        nhm = re.search(r'\b(nhm\d+)\b', message, re.IGNORECASE)
        alnum = re.search(r'\b([0-9]{7,}[A-Z])\b', message)
        if nhm:
            eid = nhm.group(1).lower()
            emp_filter_le = f"AND LOWER(le.emp_id) = '{eid}'"
            emp_filter_lb = f"AND LOWER(lb.emp_id) = '{eid}'"
        elif alnum:
            eid = alnum.group(1)
            emp_filter_le = f"AND le.emp_id = '{eid}'"
            emp_filter_lb = f"AND lb.emp_id = '{eid}'"

        async with AsyncSessionLocal() as session:
            try:
                # ── 1. Leave applications ─────────────────────────
                q = text(f"""
                    SELECT
                        le.leave_id,
                        le.emp_id,
                        e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS emp_name,
                        COALESCE(d.desig_name,'N/A')              AS designation,
                        lt.leave_type,
                        lt.leave_type_code,
                        TO_CHAR(le.leave_from_date,'DD-Mon-YYYY') AS from_date,
                        TO_CHAR(le.leave_to_date,  'DD-Mon-YYYY') AS to_date,
                        le.no_of_days,
                        {STATUS_SQL}                              AS status,
                        le.leave_reason,
                        TO_CHAR(le.leave_app_date,'DD-Mon-YYYY')  AS applied_on,
                        e2.first_name||' '||COALESCE(e2.last_name,'') AS approved_by
                    FROM   {S}.leave_entry  le
                    LEFT JOIN {S}.employee    e   ON e.emp_id         = le.emp_id
                    LEFT JOIN {S}.designation d   ON d.desig_id       = e.designation
                    LEFT JOIN {S}.leave_type  lt  ON lt.leave_type_id = le.leave_type_id
                    LEFT JOIN {S}.leave_status ls ON ls.leave_status_id = le.status
                    LEFT JOIN {S}.employee    e2  ON e2.emp_id        = le.approved_by
                    WHERE 1=1 {emp_filter_le}
                    ORDER BY le.leave_id DESC
                    LIMIT 15
                """)
                entries = (await session.execute(q)).fetchall()

                tool_calls.append({
                    "tool":   "fetch_leave_applications",
                    "args":   {"filter": emp_filter_le or "recent 15",
                               "joins":  "employee+designation+leave_type+leave_status"},
                    "result": f"{len(entries)} leave applications fetched"
                })

                if entries:
                    lines.append("=== LEAVE APPLICATIONS ===")
                    for e in entries:
                        lines.append(
                            f"\n  Leave ID    : {e[0]}"
                            f"\n  Employee    : {e[2]} ({e[1]})  —  {e[3]}"
                            f"\n  Leave Type  : {e[4]} ({e[5]})"
                            f"\n  Period      : {e[6]}  to  {e[7]}  ({e[8]} days)"
                            f"\n  Status      : {e[9]}"
                            f"\n  Reason      : {e[10] or 'N/A'}"
                            f"\n  Applied On  : {e[11]}"
                            f"\n  Approved By : {e[12] or 'Pending'}"
                            f"\n  {'─'*38}"
                        )
                else:
                    lines.append("No leave applications found.")

                # ── 2. Leave balances ─────────────────────────────
                q2 = text(f"""
                    SELECT
                        lb.emp_id,
                        e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS emp_name,
                        lt.leave_type,
                        lt.leave_type_code,
                        lb.leave_balance,
                        lb.leave_available,
                        lb.leave_pending
                    FROM   {S}.leave_balance lb
                    LEFT JOIN {S}.employee   e  ON e.emp_id         = lb.emp_id
                    LEFT JOIN {S}.leave_type lt ON lt.leave_type_id = lb.leave_type_id
                    WHERE 1=1 {emp_filter_lb}
                    ORDER BY lb.emp_id, lt.leave_type_code
                    LIMIT 30
                """)
                balances = (await session.execute(q2)).fetchall()

                tool_calls.append({
                    "tool":   "fetch_leave_balances",
                    "args":   {"filter": emp_filter_lb or "first 30"},
                    "result": f"{len(balances)} leave balance records"
                })

                if balances:
                    lines.append("\n=== LEAVE BALANCES ===")
                    cur_emp = None
                    for b in balances:
                        if b[0] != cur_emp:
                            cur_emp = b[0]
                            lines.append(f"\n  {b[1]} ({b[0]})")
                        lines.append(
                            f"    {b[3]:<6} {b[2]:<30} "
                            f"Total:{b[4]:>6.1f}  Available:{b[5]:>6.1f}  Pending:{b[6]:>5.1f}"
                        )

                # ── 3. Leave types master ─────────────────────────
                lt_rows = (await session.execute(text(f"""
                    SELECT leave_type_id, leave_type, leave_type_code, no_of_days
                    FROM {S}.leave_type ORDER BY leave_type_id
                """))).fetchall()
                lines.append("\n=== LEAVE TYPES MASTER ===")
                for t in lt_rows:
                    lines.append(f"  [{t[0]:>2}] {t[2]:<6} {t[1]}  (max {t[3]} days)")

            except Exception as e:
                logger.error(f"LeaveAgent error: {e}")
                lines.append(f"DB error: {e}")

        return "\n".join(lines), tool_calls
