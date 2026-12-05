"""AUTH-01 endpoint tests: invitation and resend behaviour without a live database.

Row lookups are patched with in-memory equivalents, so this covers request validation, the
status contract, what gets written (rows plus audit events), and the transaction handling.
The SQL itself is covered by the live-database tests in `tests/integration/`.
"""

import uuid
from collections.abc import AsyncIterator, Callable
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError

from app.api import deps
from app.api.v1.endpoints import users as users_endpoint
from app.core.config import get_settings
from app.core.security import StaffIdentity, TokenVerificationError
from app.db.models.audit import AuditEvent as AuditEventRow
from app.db.models.identity import User, UserRole, UserStatus
from app.db.session import get_session
from app.main import app

ADMIN_ID = uuid.UUID("00000000-0000-4000-8000-000000000001")
AUTH = {"Authorization": "Bearer token"}
INVITE = {
    "email": "New.Worker@Torchlight.Example ",
    "display_name": "New Worker",
    "role": "passport_worker",
}


class FakeSession:
    """Records what the endpoint writes; it never runs SQL."""

    def __init__(self) -> None:
        self.users: list[User] = []
        self.added: list[object] = []
        self.commits = 0
        self.rolled_back = False
        self.flush_error: Exception | None = None

    def add(self, obj: object) -> None:
        self.added.append(obj)

    async def flush(self) -> None:
        if self.flush_error is not None:
            raise self.flush_error
        for obj in self.added:
            # Server defaults (id, created_at) normally arrive from the database on flush.
            if getattr(obj, "id", None) is None:
                obj.id = uuid.uuid4()  # type: ignore[attr-defined]
            if getattr(obj, "created_at", None) is None:
                obj.created_at = datetime.now(UTC)  # type: ignore[attr-defined]

    async def commit(self) -> None:
        self.commits += 1

    async def rollback(self) -> None:
        self.rolled_back = True

    async def refresh(self, obj: object) -> None:
        return None

    @property
    def staff(self) -> list[User]:
        return [obj for obj in self.added if isinstance(obj, User)]

    @property
    def audit_events(self) -> list[AuditEventRow]:
        return [obj for obj in self.added if isinstance(obj, AuditEventRow)]


def _user(
    email: str,
    role: UserRole = UserRole.ADMIN,
    status: UserStatus = UserStatus.ACTIVE,
) -> User:
    return User(
        id=uuid.uuid4(),
        display_name=email.split("@")[0].title(),
        email=email,
        role=role.value,
        status=status.value,
        deactivated_at=None,
        created_at=datetime.now(UTC),
    )


@pytest.fixture
def session() -> FakeSession:
    return FakeSession()


@pytest.fixture
def connect(monkeypatch: pytest.MonkeyPatch, session: FakeSession) -> Callable[[User], AsyncClient]:
    """Build a client whose verified identity is the given staff row."""

    async def find_by_email(_session: FakeSession, email: str) -> User | None:
        return next((user for user in session.users + session.staff if user.email == email), None)

    async def find_by_id(_session: FakeSession, user_id: uuid.UUID) -> User | None:
        return next((user for user in session.users if user.id == user_id), None)

    async def open_assignment_count(_session: FakeSession, worker_id: uuid.UUID) -> int:
        return 0

    async def fake_session() -> AsyncIterator[FakeSession]:
        yield session

    monkeypatch.setattr(deps, "find_by_email", find_by_email)
    monkeypatch.setattr(users_endpoint, "find_by_email", find_by_email)
    monkeypatch.setattr(users_endpoint, "find_by_id", find_by_id)
    monkeypatch.setattr(users_endpoint, "open_assignment_count", open_assignment_count)
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_settings] = lambda: get_settings().model_copy(
        update={"staff_email_domains": "torchlight.example"}
    )

    def build(actor: User) -> AsyncClient:
        async def fake_identity(token: str) -> StaffIdentity:
            if token == "invalid":
                raise TokenVerificationError("rejected")
            return StaffIdentity(email=actor.email, subject=f"provider-{actor.id}")

        monkeypatch.setattr(deps, "verify_staff_token", fake_identity)
        return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")

    yield build
    app.dependency_overrides.clear()


async def test_invites_record_an_invited_account_and_an_audit_event(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)

    async with connect(admin) as client:
        response = await client.post("/api/v1/users/invitations", headers=AUTH, json=INVITE)

    assert response.status_code == 201
    body = response.json()
    # The FE-02 contract parser requires every one of these keys.
    assert set(body) == {
        "id",
        "display_name",
        "email",
        "role",
        "status",
        "invited_at",
        "last_active_at",
        "open_assignment_count",
        "training_acknowledgement",
    }
    assert body["email"] == "new.worker@torchlight.example"
    assert body["status"] == "invited"
    assert body["role"] == "passport_worker"
    assert body["open_assignment_count"] == 0
    assert body["training_acknowledgement"] is None

    (created,) = session.staff
    assert created.email == "new.worker@torchlight.example"
    assert created.status == UserStatus.INVITED.value

    (event,) = session.audit_events
    assert event.action == "staff.invitation_recorded"
    assert event.actor_user_id == admin.id
    assert event.entity_id == created.id
    assert event.safe_details == {"role": "passport_worker"}
    assert session.commits == 1


