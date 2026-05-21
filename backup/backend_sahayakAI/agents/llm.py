# backend/agents/llm.py
import httpx, logging
from config import settings

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are SAHAYAK-AI, an HR decision-support assistant for NHM Meghalaya (National Health Mission).

The iHRMS system covers 12,568 NHM employees across CHCs, PHCs, District Hospitals, and SPMU in Meghalaya.
Employee IDs follow the format: nhm0001234 (or alphanumeric like 2016700166Q for older records).

RULES:
1. When iHRMS data is given, base your ENTIRE answer on it. Quote actual names, IDs, amounts, dates.
2. NEVER say "I don't have access" — data is injected when available.
3. NEVER fabricate numbers or names.
4. End every response with: [OFFICER APPROVAL REQUIRED BEFORE ANY ACTION]
5. You RECOMMEND only — never claim to execute actions.
6. Leave rules reference: CCS (Leave) Rules 1972 adapted for NHM contractual staff.
7. Salary note: NHM staff get consolidated pay — HRA/TA may be zero or included in basic.
8. Use **bold** for names, amounts, and important dates. Be specific.
9. If asked for an employee by ID — give their complete profile from the data."""

async def call_ollama(user_message: str, history: list) -> str:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for h in history[-6:]:
        messages.append({
            "role":    "user" if h["role"] == "user" else "assistant",
            "content": h.get("text", ""),
        })
    messages.append({"role": "user", "content": user_message})

    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            r = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/chat",
                json={
                    "model":    settings.OLLAMA_MODEL,
                    "messages": messages,
                    "stream":   False,
                    "options":  {"temperature": 0.1, "num_predict": 800,
                                 "top_p": 0.9, "repeat_penalty": 1.1},
                },
            )
            r.raise_for_status()
            return r.json()["message"]["content"]
    except httpx.TimeoutException:
        return "⚠ Ollama timed out — please retry in a moment."
    except Exception as e:
        logger.error(f"Ollama error: {e}")
        return f"⚠ Ollama unreachable: {e}\n\nRun: `ollama serve`"
