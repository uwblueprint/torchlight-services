"""AUTH-01: verify staff access tokens issued by the identity provider.

Provider specifics stay in this module: callers pass a bearer token in and get a staff
identity back, so a provider change does not reach the endpoints. Verification is local
apart from the key set fetch; nothing here calls a provider admin API.
"""

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import httpx
import jwt

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

# Explicit allowlist: asymmetric signatures only. `none` and HS256 are never accepted.
ALLOWED_ALGORITHMS = ("RS256", "ES256")
REQUIRED_CLAIMS = ("exp", "iat", "iss", "aud", "sub")

# An unknown key id refreshes the key set once so provider rotation needs no deploy, but any
# caller can pick the `kid` in a token it signs with nothing. This cooldown makes that cost one
# fetch per interval instead of one fetch per request.
FORCED_REFRESH_COOLDOWN_SECONDS = 30.0


class TokenVerificationError(Exception):
    """The credential is malformed, unverifiable, or not issued by the configured provider."""


class ProviderUnavailableError(Exception):
    """The provider's key set could not be read, so no token can be judged valid."""


@dataclass(frozen=True)
class StaffIdentity:
    """The verified provider identity. Role and status come from the database, never here."""

    email: str
    subject: str


class JwksCache:
    """In-memory cache of the provider key set, refreshed on TTL expiry or an unknown key id.

    Caching keeps a normal request from touching the provider, and a refresh on an unknown `kid`
    covers key rotation without a deploy. Those refreshes are rate limited, so probing with
    invented key ids costs one fetch per cooldown rather than one fetch per request.
    """

    def __init__(
        self,
        url: str,
        ttl_seconds: int,
        fetch: Callable[[str], Awaitable[dict]] | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._url = url
        self._ttl_seconds = ttl_seconds
        self._fetch = fetch or _fetch_jwks
        self._clock = clock
        self._keys: dict[str, jwt.PyJWK] | None = None
        self._fetched_at = 0.0
        self._forced_refresh_at = float("-inf")
        self._lock = asyncio.Lock()

    async def keys(self, *, refresh: bool = False) -> dict[str, jwt.PyJWK]:
        async with self._lock:
            now = self._clock()
            age_seconds = now - self._fetched_at
            is_fresh = self._keys is not None and age_seconds < self._ttl_seconds
            if not is_fresh:
                await self._reload(now)
            elif refresh:
                if now - self._forced_refresh_at >= FORCED_REFRESH_COOLDOWN_SECONDS:
                    await self._reload(now)
                    self._forced_refresh_at = now
                else:
                    logger.debug(
                        "unknown key id, but the key set was refreshed %.0fs ago; not re-fetching",
                        now - self._forced_refresh_at,
                    )
            # A cache entry cannot be empty without a failed fetch, so this is never None here.
            return self._keys or {}

    async def _reload(self, now: float) -> None:
        try:
            document = await self._fetch(self._url)
        except (httpx.HTTPError, OSError, ValueError) as exc:
            raise ProviderUnavailableError("the provider key set is unavailable") from exc
        self._keys = {key.key_id: key for key in jwt.PyJWKSet.from_dict(document).keys}
        self._fetched_at = now


async def _fetch_jwks(url: str) -> dict:
    async with httpx.AsyncClient(timeout=5.0) as client:
        response = await client.get(url, headers={"Accept": "application/json"})
        response.raise_for_status()
        return response.json()


_caches: dict[tuple[str, int], JwksCache] = {}


def _cache_for(settings: Settings) -> JwksCache:
    key = (settings.jwks_url, settings.auth_jwks_cache_seconds)
    if key not in _caches:
        _caches[key] = JwksCache(settings.jwks_url, settings.auth_jwks_cache_seconds)
    return _caches[key]


async def verify_staff_token(
    token: str,
    *,
    settings: Settings | None = None,
    cache: JwksCache | None = None,
) -> StaffIdentity:
    """Verify a bearer token and return the staff identity it proves.

    Raises TokenVerificationError for anything the caller should treat as unauthenticated,
    and ProviderUnavailableError when the key set cannot be read at all.
    """
    settings = settings or get_settings()
    if not settings.auth_issuer or not settings.jwks_url:
        # Fail closed rather than accept unverified traffic because a deployment is incomplete.
        logger.error("AUTH_ISSUER is not configured; every protected request will be rejected")
        raise TokenVerificationError("the identity provider is not configured")

    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise TokenVerificationError("malformed token") from exc

    if header.get("alg") not in ALLOWED_ALGORITHMS:
        raise TokenVerificationError("unsupported signing algorithm")

    key_id = header.get("kid")
    if not key_id:
        raise TokenVerificationError("token has no key id")

    key_set = cache or _cache_for(settings)
    signing_key = (await key_set.keys()).get(key_id)
    if signing_key is None:
        signing_key = (await key_set.keys(refresh=True)).get(key_id)
    if signing_key is None:
        raise TokenVerificationError("token is signed with an unknown key")

    try:
        claims = jwt.decode(
            token,
            key=signing_key.key,
            algorithms=list(ALLOWED_ALGORITHMS),
            audience=settings.auth_audience,
            issuer=settings.auth_issuer,
            leeway=settings.auth_clock_skew_seconds,
            options={"require": list(REQUIRED_CLAIMS)},
        )
    except jwt.PyJWTError as exc:
        raise TokenVerificationError("token rejected") from exc

    # An unverified email is a claim, not an identity; providers report this as a boolean.
    if claims.get("email_verified") is not True:
        raise TokenVerificationError("email is not verified")
    email = claims.get("email")
    if not isinstance(email, str) or not email.strip():
        raise TokenVerificationError("token has no email claim")

    return StaffIdentity(email=normalize_email(email), subject=str(claims["sub"]))


def normalize_email(value: str) -> str:
    """Match the `users` check constraint: stored emails are lowercased and trimmed."""
    return value.strip().lower()
