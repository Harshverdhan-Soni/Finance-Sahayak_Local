# backend/agents/orchestrator.py
import logging, re
from agents.leave_agent      import LeaveAgent
from agents.employee_agent   import EmployeeAgent
from agents.salary_agent     import SalaryAgent
from agents.grievance_agent  import GrievanceAgent
from agents.letter_agent     import LetterAgent
from agents.attendance_agent import AttendanceAgent
from agents.llm              import call_ollama

logger = logging.getLogger(__name__)

def classify_intent(msg: str) -> str:
    m = msg.lower()
    # Specific employee lookup — id, nhm id, or emp_id pattern
    if re.search(r'\bid\s*[=:]?\s*\d+\b', m): return "employee"
    if re.search(r'\bnhm\d+\b', m):            return "employee"
    if re.search(r'\b[0-9]{7,}[a-z]\b', m):   return "employee"

    if any(k in m for k in ["leave","casual leave","earned leave","medical leave",
                             " cl ","cl balance","leave balance","leave application",
                             "leave status"]):
        return "leave"
    if any(k in m for k in ["salary","payroll","pay slip","net pay","gross pay",
                             "deduction","allowance","grade pay","basic pay"]):
        return "salary"
    if any(k in m for k in ["grievance","complaint","cpgrams"]):
        return "grievance"
    if any(k in m for k in ["letter","circular","dak","correspondence","order"]):
        return "letter"
    if any(k in m for k in ["attendance","present","absent","intime","outtime","biometric"]):
        return "attendance"
    if any(k in m for k in ["employee","staff","who is","details of","designation",
                             "posting","transfer","profile","name of"]):
        return "employee"
    return "general"

CHAINS = {
    "employee":   ["coordinator","hrdata"],
    "leave":      ["coordinator","leave"],
    "salary":     ["coordinator","hrdata"],
    "grievance":  ["coordinator","rti"],
    "letter":     ["coordinator","document"],
    "attendance": ["coordinator","hrdata"],
    "general":    ["coordinator"],
}

async def run_agent(message: str, history: list, officer_id: str) -> dict:
    intent = classify_intent(message)
    logger.info(f"Intent={intent} | {message[:60]}")

    db_context, tool_calls = "", []

    if   intent == "employee":   db_context, tool_calls = await EmployeeAgent.fetch(message)
    elif intent == "leave":      db_context, tool_calls = await LeaveAgent.fetch(message)
    elif intent == "salary":     db_context, tool_calls = await SalaryAgent.fetch(message)
    elif intent == "grievance":  db_context, tool_calls = await GrievanceAgent.fetch(message)
    elif intent == "letter":     db_context, tool_calls = await LetterAgent.fetch(message)
    elif intent == "attendance": db_context, tool_calls = await AttendanceAgent.fetch(message)

    prompt = f"""iHRMS LIVE DATA (NHM Meghalaya):

{db_context}

Officer query: {message}

Instructions:
- Answer using ONLY the data above — use real names, emp_ids, amounts, dates
- If data is empty, say so clearly
- Do NOT say "I don't have access to the database"
- Be specific and structured""" if db_context else message

    response = await call_ollama(prompt, history)

    return {
        "response":    response,
        "agent_chain": CHAINS.get(intent, ["coordinator"]),
        "tool_calls":  tool_calls,
        "db_context":  db_context[:500] if db_context else None,
        "needs_hitl":  any(k in response.lower() for k in
                           ["recommend","approve","draft","action required","suggest"]),
    }
