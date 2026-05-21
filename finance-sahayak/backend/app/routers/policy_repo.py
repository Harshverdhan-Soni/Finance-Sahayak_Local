"""
Finance-SAHAYAK · Policy Repository Router
GET  /api/policy/categories     — list all policy categories
GET  /api/policy/search         — keyword search across all policies
POST /api/policy/ask            — AI Q&A grounded in policy database
GET  /api/policy/{policy_id}    — full text of a specific policy
GET  /api/policy/rules/{cat}    — all rules in a category
"""

import logging
from fastapi import APIRouter, Query, HTTPException
from pydantic import BaseModel

from app.ollama_client import query_ollama

logger = logging.getLogger("finance.policy")
router = APIRouter(prefix="/api/policy", tags=["policy-repository"])


# ── Policy Database ───────────────────────────────────────────────
# Each policy has: id, category, act, rule_no, title, summary, full_text, tags, applicability
POLICY_DB = [
    # ── GFR 2017 ──────────────────────────────────────────────────
    {
        "id": "gfr-154", "category": "procurement", "act": "GFR 2017",
        "rule_no": "Rule 154", "title": "Procurement Thresholds & Quotation Requirements",
        "summary": "Defines quotation requirements by purchase value. Up to ₹25,000: single quotation acceptable. ₹25,001–₹2,50,000: minimum 3 competitive quotations mandatory. Above ₹2,50,000: Limited/Open Tender Enquiry required.",
        "full_text": """Rule 154 — Procurement of Goods and Services

(1) Purchases up to ₹25,000 (Rupees Twenty Five Thousand):
    A single quotation from a reliable supplier is sufficient.
    The purchase should be made at the lowest market price.

(2) Purchases from ₹25,001 to ₹2,50,000:
    Minimum THREE competitive quotations must be obtained.
    Selection shall be based on lowest rate among responsive quotations.
    Reasons for not accepting L1 must be recorded in writing.

(3) Purchases above ₹2,50,000:
    Limited Tender Enquiry (LTE) or Open Tender Enquiry (OTE) is mandatory.
    LTE: Minimum 3 registered vendors on panel must be invited.
    OTE (Open Tender): Published in at least one national newspaper or GeM.
    Emergency procurements may be exempted with competent authority approval.

GeM Preference (GFR Rule 149):
    Before initiating any procurement, availability on Government e-Marketplace (GeM)
    must be checked. GeM procurement is mandatory where goods/services are available.

Finance Concurrence:
    Above ₹1 Lakh: Accounts Officer (AO) concurrence required.
    Above ₹10 Lakh: Finance Controller (FC) concurrence required.
    Above ₹1 Crore: Financial Advisor (FA) concurrence required.

Security Deposit:
    For contracts above ₹50,000: Security Deposit (SD) @ 5–10% of contract value
    required before work order is issued.

Payment Terms:
    All payments must route through PFMS (Public Financial Management System).
    No cash payments above ₹10,000.
    """,
        "tags": ["procurement", "quotation", "tender", "gem", "purchase", "gfr"],
        "applicability": "All Central Government Ministries / Departments / PSUs",
    },
    {
        "id": "gfr-149", "category": "procurement", "act": "GFR 2017",
        "rule_no": "Rule 149", "title": "GeM (Government e-Marketplace) Procurement Preference",
        "summary": "GeM procurement is mandatory for categories available on the portal. Direct procurement bypassing GeM for available categories is a GFR violation subject to audit scrutiny.",
        "full_text": """Rule 149 — Government e-Marketplace (GeM)

(1) GeM is the National Public Procurement Portal established under GFR 2017.

(2) All Ministries/Departments are mandated to procure goods and services
    available on GeM through the GeM portal only.

(3) Prior to initiating any procurement, the procuring authority MUST check
    GeM availability and document the outcome.

(4) If goods/services are not available on GeM, direct procurement or tender
    may be initiated with a recorded GeM non-availability certificate.

(5) Minimum support price (MSP) comparison mandatory for agricultural goods.

Penalty for Non-Compliance:
    Bypassing GeM for available categories is an irregularity under GFR Rule 21.
    Internal Audit / CAG may raise a para for such procurements.
    Recovery from the responsible officer may be recommended by audit.

GeM Categories Mandated (indicative list):
    • IT Hardware (laptops, desktops, servers, peripherals)
    • Office furniture and stationery
    • Vehicles (non-specialized)
    • Air tickets (through designated portal)
    • Cleaning & housekeeping services
    • Security services
    • Manpower (contractual)
    • Printing and publication
    """,
        "tags": ["gem", "procurement", "marketplace", "gfr", "mandatory"],
        "applicability": "All Central Government procuring entities",
    },
    {
        "id": "gfr-21", "category": "audit", "act": "GFR 2017",
        "rule_no": "Rule 21", "title": "Responsibility for Audit — Finance Officer Accountability",
        "summary": "Every Finance Officer is personally responsible for proper maintenance of accounts and compliance with financial rules. All financial actions must have an auditable trail.",
        "full_text": """Rule 21 — Responsibility for Loss of Government Money

(1) Every Government servant dealing with public money or property is personally
    responsible for any loss resulting from irregularity or negligence.

(2) Finance Officers must ensure:
    (a) All expenditure has prior sanction from competent authority
    (b) All bills are supported by vouchers and acquittances
    (c) Payments are made only to entitled persons
    (d) Audit trail is maintained for all financial transactions

(3) Any overpayment or irregular expenditure must be recovered from the
    officer responsible for the irregularity.

(4) AI-generated recommendations under this system require mandatory
    Finance Officer / DDO approval before any action is taken.

Audit Implications:
    • CAG (Comptroller & Auditor General) audit: Annual
    • Internal Audit: Quarterly
    • CVC (Central Vigilance Commission) scrutiny: On complaint
    • ATR (Action Taken Report): Required within 3 months of observation
    """,
        "tags": ["audit", "accountability", "gfr", "responsibility", "loss"],
        "applicability": "All Government Servants handling public funds",
    },
    {
        "id": "gfr-163", "category": "contingency", "act": "GFR 2017",
        "rule_no": "Rule 163", "title": "Contingency Expenditure — Voucher & Record Requirements",
        "summary": "All contingency expenditure must be supported by proper vouchers, sanction orders, and GST/TDS documentation. Recurring charges may be pre-sanctioned but require monthly submission.",
        "full_text": """Rule 163 — Contingency Expenditure

(1) Every item of contingency expenditure requires a sanction order from
    the Drawing and Disbursing Officer (DDO) or competent authority.

(2) Vouchers must contain:
    (a) Date and sequential number
    (b) Name and address of payee
    (c) Nature of expenditure
    (d) Budget head and sanctioning authority
    (e) GST Invoice (if applicable)
    (f) TDS deduction details (if applicable)

(3) Petty Cash Limit: ₹10,000 per transaction via cash advance.
    Beyond this, payment must be via RTGS/NEFT through PFMS.

(4) Recurring charges (electricity, telephone, internet):
    Pre-sanction may be granted for the financial year.
    Monthly bills to be submitted within 15 days of receipt.

TDS Requirements:
    • Professional Services: 10% TDS (Section 194J)
    • Contractors: 2% TDS (Section 194C)
    • Rent above ₹2.4L/year: 10% TDS (Section 194I)
    • TDS must be deposited by 7th of following month

GST Compliance:
    • GST Invoice mandatory for all supplies above ₹200
    • Composition dealer invoices not eligible for ITC
    • GSTIN of both parties must be on invoice
    """,
        "tags": ["contingency", "voucher", "tds", "gst", "gfr", "cash"],
        "applicability": "All DDOs and Finance Officers",
    },
    # ── 7th CPC ───────────────────────────────────────────────────
    {
        "id": "7cpc-da", "category": "salary", "act": "7th CPC",
        "rule_no": "DA Order 2024", "title": "Dearness Allowance — Current Rate and Calculation",
        "summary": "DA is currently 50% of Basic Pay (revised Jan 2024). Added to basic for calculation of gratuity, HRA base, and overtime. Revised twice a year (January and July).",
        "full_text": """Dearness Allowance (DA) — 7th Central Pay Commission

Current Rate: 50% of Basic Pay (effective January 2024)
(Note: Rate changes bi-annually — verify MoF circular for latest)

Historical Progression:
    Jan 2023: 42% → Jul 2023: 46% → Jan 2024: 50%

Calculation:
    DA = 50% × Basic Pay
    Example: Basic ₹67,700 → DA = ₹33,850

DA Merger Rule:
    When DA reaches 50%, it merges with Basic Pay for purpose of:
    • Gratuity calculation
    • HRA base (if DA is merged)
    • Leave encashment
    • Overtime allowance

HRA Impact:
    HRA is calculated on Basic Pay only (not Basic + DA)
    Exception: Certain cities may have DA-linked HRA — check specific order

NPS / PF:
    NPS = 10% of (Basic Pay + DA) — both employee and employer
    PF = 12% of Basic Pay only (for pre-2004 employees on EPF)

Admissibility:
    All regular Central Government employees on pay matrix
    Not applicable to casual workers, contingency paid staff
    """,
        "tags": ["da", "dearness allowance", "salary", "7cpc", "pay"],
        "applicability": "All Central Government regular employees",
    },
    {
        "id": "7cpc-hra", "category": "salary", "act": "7th CPC",
        "rule_no": "HRA Order 2017", "title": "House Rent Allowance — City Classification & Rates",
        "summary": "HRA varies by city classification. X cities (Delhi, Mumbai, Chennai, Kolkata, Hyderabad, Bengaluru): 27% of Basic. Y cities (Pune, Ahmedabad, etc.): 18% of Basic. Z cities: 9% of Basic.",
        "full_text": """House Rent Allowance (HRA) — 7th CPC

City Classification and Rates:
    X Cities (population > 50 lakh): 27% of Basic Pay
        Delhi, Mumbai, Chennai, Kolkata, Hyderabad, Bengaluru

    Y Cities (population 5–50 lakh): 18% of Basic Pay
        Pune, Ahmedabad, Surat, Jaipur, Lucknow, Kanpur,
        Nagpur, Indore, Bhopal, Patna, Vadodara, Coimbatore,
        Agra, Nashik, Faridabad, Ghaziabad, Meerut, etc.

    Z Cities (all other places): 9% of Basic Pay

CDAC Pune Classification: Y City → HRA = 18% of Basic Pay

Revised Rates (post DA merger at 50%):
    X: 30% of Basic Pay
    Y: 20% of Basic Pay
    Z: 10% of Basic Pay
    (Effective when DA crosses 50%)

Conditions for Admissibility:
    • Employee must not be residing in Government accommodation
    • Government accommodation occupants: Not entitled to HRA
    • Transfer cases: HRA at new station from date of joining
    • Leave without pay: HRA not admissible

HRA Verification (DDO responsibility):
    • Obtain rent receipt for amounts above ₹1 lakh/year
    • PAN of landlord mandatory if rent > ₹1 lakh/year
    • Self-declaration for rent below ₹1 lakh/year sufficient
    """,
        "tags": ["hra", "house rent", "salary", "7cpc", "allowance", "city"],
        "applicability": "Central Government employees not in Government quarters",
    },
    {
        "id": "7cpc-pay-matrix", "category": "salary", "act": "7th CPC",
        "rule_no": "Pay Matrix 2016", "title": "Pay Matrix — Levels and Basic Pay Ranges",
        "summary": "7th CPC Pay Matrix has 18 levels (1–18). Each level corresponds to pre-revised Grade Pay. Basic Pay is fixed at entry and incremented annually on 1st July.",
        "full_text": """7th CPC Pay Matrix — Key Levels for CDAC

Level 6 (Grade Pay 4200): ₹35,400 – ₹1,12,400
    Technical Assistants, Lower Division Clerks, Stenographers

Level 7 (Grade Pay 4600): ₹44,900 – ₹1,42,400
    Senior Technical Assistants, Assistants

Level 8 (Grade Pay 4800): ₹47,600 – ₹1,51,100
    Admin Officers, Senior Section Officers

Level 10 (Grade Pay 5400): ₹56,100 – ₹1,77,500
    Scientist-B / Assistant Director (entry)

Level 11 (Grade Pay 6600): ₹67,700 – ₹2,08,700
    Scientist-C / Deputy Director

Level 12 (Grade Pay 7600): ₹78,800 – ₹2,09,200
    Scientist-D / Director (entry)

Level 13 (Grade Pay 8700): ₹1,23,100 – ₹2,15,900
    Scientist-E / Deputy Director General

Level 14 (Grade Pay 10000): ₹1,44,200 – ₹2,18,200
    Scientist-F / Director General (entry)

Annual Increment:
    3% of Basic Pay, rounded to next ₹100
    Date: 1st July each year (or date of joining for first increment)

MACP (Modified Assured Career Progression):
    Financial upgradation after 10, 20, 30 years of service
    Next higher level in pay matrix on each MACP

NPS Deduction:
    Employee: 10% of (Basic + DA)
    Government: 14% of (Basic + DA)
    """,
        "tags": ["pay matrix", "level", "salary", "7cpc", "basic pay", "increment"],
        "applicability": "All Central Government employees recruited after 01-01-2004",
    },
    # ── CGHS / CS(MA) ─────────────────────────────────────────────
    {
        "id": "cghs-rules", "category": "medical", "act": "CS(MA) Rules 1944 / CGHS",
        "rule_no": "CS(MA) Rule 5", "title": "Medical Reimbursement — CGHS Empanelled Hospital Rules",
        "summary": "CGHS beneficiaries can get cashless treatment at empanelled hospitals. Reimbursement at CGHS package rates. Non-CGHS employees under CS(MA) Rules — rates capped at government hospital rates. SLA: 45 days for settlement.",
        "full_text": """Medical Reimbursement — CGHS and CS(MA) Rules

CGHS Beneficiaries:
    (a) Entitled to cashless treatment at CGHS empanelled hospitals
    (b) Reimbursement limited to CGHS package rates (not actual bill)
    (c) Private ward: Additional room rent capped at CGHS rate
    (d) CGHS card mandatory; family members as per beneficiary card

CS(MA) Rules (non-CGHS stations):
    (a) Reimbursement at rates applicable to Government hospitals
    (b) Emergency treatment at private hospitals: Reimbursable
    (c) Non-emergency at non-empanelled: Requires prior sanction
    (d) Cap: Actual expenditure or Government rate, whichever is lower

SLA Requirements:
    • Bill submission: Within 6 months of discharge
    • Processing by DDO/AO: Within 45 days of submission
    • Payment via PFMS: Within 3 days of approval
    • SLA breach: Finance Controller must be informed; escalation required

Documentation Required:
    Mandatory:
        □ Original discharge summary (hospital-stamped)
        □ Original bills / receipts (itemised)
        □ CGHS card / beneficiary card copy
        □ Referral letter (for specialists)
        □ Bank account details (IFSC + account number)

    For ICU / Surgery:
        □ OT notes
        □ Surgeon's certificate
        □ Anaesthesia records

    For non-empanelled hospital (emergency):
        □ Emergency certificate from treating doctor
        □ Explanation for not going to empanelled hospital

Inadmissible Items:
    • Cosmetic procedures
    • Ayurvedic, Homeopathic (unless CGHS covered)
    • Attendant charges (except ICU)
    • Personal comfort items (TV rental, special food)
    • Ambulance beyond 30 km from residence
    """,
        "tags": ["medical", "cghs", "cs(ma)", "reimbursement", "hospital", "sla"],
        "applicability": "Central Government employees and their eligible dependents",
    },
    # ── SR Rules (TA/DA) ──────────────────────────────────────────
    {
        "id": "sr-170", "category": "tour", "act": "SR Rules",
        "rule_no": "SR Rule 170", "title": "TA/DA — Advance Settlement within 15 Days",
        "summary": "Tour advance must be adjusted (settled) within 15 days of return. After 30 days, 10% of DA is deducted as penal recovery. DDO must not draw another advance for an officer with unsettled tour advance.",
        "full_text": """SR Rule 170 — Tour Advance Adjustment

Mandatory Timelines:
    15 days: Adjustment bill must be submitted after return from tour
    30 days: If not settled, 10% of DA deducted as penal deduction

Penal Deduction Calculation:
    Penal DA deduction = 10% of Daily Allowance rate for pay level
    Applied to each day beyond 30-day limit until settlement
    
    Example: Level 11 (Basic ₹67,700), DA rate = ₹500/day
    If 45 days outstanding: 15 days × 10% × ₹500 = ₹750 recovery

Tour Advance Rules:
    (a) Advance limit: 80% of estimated TA/DA entitlement
    (b) Second advance: NOT admissible until previous advance adjusted
    (c) DDO responsibility: Check outstanding advances before draw
    (d) If advance > actual entitlement: Recovery from salary mandatory

TA Entitlement by Pay Level:
    Level 6–8: Economy class air + AC Tier-2 rail + ₹300/day DA
    Level 9–11: Economy class air + AC Tier-1 + ₹450/day DA
    Level 12–13: Business class (domestic) + First Class + ₹500/day DA
    Level 14+: Business class + ₹600/day DA

    Note: Air travel requires advance approval from competent authority

Mileage Allowance (own vehicle):
    Car: ₹24 per km (for officers entitled to car)
    Motorcycle/Scooter: ₹12 per km
    Bicycle/Mofussil: ₹6 per km

Local Travelling Allowance:
    TA for travel within the city of posting is not admissible
    Except: Duty travel between stations during posting period

Overdue Recovery Procedure:
    1. DDO issues notice to employee (15-day warning)
    2. If no response: Recovery from next salary
    3. Report to Finance Controller: Officers with >60 days outstanding
    4. AO to maintain overdue register — reviewed quarterly
    """,
        "tags": ["ta/da", "tour", "advance", "sr rule", "settlement", "recovery"],
        "applicability": "All Central Government employees on tour duty",
    },
    # ── PFMS ──────────────────────────────────────────────────────
    {
        "id": "pfms-payments", "category": "payment", "act": "PFMS Guidelines",
        "rule_no": "MoF OM 2018", "title": "PFMS — All Payments Mandatory via e-Payment",
        "summary": "All Central Government payments must be processed through PFMS. Cash payments above ₹10,000 are prohibited. Bank details must be pre-validated in PFMS before salary/medical/TA bills are processed.",
        "full_text": """PFMS (Public Financial Management System) — Payment Rules

Mandatory e-Payment:
    All Central Government payments MUST be made through PFMS.
    No cash payments for amounts above ₹10,000.
    RTGS/NEFT/IMPS through PFMS for all salary, medical, TA/DA payments.

Bank Account Validation:
    Before making any payment, beneficiary bank account must be:
    (a) Registered in PFMS with IFSC and account number
    (b) Validated by the bank (penny test or pre-validation)
    (c) Linked to Aadhaar (for direct benefit transfers)

Payroll Processing via PFMS:
    1. Salary file prepared in prescribed format
    2. Uploaded to PFMS by DDO
    3. Authorised by Drawing Officer (DO)
    4. Countersigned by Pay & Accounts Officer (PAO)
    5. Electronic payment released to bank

Reconciliation Requirements:
    Monthly: PFMS reconciliation with cashbook
    Quarterly: Submission of QPR (Quarterly Progress Report)
    Annual: Utilisation Certificates (UC) for grants

Non-PFMS Payments (exceptions):
    • Petty cash up to ₹10,000 (from imprest)
    • Emergency purchases at remote locations (with retrospective approval)
    • Foreign currency transactions (separate procedure)

Penalties for Non-Compliance:
    • All non-PFMS payments are audit irregularities
    • Personal liability of DDO / Finance Officer
    • May be reported to CVC / CAG
    """,
        "tags": ["pfms", "payment", "salary", "e-payment", "bank", "rtgs"],
        "applicability": "All Central Government DDOs and Finance Officers",
    },
    # ── CVC Guidelines ────────────────────────────────────────────
    {
        "id": "cvc-procurement", "category": "integrity", "act": "CVC Guidelines",
        "rule_no": "CVC Circular 2020", "title": "CVC — Procurement Integrity & Transparency Requirements",
        "summary": "CVC mandates transparency in all procurement above ₹10,000. Split procurements to avoid threshold limits are prohibited. Tender committees mandatory for procurement above ₹2.5 lakh.",
        "full_text": """CVC (Central Vigilance Commission) — Procurement Integrity

Anti-Split Procurement Rule:
    Splitting procurement orders to avoid competitive bidding thresholds
    is a serious CVC violation. Example: Placing 5 orders of ₹24,000 each
    instead of one order of ₹1,20,000 to avoid 3-quotation requirement
    is prohibited and punishable.

Tender Committee Composition:
    Above ₹2.5 Lakh: Minimum 3-member tender committee
    Above ₹10 Lakh: Senior officer as committee chair
    Above ₹1 Crore: Finance Controller as committee member mandatory

Transparency Requirements:
    • All tenders above ₹10 lakh: Published on Central Public Procurement Portal (CPPP)
    • All GeM bids above ₹25,000: Published on GeM portal
    • Award decisions: Communicated to all bidders
    • Rejection reasons: Must be recorded and communicated

Conflict of Interest:
    Officer who prepares specification cannot be on evaluation committee
    Vendors with family connections to officers must declare conflict
    Any officer with interest in a bid must recuse from decision

Black-listing / Debarment:
    Vendors found guilty of misconduct may be blacklisted
    Blacklisting requires approval from competent authority
    Blacklisted vendors must be checked before award

Whistleblower Protection:
    Complaints to CVC are confidential
    No retaliation against complainants
    CVC Helpline: 1800-11-0180
    """,
        "tags": ["cvc", "procurement", "integrity", "transparency", "tender", "split"],
        "applicability": "All Central Government procuring entities",
    },
    # ── GeM ───────────────────────────────────────────────────────
    {
        "id": "gem-procurement", "category": "procurement", "act": "GeM Guidelines",
        "rule_no": "GeM OM 2023", "title": "GeM — Procurement Process, Bidding & Direct Purchase",
        "summary": "GeM procurement modes: Direct Purchase (up to ₹25,000), L1 purchase (₹25,001–₹5 lakh), bidding (above ₹5 lakh). All bids above ₹10 lakh must have reverse auction.",
        "full_text": """GeM (Government e-Marketplace) — Procurement Process

Procurement Modes on GeM:

1. Direct Purchase (DP):
    Value: Up to ₹25,000
    Procedure: Select from available sellers, choose lowest price
    No bidding required; one-click purchase

2. L1 Purchase:
    Value: ₹25,001 to ₹5,00,000
    Procedure: Compare all listed sellers; order from L1 (lowest price)
    No negotiation; must choose L1 mandatorily

3. Bidding (Request for Quotation / Bid):
    Value: Above ₹5,00,000
    Procedure: Create bid, invite registered sellers, evaluate
    Financial bid opening → reverse auction (if enabled)
    Award to technically compliant L1 bidder

Reverse Auction:
    Mandatory for bids above ₹10,00,000
    Duration: Minimum 1 hour
    Price revelation after reverse auction closes

Service Procurement on GeM:
    Manpower, IT services, facility management available on GeM
    Service Level Agreement (SLA) must be attached to order
    Performance security @ 5% for services above ₹10 lakh

Vendor Registration:
    Sellers must be MSME / Startup / manufacturer or authorised dealer
    MSME vendors: Price preference up to 15%
    Startup vendors: Exemption from turnover/experience criteria

Delivery & Payment:
    Delivery: As per order terms (default 30 days)
    Payment: Within 10 days of delivery confirmation on GeM portal
    Late payment: 1.5% interest per month (mandatory)

Rejection & Cancellation:
    Quality rejection: Seller must replace at no extra cost
    Order cancellation: Allowed before dispatch (penalty-free)
    After dispatch: Cancellation requires Force Majeure or defect proof
    """,
        "tags": ["gem", "procurement", "bidding", "marketplace", "msme", "l1"],
        "applicability": "All Government entities procuring through GeM",
    },
]


