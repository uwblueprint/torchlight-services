import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_active_staff
from app.db.models.identity import User
from app.db.session import get_session
from app.services.staff import record_activity

router = APIRouter(prefix="/auth", tags=["auth"])


class StaffSession(BaseModel):
    """The `User` shape the frontend already consumes."""

    id: uuid.UUID
    display_name: str
    email: str
    role: str
    status: str


@router.get("/session", response_model=StaffSession)
async def read_session(
    user: User = Depends(require_active_staff),
    session: AsyncSession = Depends(get_session),
) -> User:
    """AUTH-01: the one staff session lookup for the web layer.

    401 when there is no valid staff session; 403 when the account exists but is not active.
    A successful lookup also records that the account was active, so the team directory can
    show something other than the invitation date.
    """
    await record_activity(session, user)
    return user
