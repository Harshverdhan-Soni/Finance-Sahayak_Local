# backend/agents/letter_agent.py
from ihrms_db import AsyncSessionLocal
from sqlalchemy import text
import logging
logger = logging.getLogger(__name__)

class LetterAgent:
    @staticmethod
    async def fetch(message: str) -> tuple[str, list]:
        tool_calls = []
        lines = []
        async with AsyncSessionLocal() as session:
            try:
                sql = text("""
                    SELECT l.letter_id, l.letter_no, l.letter_date::date,
                           l.subject, l.sent_from, l.sent_to,
                           dt.document_type
                    FROM hrms.letters l
                    LEFT JOIN hrms.document_type dt ON dt.document_type_id = l.document_type_id
                    ORDER BY l.letter_date DESC
                    LIMIT 15
                """)
                result = await session.execute(sql)
                rows = result.fetchall()
                tool_calls.append({"tool": "fetch_letters", "args": {"limit": 15}, "result": f"{len(rows)} letters fetched"})
                lines.append(f"=== LETTERS / CIRCULARS ({len(rows)} recent) ===\n")
                for r in rows:
                    lines.append(
                        f"ID     : {r.letter_id}"
                        f"\nNo.    : {r.letter_no or 'N/A'}"
                        f"\nDate   : {r.letter_date or 'N/A'}"
                        f"\nType   : {r.document_type or 'N/A'}"
                        f"\nSubject: {r.subject or 'N/A'}"
                        f"\nFrom   : {r.sent_from or 'N/A'}"
                        f"\nTo     : {r.sent_to or 'N/A'}"
                        f"\n---"
                    )
            except Exception as e:
                logger.error(f"LetterAgent error: {e}")
                lines.append(f"DB error: {e}")
        return "\n".join(lines), tool_calls