# ── Helper: build searchable index ───────────────────────────────
def _search_policies(query: str, category: str = "") -> list:
    q = query.lower().strip()
    results = []
    for p in POLICY_DB:
        if category and p["category"] != category:
            continue
        score = 0
        # Title match (high weight)
        if q in p["title"].lower():
            score += 10
        # Rule number match
        if q in p["rule_no"].lower():
            score += 8
        # Act match
        if q in p["act"].lower():
            score += 6
        # Summary match
        if q in p["summary"].lower():
            score += 4
        # Tag match
        for tag in p["tags"]:
            if q in tag:
                score += 3
        # Full text match
        if q in p["full_text"].lower():
            score += 2
        if score > 0:
            results.append({**p, "_score": score})
    results.sort(key=lambda x: x["_score"], reverse=True)
    return results


def _build_policy_context(policies: list) -> str:
    """Build context string from matched policies for LLM."""
    parts = []
    for p in policies[:3]:  # max 3 policies as context
        parts.append(
            f"=== {p['act']} {p['rule_no']}: {p['title']} ===\n"
            f"{p['full_text']}\n"
        )
    return "\n".join(parts)


# ── Routes ────────────────────────────────────────────────────────

CATEGORIES = {
    "procurement": {"label": "Procurement & GeM", "icon": "🛒", "color": "#3B82F6"},
    "salary":      {"label": "Salary & Pay (7th CPC)", "icon": "💰", "color": "#10B981"},
    "medical":     {"label": "Medical (CGHS / CS(MA))", "icon": "🏥", "color": "#EF4444"},
    "tour":        {"label": "Tour & TA/DA (SR Rules)", "icon": "✈️", "color": "#D97706"},
    "contingency": {"label": "Contingency Bills (GFR)", "icon": "🗂", "color": "#A78BFA"},
    "audit":       {"label": "Audit (GFR / CAG)", "icon": "🔍", "color": "#F59E0B"},
    "payment":     {"label": "PFMS & Payments", "icon": "🏦", "color": "#14B8A6"},
    "integrity":   {"label": "CVC Integrity", "icon": "⚖️", "color": "#64748B"},
}


