"""API-01 live-database tests: the directory query against real rows.

The endpoint is exercised through the app, so this covers the grouped assignment count, the
ordering, and the admin guard together. Everything runs inside a transaction that is rolled
back, so the database is left as it was found.
"""

import os
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import insert
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.api import deps
from app.core.config import get_settings
from app.core.security import StaffIdentity
from app.db.models.identity import Participant, ParticipantAssignment, User
from app.db.session import get_session
from app.main import app

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
]

APPROVED_DOMAIN = "torchlight.example"


@pytest.fixture
async def session(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[AsyncSession]:
    engine = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool, connect_args={"timeout": 5})
    async with engine.connect() as connection:
        transaction = await connection.begin()
        # Savepoints keep the endpoint's own commits inside this test's transaction.
        db = AsyncSession(
            bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint"
        )

        async def override_session() -> AsyncIterator[AsyncSession]:
            yield db

        async def fake_identity(token: str) -> StaffIdentity:
            return StaffIdentity(email=token, subject="integration-subject")

        monkeypatch.setattr(deps, "verify_staff_token", fake_identity)
        app.dependency_overrides[get_session] = override_session
        settings = get_settings().model_copy(update={"staff_email_domains": APPROVED_DOMAIN})
        app.dependency_overrides[get_settings] = lambda: settings
        try:
            yield db
        finally:
            app.dependency_overrides.clear()
            await db.close()
            await transaction.rollback()
    await engine.dispose()


async def _seed_user(
    session: AsyncSession,
    email: str,
    *,
    display_name: str,
    role: str = "passport_worker",
) -> uuid.UUID:
    user_id = uuid.uuid4()
    await session.execute(
        insert(User).values(
            id=user_id,
            display_name=display_name,
            email=email,
            role=role,
            status="active",
            deactivated_at=None,
        )
    )
    return user_id


async def _assign(session: AsyncSession, worker_id: uuid.UUID, *, ended: bool) -> None:
    participant_id = uuid.uuid4()
    await session.execute(
        insert(Participant).values(
            id=participant_id, display_name="Participant", client_code=None, is_active=True
        )
    )
    await session.execute(
        insert(ParticipantAssignment).values(
            id=uuid.uuid4(),
            participant_id=participant_id,
            worker_id=worker_id,
            ended_at=datetime.now(UTC) if ended else None,
        )
    )


async def _overview(email: str) -> tuple[int, dict]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get(
            "/api/v1/users/onboarding", headers={"Authorization": f"Bearer {email}"}
        )
    return response.status_code, response.json()


async def test_directory_counts_only_open_assignments(session: AsyncSession) -> None:
    await _seed_user(session, f"admin@{APPROVED_DOMAIN}", display_name="Zed Admin", role="admin")
    worker = await _seed_user(session, f"dana@{APPROVED_DOMAIN}", display_name="Dana Worker")
    await _assign(session, worker, ended=False)
    await _assign(session, worker, ended=False)
    # An ended assignment is history, so it must not count as current support.
    await _assign(session, worker, ended=True)

    status_code, body = await _overview(f"admin@{APPROVED_DOMAIN}")

    assert status_code == 200
    seeded = [
        (item["display_name"], item["open_assignment_count"])
        for item in body["users"]["items"]
        if item["display_name"] in {"Dana Worker", "Zed Admin"}
    ]
    # Ordered by display name, and only open assignments count.
    assert seeded == [("Dana Worker", 2), ("Zed Admin", 0)]
    assert body["users"]["total"] == len(body["users"]["items"])
    assert body["approved_email_domains"] == [APPROVED_DOMAIN]
    assert body["resend_available"] is False


async def test_directory_reflects_a_recorded_invitation(session: AsyncSession) -> None:
    await _seed_user(session, f"admin@{APPROVED_DOMAIN}", display_name="Admin", role="admin")
    await session.execute(
        insert(User).values(
            id=uuid.uuid4(),
            display_name="Invited Worker",
            email=f"new@{APPROVED_DOMAIN}",
            role="passport_worker",
            status="invited",
            deactivated_at=None,
        )
    )

    status_code, body = await _overview(f"admin@{APPROVED_DOMAIN}")

    assert status_code == 200
    invited = next(
        item for item in body["users"]["items"] if item["email"] == f"new@{APPROVED_DOMAIN}"
    )
    assert invited["status"] == "invited"
    assert invited["invited_at"]
    assert invited["training_acknowledgement"] is None


async def test_directory_is_admin_only(session: AsyncSession) -> None:
    await _seed_user(session, f"worker@{APPROVED_DOMAIN}", display_name="Worker")

    status_code, _ = await _overview(f"worker@{APPROVED_DOMAIN}")

    assert status_code == 403
