"""AUTH-01: staff row lookups and invitation records.

Every authorization decision is made from these rows, never from token claims: the token
proves an email, and the database decides the role, the account status, and whether a worker
has an open assignment.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import normalize_email
from app.db.models.identity import ParticipantAssignment, User

__all__ = [
    "DirectoryEntry",
    "approved_domain",
    "directory",
    "email_domain",
    "find_by_email",
    "find_by_id",
    "normalize_email",
    "open_assignment_count",
]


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


@dataclass(frozen=True)
class DirectoryEntry:
    """One staff row and the number of participants it currently supports."""

    user: User
    open_assignment_count: int


async def directory(session: AsyncSession) -> list[DirectoryEntry]:
    """Every staff row with its open-assignment count, in one query rather than one per row.

    Ended assignments are history, not current support, so they are excluded from the count.
    """
    open_assignments = (
        select(
            ParticipantAssignment.worker_id.label("worker_id"),
            func.count().label("open_assignments"),
        )
        .where(ParticipantAssignment.ended_at.is_(None))
        .group_by(ParticipantAssignment.worker_id)
        .subquery()
    )
    rows = await session.execute(
        select(User, func.coalesce(open_assignments.c.open_assignments, 0))
        .outerjoin(open_assignments, open_assignments.c.worker_id == User.id)
        .order_by(User.display_name, User.id)
    )
    return [
        DirectoryEntry(user=user, open_assignment_count=count) for user, count in rows.all()
    ]


def email_domain(email: str) -> str:
    return normalize_email(email).rpartition("@")[2]


def approved_domain(email: str, approved_domains: tuple[str, ...]) -> bool:
    """An approved domain permits an invitation; it never grants a role or participant access."""
    return email_domain(email) in approved_domains