@router.get("/categories")
async def list_categories():
    counts = {}
    for p in POLICY_DB:
        counts[p["category"]] = counts.get(p["category"], 0) + 1
    return {
        "categories": [
            {**v, "key": k, "count": counts.get(k, 0)}
            for k, v in CATEGORIES.items()
        ],
        "total_policies": len(POLICY_DB),
    }


@router.get("/search")
async def search_policies(
    q: str = Query(..., min_length=2, description="Search query"),
    category: str = Query(default="", description="Filter by category"),
):
    results = _search_policies(q, category)
    return {
        "query": q,
        "results": [
            {
                "id": r["id"], "act": r["act"], "rule_no": r["rule_no"],
                "title": r["title"], "summary": r["summary"],
                "category": r["category"], "tags": r["tags"],
                "applicability": r["applicability"], "score": r["_score"],
            }
            for r in results
        ],
        "count": len(results),
    }


@router.get("/rules/{category}")
async def rules_by_category(category: str):
    policies = [p for p in POLICY_DB if p["category"] == category]
    if not policies and category not in CATEGORIES:
        raise HTTPException(404, f"Category '{category}' not found")
    return {
        "category": category,
        "meta": CATEGORIES.get(category, {}),
        "policies": [
            {
                "id": p["id"], "act": p["act"], "rule_no": p["rule_no"],
                "title": p["title"], "summary": p["summary"],
                "tags": p["tags"], "applicability": p["applicability"],
            }
            for p in policies
        ],
        "count": len(policies),
    }


