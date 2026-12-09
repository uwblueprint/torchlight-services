"""API-01 unit tests: the team directory read, its shape, and its authorization.

The database query is stubbed here, so these tests cover the response contract and the guard;
`tests/integration/test_directory_api.py` runs the real query.
"""

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime

import pytest
from httpx import ASGITransport, AsyncClient

from app.api import deps
from app.core.config import Settings, get_settings
from app.core.security import StaffIdentity
from app.db.models.identity import User, UserRole, UserStatus
from app.db.session import get_session
from app.main import app

INVITED_AT = datetime(2026, 11, 30, 18, 4, 11, tzinfo=UTC)


def _user(
    email: str = "admin@torchlight.example",
    *,
    display_name: str = "Test Admin",
    role: UserRole = UserRole.ADMIN,
    status: UserStatus = UserStatus.ACTIVE,
) -> User:
    return User(
        id=uuid.uuid4(),
        display_name=display_name,
        email=email,
        role=role.value,
        status=status.value,
        deactivated_at=None,
        created_at=INVITED_AT,
        updated_at=INVITED_AT,
    )


class _Result:
    def __init__(self, rows: list[tuple[User, int]]) -> None:
        self._rows = rows

    def all(self) -> list[tuple[User, int]]:
        return list(self._rows)


class _FakeSession:
    """Stands in for the session: one row for the caller, then the directory rows."""

    def __init__(self, viewer: User | None, rows: list[tuple[User, int]]) -> None:
        self._viewer = viewer
        self._rows = rows

    async def scalar(self, *args: object, **kwargs: object) -> User | None:
        return self._viewer

    async def execute(self, *args: object, **kwargs: object) -> _Result:
        return _Result(self._rows)


def _client(
    monkeypatch: pytest.MonkeyPatch,
    viewer: User | None,
    rows: list[tuple[User, int]] | None = None,
    *,
    staff_email_domains: str = "torchlight.example",
) -> AsyncClient:
    session = _FakeSession(viewer, rows or [])

    async def fake_session() -> AsyncIterator[_FakeSession]:
        yield session

    async def fake_verify(token: str) -> StaffIdentity:
        return StaffIdentity(email=viewer.email if viewer else token, subject="subject")

    settings = Settings(auth_issuer="", staff_email_domains=staff_email_domains)
    monkeypatch.setattr(deps, "verify_staff_token", fake_verify)
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_settings] = lambda: settings
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.fixture(autouse=True)
def _clear_overrides() -> AsyncIterator[None]:
    yield
    app.dependency_overrides.clear()


async def test_directory_requires_a_session(monkeypatch: pytest.MonkeyPatch) -> None:
    async with _client(monkeypatch, _user()) as client:
        response = await client.get("/api/v1/users/onboarding")

    assert response.status_code == 401


async def test_directory_forbids_a_passport_worker(monkeypatch: pytest.MonkeyPatch) -> None:
    worker = _user("worker@torchlight.example", role=UserRole.PASSPORT_WORKER)

    async with _client(monkeypatch, worker) as client:
        response = await client.get(
            "/api/v1/users/onboarding", headers={"Authorization": "Bearer token"}
        )

    assert response.status_code == 403


async def test_directory_returns_the_shape_the_frontend_parses(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    admin = _user()

    async with _client(monkeypatch, admin, [(admin, 0)]) as client:
        response = await client.get(
            "/api/v1/users/onboarding", headers={"Authorization": "Bearer token"}
        )

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "users",
        "approved_email_domains",
        "training_material",
        "resend_available",
    }
    assert set(body["users"]) == {"items", "total", "next_cursor"}
    assert body["users"]["total"] == 1
    assert body["users"]["next_cursor"] is None
    assert set(body["users"]["items"][0]) == {
        "id",
        "display_name",
        "email",
        "role",
        "status",
        "invited_at",
        "open_assignment_count",
        "training_acknowledgement",
    }
    assert body["users"]["items"][0]["training_acknowledgement"] is None
    assert body["approved_email_domains"] == ["torchlight.example"]
    assert body["training_material"]
    # AUTH-02 owns delivery, so the API must not offer "resend" yet.
    assert body["resend_available"] is False


async def test_directory_keeps_the_query_order_and_counts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    admin = _user()
    first = _user("dana@torchlight.example", display_name="Dana", role=UserRole.PASSPORT_WORKER)
    second = _user("abe@torchlight.example", display_name="Abe", role=UserRole.PASSPORT_WORKER)

    async with _client(monkeypatch, admin, [(first, 2), (second, 0)]) as client:
        response = await client.get(
            "/api/v1/users/onboarding", headers={"Authorization": "Bearer token"}
        )

    items = response.json()["users"]["items"]
    assert [(item["display_name"], item["open_assignment_count"]) for item in items] == [
        ("Dana", 2),
        ("Abe", 0),
    ]


async def test_directory_reports_an_empty_allowlist(monkeypatch: pytest.MonkeyPatch) -> None:
    async with _client(monkeypatch, _user(), [], staff_email_domains="") as client:
        response = await client.get(
            "/api/v1/users/onboarding", headers={"Authorization": "Bearer token"}
        )

    # An empty allowlist means every invitation is refused, so the client is told exactly that.
    assert response.json()["approved_email_domains"] == []


async def test_directory_reports_an_empty_directory(monkeypatch: pytest.MonkeyPatch) -> None:
    async with _client(monkeypatch, _user(), []) as client:
        response = await client.get(
            "/api/v1/users/onboarding", headers={"Authorization": "Bearer token"}
        )

    body = response.json()["users"]
    assert body == {"items": [], "total": 0, "next_cursor": None}
