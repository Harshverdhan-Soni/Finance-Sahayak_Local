# backend/api_routes.py
# Add these routes to main.py — live data endpoints for all UI modules
from fastapi import APIRouter
from sqlalchemy import text
from ihrms_db import AsyncSessionLocal
import logging

router = APIRouter(prefix="/api")
logger = logging.getLogger(__name__)
S = "hrms"

# ── helpers ───────────────────────────────────────────────────────
async def db_fetch(sql: str, params: dict = {}):
    async with AsyncSessionLocal() as s:
        r = await s.execute(text(sql), params)
        cols = list(r.keys())
        return [dict(zip(cols, row)) for row in r.fetchall()]

# ══════════════════════════════════════════════════════════════════
#  DASHBOARD
# ══════════════════════════════════════════════════════════════════
@router.get("/dashboard/stats")
async def dashboard_stats():
    async with AsyncSessionLocal() as s:
        emp_count    = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.employee WHERE status=1"))).scalar()
        leave_count  = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry"))).scalar()
        grievance_open = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.grievance WHERE status IN (1,2)"))).scalar()
        salary_count = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.emp_salary"))).scalar()
        submitted_leave = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry WHERE status=1"))).scalar()
        approved_leave  = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry WHERE status IN (2,4)"))).scalar()
        attendance_today = (await s.execute(text(
            f"SELECT COUNT(*) FROM {S}.emp_attendance WHERE status=1 AND day=(SELECT MAX(day) FROM {S}.emp_attendance)"))).scalar()
    return {
        "metrics": [
            {"label":"Active Employees",       "value": f"{emp_count:,}", "trend":"+Active", "color":"#2196F3"},
            {"label":"Pending Leave Requests", "value": str(submitted_leave), "trend":"Awaiting Approval","color":"#F7941D"},
            {"label":"Open Grievances",        "value": str(grievance_open),  "trend":"Needs Action",   "color":"#E53935"},
            {"label":"Salary Records (iHRMS)", "value": str(salary_count),    "trend":"Records in DB",  "color":"#22C55E"},
        ]
    }

@router.get("/dashboard/alerts")
async def dashboard_alerts():
    async with AsyncSessionLocal() as s:
        # Submitted leaves pending approval
        pending_leaves = (await s.execute(text(f"""
            SELECT le.leave_id, e.first_name||' '||COALESCE(e.last_name,'') AS name,
                   lt.leave_type_code, le.no_of_days,
                   TO_CHAR(le.leave_from_date,'DD-Mon-YYYY') AS from_date
            FROM {S}.leave_entry le
            JOIN {S}.employee e ON e.emp_id = le.emp_id
            JOIN {S}.leave_type lt ON lt.leave_type_id = le.leave_type_id
            WHERE le.status = 1 ORDER BY le.leave_id DESC LIMIT 5
        """))).fetchall()

        # Open grievances
        grievances = (await s.execute(text(f"""
            SELECT complaint_id, full_name, complaint_summary, status
            FROM {S}.grievance WHERE status IN (1,2) ORDER BY complaint_id LIMIT 5
        """))).fetchall()

        # Low leave balance warnings
        low_balance = (await s.execute(text(f"""
            SELECT lb.emp_id, e.first_name||' '||COALESCE(e.last_name,'') AS name,
                   lt.leave_type_code, lb.leave_available
            FROM {S}.leave_balance lb
            JOIN {S}.employee e ON e.emp_id = lb.emp_id
            JOIN {S}.leave_type lt ON lt.leave_type_id = lb.leave_type_id
            WHERE lb.leave_available <= 2 AND lb.leave_available >= 0
            AND lt.leave_type_code IN ('CL','EL','PRL')
            LIMIT 5
        """))).fetchall()

    alerts = []
    st_map = {1:"Submitted",2:"Approved by RA",3:"Rejected",4:"Approved by HR",5:"Rejected by HR",6:"Cancelled"}
    for r in pending_leaves:
        alerts.append({
            "type":"warning","icon":"🗓","color":"#F7941D",
            "title":f"Leave Pending — {dict(zip(r.keys(),r))['name']}",
            "body":f"{dict(zip(r.keys(),r))['leave_type_code']} leave for {dict(zip(r.keys(),r))['no_of_days']} day(s) from {dict(zip(r.keys(),r))['from_date']} awaiting approval",
            "ref":f"Leave #{dict(zip(r.keys(),r))['leave_id']}","agent":"Leave Agent",
            "cta":"Review & Approve","ctaPrompt":f"Show me leave application #{dict(zip(r.keys(),r))['leave_id']} details and policy check"
        })
    grv_status = {1:"Open",2:"In Progress",3:"Resolved"}
    for g in grievances:
        d = dict(zip(g.keys(),g))
        alerts.append({
            "type":"urgent","icon":"⚠️","color":"#E53935",
            "title":f"Open Grievance — {d['full_name']}",
            "body":f"{d['complaint_summary']} — Status: {grv_status.get(d['status'],'Unknown')}",
            "ref":f"GRV #{d['complaint_id']}","agent":"Grievance Agent",
            "cta":"View & Respond","ctaPrompt":f"Show details of grievance #{d['complaint_id']} and suggest response"
        })
    for lb in low_balance:
        d = dict(zip(lb.keys(),lb))
        alerts.append({
            "type":"info","icon":"👤","color":"#00BCD4",
            "title":f"Low Leave Balance — {d['name']}",
            "body":f"{d['leave_type_code']} balance critically low: only {d['leave_available']} day(s) remaining",
            "ref":f"EMP {d['emp_id']}","agent":"iHRMS Data Validator",
            "cta":"View Leave Summary","ctaPrompt":f"Show full leave balance for employee {d['emp_id']}"
        })
    return {"alerts": alerts[:8]}

