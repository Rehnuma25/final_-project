"""add manager and admin roles

Revision ID: YOUR_REVISION_ID
Revises: 567fed9a096d
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "YOUR_REVISION_ID"
down_revision: Union[str, Sequence[str], None] = "567fed9a096d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "users",
        "role",
        existing_type=sa.String(length=50),
        server_default="manager",
        nullable=False,
    )

    op.create_check_constraint(
        "ck_users_role",
        "users",
        "role IN ('manager', 'admin')",
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_users_role",
        "users",
        type_="check",
    )

    op.alter_column(
        "users",
        "role",
        existing_type=sa.String(length=50),
        server_default=None,
        nullable=False,
    )