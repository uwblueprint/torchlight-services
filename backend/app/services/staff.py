"""AUTH-01: staff row lookups and invitation records.

Every authorization decision is made from these rows, never from token claims: the token
proves an email, and the database decides the role, the account status, and whether a worker
has an open assignment.
"""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import normalize_email
from app.db.models.identity import ParticipantAssignment, User

__all__ = [
    "approved_domain",
    "email_domain",
    "find_by_email",
    "find_by_id",
    "normalize_email",
    "open_assignment_count",
    "record_activity",
]

# A page load makes several session lookups, so only the first one in a window writes the row.
ACTIVITY_INTERVAL = timedelta(minutes=5)


async def find_by_email(session: AsyncSession, email: str) -> User | None:
    return await session.scalar(select(User).where(User.email == normalize_email(email)))


async def find_by_id(session: AsyncSession, user_id: uuid.UUID) -> User | None:
    return await session.scalar(select(User).where(User.id == user_id))


async def open_assignment_count(session: AsyncSession, worker_id: uuid.UUID) -> int:
    count = await session.scalar(
        select(func.count())
        .select_from(ParticipantAssignment)
        .where(
            ParticipantAssignment.worker_id == worker_id,
            ParticipantAssignment.ended_at.is_(None),
        )
    )
    return count or 0


def email_domain(email: str) -> str:
    return normalize_email(email).rpartition("@")[2]


def approved_domain(email: str, approved_domains: tuple[str, ...]) -> bool:
    """An approved domain permits an invitation; it never grants a role or participant access."""
    return email_domain(email) in approved_domains


async def record_activity(
    session: AsyncSession, user: User, now: datetime | None = None
) -> bool:
    """Stamp `last_active_at`, at most once per interval; report whether it was written."""
    moment = now or datetime.now(UTC)
    previous = user.last_active_at
    if previous is not None and moment - previous < ACTIVITY_INTERVAL:
        return False
    user.last_active_at = moment
    await session.commit()
    return True
