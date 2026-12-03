"""AUTH-01 live-database tests: the authorization matrix against real rows.

Each test runs inside a transaction that is rolled back afterwards, so seeded staff and
audit rows never outlive the run and no test sees another's data.
"""

import os
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.api import deps
from app.core.config import Settings, get_settings
from app.core.security import StaffIdentity, TokenVerificationError
from app.db.models.audit import AuditEvent as AuditEventRow
from app.db.models.identity import User
from app.db.session import get_session
from app.main import app

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
]

APPROVED_DOMAIN = "torchlight.example"


@dataclass
class Harness:
    client: AsyncClient
    session: AsyncSession
    settings: Settings

    async def seed(
        self,
        email: str,
        *,
        role: str = "admin",
        status: str = "active",
    ) -> uuid.UUID:
        user_id = uuid.uuid4()
        await self.session.execute(
            insert(User).values(
                id=user_id,
                display_name=email.split("@")[0].title(),
                email=email,
                role=role,
                status=status,
                deactivated_at=datetime.now(UTC) if status == "deactivated" else None,
            )
        )
        return user_id

    async def audit_actions(self) -> list[str]:
        result = await self.session.execute(select(AuditEventRow.action))
        return list(result.scalars())


def _bearer(email: str) -> dict[str, str]:
    # The verifier is stubbed, so the token value only carries the verified email.
    return {"Authorization": f"Bearer {email}"}


@pytest.fixture
async def api(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[Harness]:
    engine = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool, connect_args={"timeout": 5})
    async with engine.connect() as connection:
        transaction = await connection.begin()
        # Savepoints keep the endpoint's own commits inside this test's transaction.
        session = AsyncSession(
            bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint"
        )

        async def override_session() -> AsyncIterator[AsyncSession]:
            yield session

        async def fake_identity(token: str) -> StaffIdentity:
            if token == "invalid":
                raise TokenVerificationError("rejected")
            return StaffIdentity(email=token, subject="integration-subject")

        settings = get_settings().model_copy(update={"staff_email_domains": APPROVED_DOMAIN})
        monkeypatch.setattr(deps, "verify_staff_token", fake_identity)
        app.dependency_overrides[get_session] = override_session
        app.dependency_overrides[get_settings] = lambda: settings

        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            yield Harness(client=client, session=session, settings=settings)

        app.dependency_overrides.clear()
        await session.close()
        await transaction.rollback()
    await engine.dispose()


async def test_session_endpoint_reports_the_database_state(api: Harness) -> None:
    await api.seed("admin@torchlight.example", role="admin")
    await api.seed("worker@torchlight.example", role="passport_worker")
    await api.seed("invited@torchlight.example", status="invited")
    await api.seed("suspended@torchlight.example", status="suspended")
    await api.seed("left@torchlight.example", status="deactivated")

    anonymous = await api.client.get("/api/v1/auth/session")
    admin = await api.client.get(
        "/api/v1/auth/session", headers=_bearer("admin@torchlight.example")
    )
    worker = await api.client.get(
        "/api/v1/auth/session", headers=_bearer("worker@torchlight.example")
    )
    unknown = await api.client.get(
        "/api/v1/auth/session", headers=_bearer("nobody@torchlight.example")
    )

    assert anonymous.status_code == 401
    assert unknown.status_code == 401
    assert admin.status_code == 200
    assert admin.json()["role"] == "admin"
    assert worker.status_code == 200
    assert worker.json()["role"] == "passport_worker"
    for email in ("invited", "suspended", "left"):
        response = await api.client.get(
            "/api/v1/auth/session", headers=_bearer(f"{email}@torchlight.example")
        )
        assert response.status_code == 403, email


async def test_invitation_writes_an_invited_row_and_an_audit_event(api: Harness) -> None:
    await api.seed("admin@torchlight.example")

    response = await api.client.post(
        "/api/v1/users/invitations",
        headers=_bearer("admin@torchlight.example"),
        json={
            "email": "  New.Worker@Torchlight.Example ",
            "display_name": "New Worker",
            "role": "passport_worker",
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "new.worker@torchlight.example"
    assert body["status"] == "invited"

    stored = (
        await api.session.execute(select(User).where(User.email == "new.worker@torchlight.example"))
    ).scalar_one()
    assert stored.status == "invited"
    assert stored.role == "passport_worker"
    assert str(stored.id) == body["id"]
    assert "staff.invitation_recorded" in await api.audit_actions()


async def test_duplicate_and_disallowed_invitations_are_rejected(api: Harness) -> None:
    await api.seed("admin@torchlight.example")
    await api.seed("taken@torchlight.example")

    duplicate = await api.client.post(
        "/api/v1/users/invitations",
        headers=_bearer("admin@torchlight.example"),
        json={"email": "taken@torchlight.example", "display_name": "Taken", "role": "admin"},
    )
    disallowed = await api.client.post(
        "/api/v1/users/invitations",
        headers=_bearer("admin@torchlight.example"),
        json={"email": "new@elsewhere.example", "display_name": "New", "role": "admin"},
    )

    assert duplicate.status_code == 409
    assert disallowed.status_code == 422
    assert await api.audit_actions() == []


async def test_workers_cannot_invite_but_can_read_their_session(api: Harness) -> None:
    await api.seed("worker@torchlight.example", role="passport_worker")

    invites = await api.client.post(
        "/api/v1/users/invitations",
        headers=_bearer("worker@torchlight.example"),
        json={"email": "new@torchlight.example", "display_name": "New", "role": "admin"},
    )
    session = await api.client.get(
        "/api/v1/auth/session", headers=_bearer("worker@torchlight.example")
    )

    assert invites.status_code == 403
    assert session.status_code == 200


async def test_resend_follows_the_account_status(api: Harness) -> None:
    await api.seed("admin@torchlight.example")
    pending = await api.seed("pending@torchlight.example", role="passport_worker", status="invited")
    suspended = await api.seed("suspended@torchlight.example", status="suspended")

    reissued = await api.client.post(
        f"/api/v1/users/{pending}/invitations/resend",
        headers=_bearer("admin@torchlight.example"),
    )
    refused = await api.client.post(
        f"/api/v1/users/{suspended}/invitations/resend",
        headers=_bearer("admin@torchlight.example"),
    )
    missing = await api.client.post(
        f"/api/v1/users/{uuid.uuid4()}/invitations/resend",
        headers=_bearer("admin@torchlight.example"),
    )

    assert reissued.status_code == 200
    assert refused.status_code == 409
    assert missing.status_code == 404
    assert await api.audit_actions() == ["staff.invitation_reissued"]
