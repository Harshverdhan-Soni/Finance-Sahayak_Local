# backend/agents/grievance_agent.py
from ihrms_db import AsyncSessionLocal
from sqlalchemy import text
import logging
logger = logging.getLogger(__name__)

class GrievanceAgent:
    @staticmethod
    async def fetch(message: str) -> tuple[str, list]:
        tool_calls = []
        lines = []
        async with AsyncSessionLocal() as session:
            try:
                sql = text("""
                    SELECT complaint_id, full_name, email, phone,
                           complaint_summary, status, complaint_solution
                    FROM hrms.grievance
                    ORDER BY complaint_id DESC
                    LIMIT 20
                """)
                result = await session.execute(sql)
                rows = result.fetchall()
                tool_calls.append({"tool": "fetch_grievances", "args": {"limit": 20}, "result": f"{len(rows)} grievances"})
                status_map = {1: "🔴 Open", 2: "🟡 In Progress", 3: "🟢 Resolved"}
                open_c = sum(1 for r in rows if r.status == 1)
                prog_c = sum(1 for r in rows if r.status == 2)
                res_c  = sum(1 for r in rows if r.status == 3)
                lines.append(f"=== GRIEVANCE REGISTER ===")
                lines.append(f"Total: {len(rows)} | Open: {open_c} | In Progress: {prog_c} | Resolved: {res_c}\n")
                for r in rows:
                    lines.append(
                        f"ID: {r.complaint_id} | {r.full_name} | {status_map.get(r.status,'Unknown')}"
                        f"\nSummary : {r.complaint_summary or 'N/A'}"
                        f"\nSolution: {r.complaint_solution or 'Pending'}"
                        f"\n---"
                    )
            except Exception as e:
                logger.error(f"GrievanceAgent error: {e}")
                lines.append(f"DB error: {e}")
        return "\n".join(lines), tool_calls
