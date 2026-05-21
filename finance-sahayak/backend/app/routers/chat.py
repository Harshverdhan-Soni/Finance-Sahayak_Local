"""
Finance-SAHAYAK · Chat Router
POST /api/chat  — main AI endpoint called by the React frontend.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from typing import Optional
import logging

from app.database import get_db, check_db_connection
from app.agents.finance_agent import run_finance_agent

logger = logging.getLogger("finance.chat")
router = APIRouter(prefix="/api", tags=["chat"])


# ── Request / Response schemas ────────────────────────────────
class HistoryItem(BaseModel):
    role: str
    text: str

class ChatRequest(BaseModel):
    message: str
    history: list[HistoryItem] = []
    officer_id: str = "FIN-CDAC"

class ToolCall(BaseModel):
    tool: str
    args: dict
    result: str

class ChatResponse(BaseModel):
    response: str
    agent_chain: list[str]
    tool_calls: list[ToolCall]
    db_context: bool
    model: str = "llama3.2"


# ── Main chat endpoint ────────────────────────────────────────
@router.post("/chat", response_model=ChatResponse)
async def chat(
    req: ChatRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Main Finance-SAHAYAK AI endpoint.
    Accepts a user message, queries finance DB if available,
    then calls Ollama for an AI response.
    Works gracefully even if DB or Ollama is offline.
    """
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    history = [{"role": h.role, "text": h.text} for h in req.history]

    result = await run_finance_agent(
        message=req.message,
        history=history,
        officer_id=req.officer_id,
        db=db,
    )

    return ChatResponse(
        response=result["response"],
        agent_chain=result["agent_chain"],
        tool_calls=[ToolCall(**tc) for tc in result["tool_calls"]],
        db_context=result["db_context"],
    )
