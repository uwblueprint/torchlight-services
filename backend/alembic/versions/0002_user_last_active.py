"""FE-02: record the last time a staff account was seen in the app.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-05 12:00:00.000000

`/auth/session` stamps this column at most once every five minutes, so the team directory can
show Figma's "Last active" column from real activity instead of the invitation date.

Nullable on purpose: rows that existed before this column have never been seen signed in, and
an `invited` account cannot be active yet. Nothing backfills a guess.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("last_active_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "last_active_at")