@router.get("/{policy_id}")
async def get_policy(policy_id: str):
    policy = next((p for p in POLICY_DB if p["id"] == policy_id), None)
    if not policy:
        raise HTTPException(404, f"Policy '{policy_id}' not found")
    return policy


class PolicyAskRequest(BaseModel):
    question: str
    category: str = ""
    policy_ids: list[str] = []


@router.post("/ask")
async def ask_policy(req: PolicyAskRequest):
    """
    AI Q&A grounded in the policy database.
    Finds relevant policies, builds context, queries Ollama.
    """
    if not req.question.strip():
        raise HTTPException(400, "Question cannot be empty")

    # Find relevant policies
    if req.policy_ids:
        matched = [p for p in POLICY_DB if p["id"] in req.policy_ids]
    else:
        matched = _search_policies(req.question, req.category)

    policy_context = _build_policy_context(matched) if matched else ""

    prompt = (
        "You are Finance-SAHAYAK's Policy Expert — a specialist in Indian Central Government finance rules.\n\n"
        + (f"POLICY REFERENCE TEXTS:\n{policy_context}\n\n" if policy_context else "")
        + f"Finance Officer Question: {req.question}\n\n"
        "Provide a precise, actionable answer:\n"
        "1. Direct answer to the question\n"
        "2. Relevant rule/act citation\n"
        "3. Specific monetary limits or timelines if applicable\n"
        "4. Compliance action steps\n"
        "5. Any audit risk warnings\n\n"
        "Use markdown. Cite rule numbers explicitly (e.g., GFR Rule 154).\n"
        "End with: *[Policy Advisory — Finance Officer verification of current circulars mandatory]*"
    )

    try:
        answer = await query_ollama(message=prompt, history=[])
    except Exception as e:
        logger.warning(f"Ollama unavailable for policy Q&A: {e}")
        if matched:
            p = matched[0]
            answer = (
                f"## Policy Reference: {p['act']} — {p['rule_no']}\n\n"
                f"**{p['title']}**\n\n"
                f"{p['summary']}\n\n"
                f"---\n\n{p['full_text'][:1000]}...\n\n"
                f"*(Ollama offline — showing raw policy text. Start `ollama serve` for AI analysis.)*\n\n"
                f"*[Policy Advisory — Finance Officer verification of current circulars mandatory]*"
            )
        else:
            answer = (
                f"⚠️ **Ollama offline** — cannot generate AI response.\n\n"
                f"No matching policy found for: *{req.question}*\n\n"
                f"Start Ollama (`ollama serve`) and retry for full policy Q&A."
            )

    sources = [
        {"id": p["id"], "act": p["act"], "rule_no": p["rule_no"], "title": p["title"]}
        for p in matched[:3]
    ]

    return {
        "question": req.question,
        "answer": answer,
        "sources": sources,
        "policy_count": len(matched),
    }
