"""AUTH-01 unit tests: token verification and the route authorization matrix.

Tokens are signed here with a locally generated RSA key and verified against a stubbed key
set, so the tests never touch the network or a provider account.
"""

import base64
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.api import deps
from app.api.v1.endpoints.users import InvitationRequest
from app.core.config import Settings
from app.core.security import (
    FORCED_REFRESH_COOLDOWN_SECONDS,
    JwksCache,
    ProviderUnavailableError,
    StaffIdentity,
    TokenVerificationError,
    verify_staff_token,
)
from app.db.models.identity import User, UserRole, UserStatus
from app.db.session import get_session
from app.main import app

ISSUER = "https://project.supabase.co/auth/v1"
AUDIENCE = "authenticated"
KEY_ID = "test-key"
OTHER_KEY_ID = "rotated-key"


def _base64url(value: int) -> str:
    length = (value.bit_length() + 7) // 8
    return base64.urlsafe_b64encode(value.to_bytes(length, "big")).rstrip(b"=").decode()


def _private_key() -> rsa.RSAPrivateKey:
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def _jwk(private_key: rsa.RSAPrivateKey, key_id: str = KEY_ID) -> dict:
    numbers = private_key.public_key().public_numbers()
    return {
        "kty": "RSA",
        "kid": key_id,
        "use": "sig",
        "alg": "RS256",
        "n": _base64url(numbers.n),
        "e": _base64url(numbers.e),
    }


def _claims(**overrides: object) -> dict:
    now = datetime.now(UTC)
    claims = {
        "sub": str(uuid.uuid4()),
        "email": "  Case.Worker@Torchlight.Example ",
        "email_verified": True,
        "iss": ISSUER,
        "aud": AUDIENCE,
        "iat": now,
        "exp": now + timedelta(minutes=5),
    }
    claims.update(overrides)
    return {key: value for key, value in claims.items() if value is not None}


def _token(private_key: rsa.RSAPrivateKey, key_id: str = KEY_ID, **overrides: object) -> str:
    return jwt.encode(_claims(**overrides), private_key, algorithm="RS256", headers={"kid": key_id})


def _settings(**overrides: object) -> Settings:
    values = {
        "auth_issuer": ISSUER,
        "auth_audience": AUDIENCE,
        "auth_jwks_url": "https://project.supabase.co/auth/v1/.well-known/jwks.json",
        "auth_clock_skew_seconds": 0,
    }
    values.update(overrides)
    return Settings(**values)


def _cache(document: dict, calls: list[str] | None = None) -> JwksCache:
    async def fetch(url: str) -> dict:
        if calls is not None:
            calls.append(url)
        return document

    return JwksCache("https://keys.test/jwks.json", 600, fetch=fetch)


async def test_valid_token_returns_the_verified_staff_identity() -> None:
    key = _private_key()

    identity = await verify_staff_token(
        _token(key), settings=_settings(), cache=_cache({"keys": [_jwk(key)]})
    )

    assert identity.email == "case.worker@torchlight.example"
    assert isinstance(identity, StaffIdentity)


@pytest.mark.parametrize(
    ("overrides", "reason"),
    [
        (
            {
                "exp": datetime.now(UTC) - timedelta(minutes=1),
                "iat": datetime.now(UTC) - timedelta(hours=1),
            },
            "expired",
        ),
        ({"iss": "https://other.example/auth/v1"}, "wrong issuer"),
        ({"aud": "some-other-audience"}, "wrong audience"),
        ({"email_verified": False}, "unverified email"),
        ({"email": None}, "no email"),
        ({"sub": None}, "no subject"),
    ],
)
async def test_rejects_tokens_the_provider_would_not_honour(
    overrides: dict, reason: str
) -> None:
    key = _private_key()

    with pytest.raises(TokenVerificationError):
        await verify_staff_token(
            _token(key, **overrides), settings=_settings(), cache=_cache({"keys": [_jwk(key)]})
        )


async def test_rejects_a_signature_from_another_key() -> None:
    signer, attacker = _private_key(), _private_key()

    with pytest.raises(TokenVerificationError):
        await verify_staff_token(
            _token(attacker), settings=_settings(), cache=_cache({"keys": [_jwk(signer)]})
        )


