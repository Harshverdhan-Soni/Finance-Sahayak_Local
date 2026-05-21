# backend/agents/attendance_agent.py
import re, logging
from sqlalchemy import text
from ihrms_db import AsyncSessionLocal

logger = logging.getLogger(__name__)
S = "hrms"

class AttendanceAgent:
    @staticmethod
    async def fetch(message: str) -> tuple[str, list]:
        tool_calls = []
        lines = []

        emp_filter = ""
        nhm = re.search(r'\b(nhm\d+)\b', message, re.IGNORECASE)
        if nhm:
            eid = nhm.group(1).lower()
            emp_filter = f"AND LOWER(a.emp_id) = '{eid}'"

        async with AsyncSessionLocal() as session:
            try:
                q = text(f"""
                    SELECT
                        a.emp_id,
                        e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS emp_name,
                        COALESCE(d.desig_name,'N/A')              AS designation,
                        COALESCE(st.store_name,'N/A')             AS location,
                        TO_CHAR(a.day,'DD-Mon-YYYY')              AS att_date,
                        COALESCE(a.intime::text,'--')             AS intime,
                        COALESCE(a.outtime::text,'--')            AS outtime,
                        CASE a.status
                            WHEN 0 THEN 'Pending'  WHEN 1 THEN 'Present'
                            WHEN 2 THEN 'Absent'   WHEN 3 THEN 'Half Day'
                            WHEN 4 THEN 'Approved' ELSE 'Status-'||a.status::text
                        END                                       AS att_status
                    FROM   {S}.emp_attendance a
                    LEFT JOIN {S}.employee    e  ON e.emp_id   = a.emp_id
                    LEFT JOIN {S}.designation d  ON d.desig_id = e.designation
                    LEFT JOIN {S}.store       st ON st.store_id = e.store_id AND e.store_id > 0
                    WHERE 1=1 {emp_filter}
                    ORDER BY a.day DESC
                    LIMIT 20
                """)
                rows = (await session.execute(q)).fetchall()

                tool_calls.append({
                    "tool":   "fetch_attendance",
                    "args":   {"filter": emp_filter or "recent 20"},
                    "result": f"{len(rows)} attendance records"
                })

                if rows:
                    lines.append("=== ATTENDANCE RECORDS ===")
                    cur = None
                    for r in rows:
                        if r[0] != cur:
                            cur = r[0]
                            lines.append(f"\n  {r[1]} ({r[0]})  |  {r[2]}  |  {r[3]}")
                        lines.append(f"    {r[4]}  In:{r[5]}  Out:{r[6]}  [{r[7]}]")
                else:
                    lines.append("No attendance records found.")

                # ── Upcoming holidays ─────────────────────────────
                h = (await session.execute(text(f"""
                    SELECT TO_CHAR(day,'DD-Mon-YYYY'), holiday_title
                    FROM {S}.holiday
                    WHERE day >= CURRENT_DATE
                    ORDER BY day LIMIT 5
                """))).fetchall()
                tool_calls.append({"tool":"fetch_holidays","args":{},"result":f"{len(h)} upcoming holidays"})
                if h:
                    lines.append("\n=== UPCOMING HOLIDAYS ===")
                    for hd in h:
                        lines.append(f"  {hd[0]}  —  {hd[1]}")
                else:
                    lines.append("\n=== HOLIDAYS === No upcoming holidays in the database.")

            except Exception as e:
                logger.error(f"AttendanceAgent error: {e}")
                lines.append(f"DB error: {e}")

        return "\n".join(lines), tool_calls
