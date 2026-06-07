from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select, func

from app.api.deps import CurrentUser, SessionDep
from app.models import (
    UserCourseProgress,
    UserCourseProgressCreate,
    UserCourseProgressPublic,
    UserCourseProgressesPublic,
)

router = APIRouter()

@router.get("/", response_model=UserCourseProgressesPublic)
def read_progress(
    session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100
) -> Any:
    """
    Retrieve user's course progress.
    """
    statement = (
        select(UserCourseProgress)
        .where(UserCourseProgress.user_id == current_user.id)
        .offset(skip)
        .limit(limit)
    )
    progresses = session.exec(statement).all()
    
    count_statement = (
        select(func.count())
        .select_from(UserCourseProgress)
        .where(UserCourseProgress.user_id == current_user.id)
    )
    count = session.exec(count_statement).one()
    
    return UserCourseProgressesPublic(data=progresses, count=count)

@router.post("/", response_model=UserCourseProgressPublic)
def update_progress(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    progress_in: UserCourseProgressCreate,
) -> Any:
    """
    Update or create progress for a specific course.
    """
    statement = (
        select(UserCourseProgress)
        .where(UserCourseProgress.user_id == current_user.id)
        .where(UserCourseProgress.course_id == progress_in.course_id)
    )
    existing_progress = session.exec(statement).first()
    
    if existing_progress:
        existing_progress.status = progress_in.status
        session.add(existing_progress)
        session.commit()
        session.refresh(existing_progress)
        return existing_progress
    
    new_progress = UserCourseProgress.model_validate(
        progress_in, update={"user_id": current_user.id}
    )
    session.add(new_progress)
    session.commit()
    session.refresh(new_progress)
    return new_progress

@router.delete("/{course_id}")
def delete_progress(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    course_id: str,
) -> Any:
    """
    Remove progress for a specific course.
    """
    statement = (
        select(UserCourseProgress)
        .where(UserCourseProgress.user_id == current_user.id)
        .where(UserCourseProgress.course_id == course_id)
    )
    progress = session.exec(statement).first()
    if not progress:
        raise HTTPException(status_code=404, detail="Progress not found")
    
    session.delete(progress)
    session.commit()
    return {"message": "Progress deleted successfully"}