async def test_rejects_symmetric_and_unsigned_algorithms() -> None:
    key = _private_key()
    claims = _claims()
    cache = _cache({"keys": [_jwk(key)]})
    hs256 = jwt.encode(claims, "secret", algorithm="HS256", headers={"kid": KEY_ID})
    unsigned = jwt.encode(claims, key=None, algorithm="none", headers={"kid": KEY_ID})

    for token in (hs256, unsigned):
        with pytest.raises(TokenVerificationError):
            await verify_staff_token(token, settings=_settings(), cache=cache)


async def test_refreshes_the_key_set_once_for_a_rotated_key() -> None:
    original, rotated = _private_key(), _private_key()
    calls: list[str] = []
    documents = [
        {"keys": [_jwk(original)]},
        {"keys": [_jwk(original), _jwk(rotated, OTHER_KEY_ID)]},
    ]

    async def fetch(url: str) -> dict:
        calls.append(url)
        return documents[min(len(calls) - 1, len(documents) - 1)]

    cache = JwksCache("https://keys.test/jwks.json", 600, fetch=fetch)

    identity = await verify_staff_token(
        _token(rotated, OTHER_KEY_ID), settings=_settings(), cache=cache
    )

    assert identity.email == "case.worker@torchlight.example"
    assert len(calls) == 2


async def test_unknown_key_fails_after_one_refresh() -> None:
    key = _private_key()
    calls: list[str] = []
    cache = _cache({"keys": [_jwk(key)]}, calls)

    with pytest.raises(TokenVerificationError):
        await verify_staff_token(
            _token(_private_key(), "missing-key"), settings=_settings(), cache=cache
        )

    assert len(calls) == 2


async def test_caps_forced_refreshes_when_tokens_carry_invented_key_ids() -> None:
    key, attacker = _private_key(), _private_key()
    calls: list[str] = []
    clock = [1000.0]

    async def fetch(url: str) -> dict:
        calls.append(url)
        return {"keys": [_jwk(key)]}

    cache = JwksCache("https://keys.test/jwks.json", 600, fetch=fetch, clock=lambda: clock[0])

    # Anyone can sign a token with any key id it likes, so repeated misses must not each
    # become an outbound fetch to the provider.
    for _ in range(5):
        with pytest.raises(TokenVerificationError):
            await verify_staff_token(
                _token(attacker, "invented"), settings=_settings(), cache=cache
            )

    assert len(calls) == 2  # the initial fetch plus one forced refresh

    clock[0] += FORCED_REFRESH_COOLDOWN_SECONDS + 1
    with pytest.raises(TokenVerificationError):
        await verify_staff_token(_token(attacker, "invented"), settings=_settings(), cache=cache)

    assert len(calls) == 3  # allowed again once the cooldown has elapsed


async def test_fails_closed_when_the_provider_is_not_configured() -> None:
    with pytest.raises(TokenVerificationError):
        await verify_staff_token(
            _token(_private_key()), settings=_settings(auth_issuer=""), cache=_cache({"keys": []})
        )


async def test_reports_an_unreachable_key_set_as_a_provider_failure() -> None:
    async def fetch(url: str) -> dict:
        raise OSError("network down")

    with pytest.raises(ProviderUnavailableError):
        await verify_staff_token(
            _token(_private_key()),
            settings=_settings(),
            cache=JwksCache("https://keys.test/jwks.json", 600, fetch=fetch),
        )


def _user(status: UserStatus = UserStatus.ACTIVE, role: UserRole = UserRole.ADMIN) -> User:
    return User(
        id=uuid.UUID("00000000-0000-4000-8000-000000000001"),
        display_name="Test Admin",
        email="admin@torchlight.example",
        role=role.value,
        status=status.value,
        deactivated_at=None,
    )


class _FakeSession:
    def __init__(self, user: User | None) -> None:
        self._user = user
        self.commits = 0

    async def scalar(self, *args: object, **kwargs: object) -> User | None:
        return self._user

    async def commit(self) -> None:
        self.commits += 1