# ══════════════════════════════════════════════════════════════════
#  LEAVE MODULE
# ══════════════════════════════════════════════════════════════════
@router.get("/leave/applications")
async def leave_applications(status: int = None, limit: int = 20):
    where = f"AND le.status = {status}" if status else ""
    rows = await db_fetch(f"""
        SELECT le.leave_id, le.emp_id,
               e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS emp_name,
               COALESCE(d.desig_name,'N/A') AS designation,
               lt.leave_type, lt.leave_type_code,
               TO_CHAR(le.leave_from_date,'DD-Mon-YYYY') AS from_date,
               TO_CHAR(le.leave_to_date,'DD-Mon-YYYY')   AS to_date,
               le.no_of_days,
               COALESCE(ls.leave_status,
                   CASE le.status WHEN 0 THEN 'Draft' WHEN 1 THEN 'Submitted'
                   WHEN 2 THEN 'Approved by RA' WHEN 3 THEN 'Rejected by RA'
                   WHEN 4 THEN 'Approved by HR' WHEN 5 THEN 'Rejected by HR'
                   WHEN 6 THEN 'Cancelled' ELSE 'Status-'||le.status::text END
               ) AS status_label,
               le.status AS status_id,
               le.leave_reason
        FROM {S}.leave_entry le
        LEFT JOIN {S}.employee e ON e.emp_id = le.emp_id
        LEFT JOIN {S}.designation d ON d.desig_id = e.designation
        LEFT JOIN {S}.leave_type lt ON lt.leave_type_id = le.leave_type_id
        LEFT JOIN {S}.leave_status ls ON ls.leave_status_id = le.status
        WHERE 1=1 {where}
        ORDER BY le.leave_id DESC LIMIT {limit}
    """)
    return {"applications": rows, "count": len(rows)}

@router.get("/leave/balances")
async def leave_balances(limit: int = 30):
    rows = await db_fetch(f"""
        SELECT lb.emp_id,
               e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS emp_name,
               lt.leave_type_code, lt.leave_type,
               lb.leave_balance, lb.leave_available, lb.leave_pending
        FROM {S}.leave_balance lb
        JOIN {S}.employee e ON e.emp_id = lb.emp_id
        JOIN {S}.leave_type lt ON lt.leave_type_id = lb.leave_type_id
        ORDER BY lb.emp_id, lt.leave_type_code LIMIT {limit}
    """)
    return {"balances": rows}

@router.get("/leave/types")
async def leave_types():
    rows = await db_fetch(f"SELECT leave_type_id,leave_type,leave_type_code,no_of_days FROM {S}.leave_type ORDER BY leave_type_id")
    return {"types": rows}

