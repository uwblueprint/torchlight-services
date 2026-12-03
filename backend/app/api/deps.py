"""AUTH-01: the server-side trust boundary.

A token proves an email; the `users` row decides role and account status. Nothing in the
token can grant a role, and no route trusts a client-supplied role or user id.
"""

import logging

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    ProviderUnavailableError,
    StaffIdentity,
    TokenVerificationError,
    verify_staff_token,
)
from app.db.models.identity import User, UserRole, UserStatus
from app.db.session import get_session
from app.services.staff import find_by_email

logger = logging.getLogger(__name__)

# auto_error=False so a missing header is our 401, not the scheme's 403.
bearer_scheme = HTTPBearer(auto_error=False)


def _unauthenticated() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="A valid staff session is required.",
        headers={"WWW-Authenticate": "Bearer"},
    )


async def staff_identity(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> StaffIdentity:
    if credentials is None or not credentials.credentials.strip():
        raise _unauthenticated()
    try:
        return await verify_staff_token(credentials.credentials)
    except ProviderUnavailableError as exc:
        # Not the caller's fault, so not a 401: the key set could not be read at all.
        logger.warning("Identity provider key set unavailable: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The identity provider is unavailable. Try again.",
        ) from exc
    except TokenVerificationError as exc:
        logger.info("Rejected staff token: %s", exc)
        raise _unauthenticated() from exc


async def current_user(
    identity: StaffIdentity = Depends(staff_identity),
    session: AsyncSession = Depends(get_session),
) -> User:
    """Resolve the staff row on every request, so status changes apply immediately."""
    user = await find_by_email(session, identity.email)
    if user is None:
        # A valid token for an address with no staff row is not a staff session.
        raise _unauthenticated()
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account is {user.status}.",
        )
    return user


async def require_active_staff(user: User = Depends(current_user)) -> User:
    return user


async def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action requires an administrator account.",
        )
    return user