def _client(monkeypatch: pytest.MonkeyPatch, user: User | None) -> AsyncClient:
    async def fake_verify(token: str) -> StaffIdentity:
        return StaffIdentity(email="admin@torchlight.example", subject="provider-subject")

    async def fake_session() -> AsyncIterator[_FakeSession]:
        yield _FakeSession(user)

    monkeypatch.setattr(deps, "verify_staff_token", fake_verify)
    app.dependency_overrides[get_session] = fake_session
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.fixture(autouse=True)
def _clear_overrides() -> AsyncIterator[None]:
    yield
    app.dependency_overrides.clear()


async def test_session_endpoint_requires_a_credential(monkeypatch: pytest.MonkeyPatch) -> None:
    async with _client(monkeypatch, _user()) as client:
        response = await client.get("/api/v1/auth/session")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


async def test_session_endpoint_rejects_an_unknown_staff_row(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async with _client(monkeypatch, None) as client:
        response = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer x"})

    assert response.status_code == 401


@pytest.mark.parametrize(
    "status", [UserStatus.INVITED, UserStatus.SUSPENDED, UserStatus.DEACTIVATED]
)
async def test_session_endpoint_forbids_an_account_that_is_not_active(
    monkeypatch: pytest.MonkeyPatch, status: UserStatus
) -> None:
    async with _client(monkeypatch, _user(status=status)) as client:
        response = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer x"})

    assert response.status_code == 403


async def test_session_endpoint_returns_the_user_shape_the_frontend_parses(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async with _client(monkeypatch, _user()) as client:
        response = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer x"})

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"id", "display_name", "email", "role", "status"}
    assert body["role"] == "admin"
    assert body["status"] == "active"


async def test_session_endpoint_records_that_the_account_was_active(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = _user()
    async with _client(monkeypatch, user) as client:
        response = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer x"})

    assert response.status_code == 200
    assert user.last_active_at is not None
    assert user.last_active_at <= datetime.now(UTC)


async def test_session_endpoint_does_not_rewrite_activity_inside_the_window(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen = datetime.now(UTC) - timedelta(minutes=1)
    user = _user()
    user.last_active_at = seen

    async with _client(monkeypatch, user) as client:
        response = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer x"})

    assert response.status_code == 200
    assert user.last_active_at == seen


async def test_session_endpoint_refreshes_activity_after_the_window(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    stale = datetime.now(UTC) - timedelta(hours=2)
    user = _user()
    user.last_active_at = stale

    async with _client(monkeypatch, user) as client:
        response = await client.get("/api/v1/auth/session", headers={"Authorization": "Bearer x"})

    assert response.status_code == 200
    assert user.last_active_at > stale


async def test_invitations_reject_a_worker_and_an_anonymous_caller(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async with _client(monkeypatch, _user(role=UserRole.PASSPORT_WORKER)) as client:
        worker = await client.post(
            "/api/v1/users/invitations",
            headers={"Authorization": "Bearer x"},
            json={"email": "new@torchlight.example", "display_name": "New Person", "role": "admin"},
        )
        anonymous = await client.post(
            "/api/v1/users/invitations",
            json={"email": "new@torchlight.example", "display_name": "New Person", "role": "admin"},
        )

    assert worker.status_code == 403
    assert anonymous.status_code == 401


def test_invitation_request_normalizes_and_validates_fields() -> None:
    request = InvitationRequest(
        email="  New.Worker@Torchlight.Example ",
        display_name="  New   Worker ",
        role="passport_worker",
    )

    assert request.email == "new.worker@torchlight.example"
    assert request.display_name == "New Worker"
    assert request.role is UserRole.PASSPORT_WORKER

    for invalid in (
        {"email": "not-an-email", "display_name": "New Worker", "role": "admin"},
        {"email": "new@torchlight.example", "display_name": "   ", "role": "admin"},
        {"email": "new@torchlight.example", "display_name": "New Worker", "role": "participant"},
    ):
        with pytest.raises(ValidationError):
            InvitationRequest(**invalid)
