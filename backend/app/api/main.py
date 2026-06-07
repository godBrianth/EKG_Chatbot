from fastapi import APIRouter

from app.api.routes import items, login, private, users, utils, chat, courses, progress
from app.core.config import settings

api_router = APIRouter()
api_router.include_router(login.router, tags=["login"])
api_router.include_router(users.router, prefix="/users", tags=["users"])
api_router.include_router(utils.router, prefix="/utils", tags=["utils"])
api_router.include_router(items.router, prefix="/items", tags=["items"])
api_router.include_router(chat.router, prefix="/chat", tags=["chat"])
api_router.include_router(courses.router, prefix="/courses", tags=["courses"])
api_router.include_router(progress.router, prefix="/progress", tags=["progress"])

if settings.ENVIRONMENT == "local":
    api_router.include_router(private.router)
