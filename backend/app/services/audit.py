from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.audit import AuditEvent as AuditEventRow


@dataclass(frozen=True)
class AuditEvent:
    actor_id: str
    action: str
    entity_type: str
    entity_id: str
    occurred_at: datetime
    summary: str


class AuditEventWriter(Protocol):
    """Persistence boundary for auditable business events.

    TODO(AUDIT-LOG-01): add immutable persistence and transaction integration.
    Event summaries must avoid secrets, receipt contents, OCR text, and excess PII.
    """

    async def record(self, event: AuditEvent) -> None:
        raise NotImplementedError("AUDIT-LOG-01: audit event persistence is not implemented")


async def record_event(
    session: AsyncSession,
    *,
    actor_user_id: Any,
    action: str,
    entity_type: str,
    entity_id: Any,
    safe_details: dict[str, Any] | None = None,
) -> AuditEventRow:
    """Append one row to `audit_events`; the caller commits it with its own change.

    AUDIT-LOG-01 owns the wider audit work (retention, querying, the read API). AUTH-01 writes
    its invite events through this helper so the change and its audit row share a transaction.
    `safe_details` must not carry tokens, passwords, or unnecessary personal information.
    """
    event = AuditEventRow(
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        safe_details=safe_details or {},
    )
    session.add(event)
    return event