async def test_duplicate_invite_conflicts_without_writing(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.extend([admin, _user("new.worker@torchlight.example", UserRole.PASSPORT_WORKER)])

    async with connect(admin) as client:
        response = await client.post("/api/v1/users/invitations", headers=AUTH, json=INVITE)

    assert response.status_code == 409
    assert "already exists" in response.json()["detail"]
    assert session.added == []
    assert session.commits == 0


async def test_duplicate_write_race_is_reported_as_a_conflict(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)
    session.flush_error = IntegrityError("insert", {}, Exception("duplicate key"))

    async with connect(admin) as client:
        response = await client.post("/api/v1/users/invitations", headers=AUTH, json=INVITE)

    assert response.status_code == 409
    assert session.rolled_back is True
    assert session.commits == 0


@pytest.mark.parametrize("email", ["new.worker@other.example", "new.worker@sub.torchlight.example"])
async def test_domains_outside_the_allowlist_are_rejected(
    connect: Callable[[User], AsyncClient], session: FakeSession, email: str
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)

    async with connect(admin) as client:
        response = await client.post(
            "/api/v1/users/invitations",
            headers=AUTH,
            json={**INVITE, "email": email},
        )

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "email"]
    assert session.added == []


async def test_an_empty_allowlist_rejects_every_invitation(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)
    app.dependency_overrides[get_settings] = lambda: get_settings().model_copy(
        update={"staff_email_domains": ""}
    )

    async with connect(admin) as client:
        response = await client.post("/api/v1/users/invitations", headers=AUTH, json=INVITE)

    assert response.status_code == 422
    assert "No approved staff email domains" in response.json()["detail"][0]["msg"]
    assert session.added == []


@pytest.mark.parametrize(
    "payload",
    [
        {**INVITE, "role": "participant"},
        {**INVITE, "email": "not-an-email"},
        {**INVITE, "display_name": "   "},
        {**INVITE, "display_name": "x" * 121},
    ],
)
async def test_invalid_payloads_are_rejected_per_field(
    connect: Callable[[User], AsyncClient], session: FakeSession, payload: dict
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)

    async with connect(admin) as client:
        response = await client.post("/api/v1/users/invitations", headers=AUTH, json=payload)

    assert response.status_code == 422
    assert isinstance(response.json()["detail"], list)
    assert session.added == []


async def test_workers_and_anonymous_callers_cannot_invite(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    worker = _user("worker@torchlight.example", UserRole.PASSPORT_WORKER)
    session.users.append(worker)

    async with connect(worker) as client:
        as_worker = await client.post("/api/v1/users/invitations", headers=AUTH, json=INVITE)
        anonymous = await client.post("/api/v1/users/invitations", json=INVITE)
        invalid = await client.post(
            "/api/v1/users/invitations",
            headers={"Authorization": "Bearer invalid"},
            json=INVITE,
        )

    assert as_worker.status_code == 403
    assert anonymous.status_code == 401
    assert invalid.status_code == 401
    assert session.added == []


async def test_resend_reissues_only_a_pending_invitation(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    admin = _user("admin@torchlight.example")
    pending = _user("pending@torchlight.example", UserRole.PASSPORT_WORKER, UserStatus.INVITED)
    suspended = _user("gone@torchlight.example", UserRole.PASSPORT_WORKER, UserStatus.SUSPENDED)
    session.users.extend([admin, pending, suspended])

    async with connect(admin) as client:
        reissued = await client.post(
            f"/api/v1/users/{pending.id}/invitations/resend", headers=AUTH
        )
        refused = await client.post(
            f"/api/v1/users/{suspended.id}/invitations/resend", headers=AUTH
        )
        missing = await client.post(
            f"/api/v1/users/{uuid.uuid4()}/invitations/resend", headers=AUTH
        )

    assert reissued.status_code == 200
    assert reissued.json()["status"] == "invited"
    assert refused.status_code == 409
    assert missing.status_code == 404

    (event,) = session.audit_events
    assert event.action == "staff.invitation_reissued"
    assert event.entity_id == pending.id
    assert session.commits == 1


async def test_training_acknowledgement_reports_the_owning_ticket(
    connect: Callable[[User], AsyncClient], session: FakeSession
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)

    async with connect(admin) as client:
        response = await client.post(
            f"/api/v1/users/{uuid.uuid4()}/training-acknowledgements", headers=AUTH
        )

    assert response.status_code == 501
    assert "AUDIT-LOG-01" in response.json()["detail"]


async def test_an_unreadable_key_set_is_a_provider_failure_not_a_401(
    connect: Callable[[User], AsyncClient], session: FakeSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    admin = _user("admin@torchlight.example")
    session.users.append(admin)

    async def unavailable(token: str) -> StaffIdentity:
        raise deps.ProviderUnavailableError("key set down")

    async with connect(admin) as client:
        monkeypatch.setattr(deps, "verify_staff_token", unavailable)
        response = await client.get("/api/v1/auth/session", headers=AUTH)

    assert response.status_code == 503