@router.get("/leave/stats")
async def leave_stats():
    async with AsyncSessionLocal() as s:
        total   = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry"))).scalar()
        pending = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry WHERE status=1"))).scalar()
        approved= (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry WHERE status IN (2,4)"))).scalar()
        rejected= (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry WHERE status IN (3,5)"))).scalar()
        by_type = (await s.execute(text(f"""
            SELECT lt.leave_type_code, COUNT(*) as cnt
            FROM {S}.leave_entry le JOIN {S}.leave_type lt ON lt.leave_type_id=le.leave_type_id
            GROUP BY lt.leave_type_code ORDER BY cnt DESC LIMIT 5
        """))).fetchall()
    return {"total":total,"pending":pending,"approved":approved,"rejected":rejected,
            "by_type":[{"code":r[0],"count":r[1]} for r in by_type]}

# ══════════════════════════════════════════════════════════════════
#  EMPLOYEE / HR MODULE
# ══════════════════════════════════════════════════════════════════
@router.get("/employees")
async def get_employees(search: str = "", limit: int = 20):
    where = ""
    if search:
        where = f"""AND (LOWER(e.first_name||' '||COALESCE(e.last_name,'')) LIKE LOWER('%{search}%')
                    OR LOWER(e.emp_id) LIKE LOWER('%{search}%'))"""
    rows = await db_fetch(f"""
        SELECT e.id, e.emp_id,
               e.first_name||' '||COALESCE(NULLIF(e.last_name,''),'') AS full_name,
               COALESCE(d.desig_name,'N/A') AS designation,
               CASE WHEN e.store_id>0 THEN COALESCE(st.store_name,'N/A') ELSE 'Not Assigned' END AS location,
               COALESCE(gp.grade_name,'N/A') AS grade,
               COALESCE(e.bacic_pay::text,'N/A') AS basic_pay,
               CASE e.status WHEN 1 THEN 'Active' ELSE 'Inactive' END AS status,
               COALESCE(TO_CHAR(e.joining_date,'DD-Mon-YYYY'),'N/A') AS joining_date,
               COALESCE(e.email_id,'N/A') AS email
        FROM {S}.employee e
        LEFT JOIN {S}.designation d ON d.desig_id=e.designation
        LEFT JOIN {S}.store st ON st.store_id=e.store_id AND e.store_id>0
        LEFT JOIN {S}.grade_pay gp ON gp.grade_pay_id=e.grade_pay_id
        WHERE e.status=1 {where}
        ORDER BY e.id LIMIT {limit}
    """)
    return {"employees": rows, "count": len(rows)}

@router.get("/employees/{emp_id}/leave-balance")
async def emp_leave_balance(emp_id: str):
    rows = await db_fetch(f"""
        SELECT lt.leave_type_code, lt.leave_type,
               lb.leave_balance, lb.leave_available, lb.leave_pending
        FROM {S}.leave_balance lb
        JOIN {S}.leave_type lt ON lt.leave_type_id=lb.leave_type_id
        WHERE lb.emp_id=:eid ORDER BY lt.leave_type_code
    """, {"eid": emp_id})
    return {"emp_id": emp_id, "balances": rows}

@router.get("/employees/{emp_id}/salary")
async def emp_salary(emp_id: str):
    rows = await db_fetch(f"""
        SELECT TO_CHAR(for_month,'Mon-YYYY') AS month,
               basic, grade_pay, COALESCE(hra,0) AS hra,
               COALESCE(ta,0) AS ta, COALESCE(dra,0) AS da,
               gross_salary, COALESCE(total_deduction,0) AS deductions, net_pay
        FROM {S}.emp_salary WHERE emp_id=:eid
        ORDER BY for_month DESC LIMIT 6
    """, {"eid": emp_id})
    return {"emp_id": emp_id, "salary": rows}

# ══════════════════════════════════════════════════════════════════
#  GRIEVANCES
# ══════════════════════════════════════════════════════════════════
@router.get("/grievances")
async def get_grievances():
    rows = await db_fetch(f"""
        SELECT complaint_id, full_name, email, phone,
               complaint_summary, complaint_details,
               CASE status WHEN 1 THEN 'Open' WHEN 2 THEN 'In Progress'
               WHEN 3 THEN 'Resolved' ELSE 'Unknown' END AS status_label,
               status, complaint_solution
        FROM {S}.grievance ORDER BY complaint_id DESC
    """)
    return {"grievances": rows, "count": len(rows)}

# ══════════════════════════════════════════════════════════════════
#  LETTERS
# ══════════════════════════════════════════════════════════════════
@router.get("/letters")
async def get_letters():
    rows = await db_fetch(f"""
        SELECT letter_id, letter_no,
               TO_CHAR(letter_date,'DD-Mon-YYYY') AS date,
               subject, sent_from, sent_to
        FROM {S}.letters ORDER BY letter_date DESC NULLS LAST LIMIT 20
    """)
    return {"letters": rows}

# ══════════════════════════════════════════════════════════════════
#  ATTENDANCE
# ══════════════════════════════════════════════════════════════════
@router.get("/attendance/recent")
async def recent_attendance(limit: int = 30):
    rows = await db_fetch(f"""
        SELECT a.emp_id,
               e.first_name||' '||COALESCE(e.last_name,'') AS emp_name,
               COALESCE(d.desig_name,'N/A') AS designation,
               TO_CHAR(a.day,'DD-Mon-YYYY') AS att_date,
               CASE a.status WHEN 0 THEN 'Pending' WHEN 1 THEN 'Present'
               WHEN 2 THEN 'Absent' WHEN 3 THEN 'Half Day'
               WHEN 4 THEN 'Approved' ELSE 'Unknown' END AS att_status,
               a.status AS status_id
        FROM {S}.emp_attendance a
        JOIN {S}.employee e ON e.emp_id=a.emp_id
        LEFT JOIN {S}.designation d ON d.desig_id=e.designation
        ORDER BY a.day DESC, a.emp_id LIMIT {limit}
    """)
    return {"records": rows}

@router.get("/attendance/holidays")
async def get_holidays():
    rows = await db_fetch(f"""
        SELECT TO_CHAR(day,'DD-Mon-YYYY') AS date, holiday_title
        FROM {S}.holiday ORDER BY day
    """)
    return {"holidays": rows}

# ══════════════════════════════════════════════════════════════════
#  MIS SUMMARY
# ══════════════════════════════════════════════════════════════════
@router.get("/mis/summary")
async def mis_summary():
    async with AsyncSessionLocal() as s:
        emp_total   = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.employee WHERE status=1"))).scalar()
        leave_total = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry"))).scalar()
        leave_pend  = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.leave_entry WHERE status=1"))).scalar()
        grv_open    = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.grievance WHERE status=1"))).scalar()
        grv_prog    = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.grievance WHERE status=2"))).scalar()
        grv_res     = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.grievance WHERE status=3"))).scalar()
        sal_total   = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.emp_salary"))).scalar()
        att_present = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.emp_attendance WHERE status=1"))).scalar()
        att_absent  = (await s.execute(text(f"SELECT COUNT(*) FROM {S}.emp_attendance WHERE status=2"))).scalar()
        desig_count = (await s.execute(text(f"SELECT COUNT(DISTINCT designation) FROM {S}.employee WHERE designation IS NOT NULL"))).scalar()
        store_count = (await s.execute(text(f"SELECT COUNT(DISTINCT store_id) FROM {S}.employee WHERE store_id>0"))).scalar()
        # Top 5 designations
        top_desig   = (await s.execute(text(f"""
            SELECT d.desig_name, COUNT(*) cnt
            FROM {S}.employee e JOIN {S}.designation d ON d.desig_id=e.designation
            WHERE e.status=1 GROUP BY d.desig_name ORDER BY cnt DESC LIMIT 5
        """))).fetchall()
    return {
        "employees": emp_total, "locations": store_count, "designations": desig_count,
        "leave":     {"total":leave_total,"pending":leave_pend},
        "grievance": {"open":grv_open,"in_progress":grv_prog,"resolved":grv_res},
        "salary":    {"total":sal_total},
        "attendance":{"present":att_present,"absent":att_absent},
        "top_designations": [{"name":r[0],"count":r[1]} for r in top_desig]
    }
