from typing import Any, List, Dict
import uuid
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from sqlmodel import select, desc
from pydantic import BaseModel

from app.api.deps import SessionDep, CurrentUser
from app.models import ChatSession, ChatSessionCreate, ChatSessionPublic, ChatSessionsPublic
from app.models import ChatMessage, ChatMessageCreate, ChatMessagePublic, ChatMessagesPublic
from app.services.chat_service import get_chat_service

router = APIRouter()

@router.get("/test-models")
def test_models():
    import google.generativeai as genai
    from app.core.config import settings
    genai.configure(api_key=settings.GEMINI_API_KEY)
    models = []
    for m in genai.list_models():
        if 'generateContent' in m.supported_generation_methods:
            models.append(m.name)
    return {"models": models}

# ---- SESSIONS ----

@router.post("/sessions", response_model=ChatSessionPublic)
def create_chat_session(
    *, session: SessionDep, current_user: CurrentUser, session_in: ChatSessionCreate
) -> Any:
    """Tạo một phiên chat mới."""
    db_session = ChatSession.model_validate(session_in, update={"user_id": current_user.id})
    session.add(db_session)
    session.commit()
    session.refresh(db_session)
    return db_session

@router.get("/sessions", response_model=ChatSessionsPublic)
def read_chat_sessions(session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100) -> Any:
    """Lấy danh sách các phiên chat của user hiện tại."""
    statement = select(ChatSession).where(ChatSession.user_id == current_user.id).order_by(desc(ChatSession.created_at)).offset(skip).limit(limit)
    sessions = session.exec(statement).all()
    
    count_statement = select(ChatSession).where(ChatSession.user_id == current_user.id)
    count = len(session.exec(count_statement).all())
    return ChatSessionsPublic(data=sessions, count=count)

@router.delete("/sessions/{session_id}")
def delete_chat_session(session_id: uuid.UUID, session: SessionDep, current_user: CurrentUser) -> Any:
    """Xóa một phiên chat."""
    db_session = session.get(ChatSession, session_id)
    if not db_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if db_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    session.delete(db_session)
    session.commit()
    return {"message": "Session deleted successfully"}

# ---- MESSAGES ----

@router.get("/sessions/{session_id}/messages", response_model=ChatMessagesPublic)
def read_chat_messages(session_id: uuid.UUID, session: SessionDep, current_user: CurrentUser) -> Any:
    """Lấy danh sách tin nhắn của một phiên chat."""
    db_session = session.get(ChatSession, session_id)
    if not db_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if db_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    statement = select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at)
    messages = session.exec(statement).all()
    return ChatMessagesPublic(data=messages, count=len(messages))

class StreamChatRequest(BaseModel):
    message: str

@router.post("/sessions/{session_id}/stream")
async def stream_chat_message(
    session_id: uuid.UUID, 
    request: StreamChatRequest, 
    session: SessionDep, 
    current_user: CurrentUser
) -> Any:
    """Gửi tin nhắn và nhận phản hồi Streaming (Server-Sent Events)."""
    db_session = session.get(ChatSession, session_id)
    if not db_session:
        raise HTTPException(status_code=404, detail="Session not found")
    if db_session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    # 1. Lưu tin nhắn của user vào DB
    user_msg = ChatMessage(session_id=session_id, role="user", content=request.message)
    session.add(user_msg)
    
    # Automatically rename session if it's the default "New Chat"
    if db_session.title == "New Chat":
        db_session.title = request.message[:30]
        session.add(db_session)
        
    session.commit()
    
    # 2. Lấy history từ DB để đưa cho AI
    statement = select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at)
    db_messages = session.exec(statement).all()
    history_dict = [{"role": msg.role, "content": msg.content} for msg in db_messages[:-1]] # Bỏ qua câu cuối (vừa lưu)
    
    # 3. Stream phản hồi
    chat_service = get_chat_service()
    
    async def event_generator():
        full_response = ""
        try:
            # stream_response là một async generator từ chat_service
            async for chunk in chat_service.stream_message(request.message, history_dict):
                full_response += str(chunk)
                yield str(chunk)
        except Exception as e:
            error_msg = f"\n[Lỗi hệ thống trong quá trình stream: {str(e)}]"
            full_response += error_msg
            yield error_msg
            
        # Khi stream kết thúc, lưu câu trả lời của AI vào DB
        ai_msg = ChatMessage(session_id=session_id, role="assistant", content=full_response)
        session.add(ai_msg)
        session.commit()

    return StreamingResponse(event_generator(), media_type="text/plain")
