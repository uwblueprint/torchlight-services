"""AUTH-01: administrator invitations.

An invitation is a `users` row with status `invited`, created only by an active admin. The
row is the record of intent: AUTH-02 attaches the provider account and the email transport.
The invitee never chooses a role, and a domain on the allowlist only permits the invitation.
"""

import re
import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.config import Settings, get_settings
from app.core.security import normalize_email
from app.db.models.identity import User, UserRole, UserStatus
from app.db.session import get_session
from app.services import audit, staff
from app.services.staff import approved_domain, find_by_email, find_by_id, open_assignment_count

router = APIRouter(prefix="/users", tags=["users"])

EMAIL_PATTERN = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
MAX_EMAIL_LENGTH = 254
MAX_DISPLAY_NAME = 120

DUPLICATE_EMAIL = "A staff account with this email already exists."

# The material the onboarding checklist refers to. AUDIT-LOG-01 owns the acknowledgment record
# and, with it, the authoritative name of what staff are acknowledging.
TRAINING_MATERIAL = "Privacy, receipts, and expense expectations"


def _field_error(field: str, message: str) -> HTTPException:
    # Same shape FastAPI uses for its own validation errors, so the client maps it per field.
    return HTTPException(
        status_code=422,
        detail=[{"type": "value_error", "loc": ["body", field], "msg": message}],
    )


class InvitationRequest(BaseModel):
    email: Annotated[str, Field(min_length=1, max_length=MAX_EMAIL_LENGTH)]
    display_name: Annotated[str, Field(min_length=1, max_length=MAX_DISPLAY_NAME)]
    role: UserRole

    @field_validator("email")
    @classmethod
    def normalize(cls, value: str) -> str:
        email = normalize_email(value)
        if not EMAIL_PATTERN.fullmatch(email):
            raise ValueError("Enter an email address like name@torchlight.example.")
        return email

    @field_validator("display_name")
    @classmethod
    def trim(cls, value: str) -> str:
        name = " ".join(value.split())
        if not name:
            raise ValueError("Enter the team member's full name.")
        return name


class StaffMemberResponse(BaseModel):
    """The `OnboardingUser` shape FE-02 consumes, for the fields AUTH-01 owns."""

    id: uuid.UUID
    display_name: str
    email: str
    role: str
    status: str
    invited_at: datetime
    open_assignment_count: int
    training_acknowledgement: None  # AUDIT-LOG-01 owns the record behind this field.


class OnboardingUserList(BaseModel):
    """`ListResponse` as the frontend parses it; there is no paging for a few dozen staff yet."""

    items: list[StaffMemberResponse]
    total: int
    next_cursor: str | None = None


class OnboardingOverviewResponse(BaseModel):
    """The `OnboardingOverview` shape FE-02 renders the team directory from."""

    users: OnboardingUserList
    approved_email_domains: list[str]
    training_material: str
    resend_available: bool


async def _response(session: AsyncSession, user: User) -> StaffMemberResponse:
    return StaffMemberResponse(
        id=user.id,
        display_name=user.display_name,
        email=user.email,
        role=user.role,
        status=user.status,
        # The row is created when the invitation is recorded, so this is the invite time.
        invited_at=user.created_at,
        open_assignment_count=await open_assignment_count(session, user.id),
        training_acknowledgement=None,
    )


@router.get("/onboarding", response_model=OnboardingOverviewResponse)
async def read_onboarding_overview(
    _: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> OnboardingOverviewResponse:
    """API-01: the team directory, replacing the fixture FE-01 invented for it.

    Admin-only: the directory exposes every staff email, role, and account status. Ordering is
    by display name with the id as a tiebreak, and the client filters and sorts from there.
    """
    entries = await staff.directory(session)
    items = [
        StaffMemberResponse(
            id=entry.user.id,
            display_name=entry.user.display_name,
            email=entry.user.email,
            role=entry.user.role,
            status=entry.user.status,
            invited_at=entry.user.created_at,
            open_assignment_count=entry.open_assignment_count,
            training_acknowledgement=None,
        )
        for entry in entries
    ]
    return OnboardingOverviewResponse(
        users=OnboardingUserList(items=items, total=len(items)),
        approved_email_domains=list(settings.approved_staff_domains),
        training_material=TRAINING_MATERIAL,
        # AUTH-02 turns this on: until an invitation can actually be delivered, offering
        # "resend" would promise an email this API does not send.
        resend_available=False,
    )


@router.post(
    "/invitations",
    status_code=status.HTTP_201_CREATED,
    response_model=StaffMemberResponse,
)
async def create_invitation(
    payload: InvitationRequest,
    admin: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> StaffMemberResponse:
    """Record an invitation for an approved-domain address.

    Delivery is AUTH-02: this endpoint stores the `invited` row and its audit event and does
    not claim an email was sent.
    """
    approved_domains = settings.approved_staff_domains
    if not approved_domains:
        raise _field_error("email", "No approved staff email domains are configured yet.")
    if not approved_domain(payload.email, approved_domains):
        raise _field_error(
            "email", f"Use an approved work email domain: {', '.join(approved_domains)}."
        )

    if await find_by_email(session, payload.email) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=DUPLICATE_EMAIL)

    user = User(
        display_name=payload.display_name,
        email=payload.email,
        role=payload.role.value,
        status=UserStatus.INVITED.value,
        deactivated_at=None,
    )
    session.add(user)
    try:
        await session.flush()
    except IntegrityError as exc:
        # The unique index is the real guard; the check above only produces a nicer message.
        await session.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=DUPLICATE_EMAIL) from exc

    await audit.record_event(
        session,
        actor_user_id=admin.id,
        action="staff.invitation_recorded",
        entity_type="user",
        entity_id=user.id,
        safe_details={"role": user.role},
    )
    await session.commit()
    await session.refresh(user)
    return await _response(session, user)


@router.post("/{user_id}/invitations/resend", response_model=StaffMemberResponse)
async def resend_invitation(
    user_id: uuid.UUID,
    admin: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> StaffMemberResponse:
    """Re-issue an invitation that is still pending.

    AUTH-02 turns this into an actual provider send; until then it records the admin's
    retry and refreshes the row so the account can be re-issued once delivery exists.
    """
    user = await find_by_id(session, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No staff account with that id.",
        )
    if user.status != UserStatus.INVITED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This account is {user.status}; only an invited account can be re-issued.",
        )

    await audit.record_event(
        session,
        actor_user_id=admin.id,
        action="staff.invitation_reissued",
        entity_type="user",
        entity_id=user.id,
        safe_details={"role": user.role},
    )
    await session.commit()
    return await _response(session, user)


@router.post("/{user_id}/training-acknowledgements")
async def record_training_acknowledgement(
    user_id: uuid.UUID,
    _: User = Depends(require_admin),
) -> None:
    """TODO(AUDIT-LOG-01): record who acknowledged which material, as an audit event."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="AUDIT-LOG-01: training acknowledgment recording is not implemented",
    )
