"""consolidate canonical roles

Revision ID: 5b4fb330d7c7
Revises: d6a3f19b8c27
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "5b4fb330d7c7"
down_revision = "d6a3f19b8c27"
branch_labels = None
depends_on = None


# Legacy role -> canonical role
ROLE_MERGES = {
    "SUPER_ADMIN": "ADMIN",
    "PROGRAM_COORDINATOR": "PLACEMENT_COORDINATOR",
}

CANONICAL_ENUM_VALUES = (
    "STUDENT",
    "RECRUITER",
    "EXAMINER",
    "PLACEMENT_COORDINATOR",
    "ADMIN",
)

OLD_ENUM_VALUES = (
    "STUDENT",
    "RECRUITER",
    "EXAMINER",
    "PLACEMENT_COORDINATOR",
    "ADMIN",
    "SUPER_ADMIN",
    "PROGRAM_COORDINATOR",
)


def _check_no_assignment_conflicts(conn, source_id, target_id, source_name):
    conflict = conn.execute(
        sa.text("""
            SELECT EXISTS (
                SELECT 1
                FROM user_roles source
                JOIN user_roles target
                  ON target.user_id = source.user_id
                 AND target.role_id = :target_id
                WHERE source.role_id = :source_id
            )
        """),
        {"source_id": source_id, "target_id": target_id},
    ).scalar_one()

    if conflict:
        raise RuntimeError(
            f"Cannot merge {source_name}: a user already has both the legacy role and its canonical role."
        )

    permission_conflict = conn.execute(
        sa.text("""
            SELECT EXISTS (
                SELECT 1
                FROM role_permissions source
                JOIN role_permissions target
                  ON target.permission_id = source.permission_id
                 AND target.role_id = :target_id
                WHERE source.role_id = :source_id
            )
        """),
        {"source_id": source_id, "target_id": target_id},
    ).scalar_one()

    if permission_conflict:
        raise RuntimeError(
            f"Cannot merge {source_name}: duplicate permission mappings exist for the canonical role."
        )


def upgrade() -> None:
    if op.get_context().as_sql:
        raise RuntimeError(
            "This migration requires online execution because it performs data-dependent role consolidation."
        )

    conn = op.get_bind()

    # 1. Find legacy roles that actually need to be merged.
    legacy_roles = (
        conn.execute(
            sa.text("""
                SELECT id, name::text AS name
                FROM roles
                WHERE name::text IN (
                    'SUPER_ADMIN',
                    'PROGRAM_COORDINATOR'
                )
            """)
        )
        .mappings()
        .all()
    )

    # Only require canonical targets when corresponding legacy roles exist.
    canonical_ids = {}

    required_targets = {ROLE_MERGES[legacy["name"]] for legacy in legacy_roles}

    for role_name in required_targets:
        role_id = conn.execute(
            sa.text("""
                SELECT id
                FROM roles
                WHERE name::text = :role_name
            """),
            {"role_name": role_name},
        ).scalar_one_or_none()

        if role_id is None:
            raise RuntimeError(
                f"Cannot merge legacy roles: required canonical role {role_name} does not exist."
            )

        canonical_ids[role_name] = role_id

    # 2. Create archive tables for reversible migration.
    op.create_table(
        "_role_consolidation_roles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "_role_consolidation_user_roles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("assigned_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
    )

    op.create_table(
        "_role_consolidation_role_permissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("role_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("permission_id", postgresql.UUID(as_uuid=True), nullable=False),
    )

    # 3. Archive legacy role records.
    conn.execute(
        sa.text("""
            INSERT INTO _role_consolidation_roles
                (id, name, description, created_at, updated_at)
            SELECT
                id, name::text, description, created_at, updated_at
            FROM roles
            WHERE name::text IN (
                'SUPER_ADMIN',
                'PROGRAM_COORDINATOR'
            )
        """)
    )

    # 4. Check for conflicts before changing any assignments.

    for legacy in legacy_roles:
        target_name = ROLE_MERGES[legacy["name"]]
        target_id = canonical_ids[target_name]

        _check_no_assignment_conflicts(
            conn,
            legacy["id"],
            target_id,
            legacy["name"],
        )

    # 5. Archive the original user-role assignments.
    conn.execute(
        sa.text("""
            INSERT INTO _role_consolidation_user_roles
                (id, user_id, role_id, assigned_by, assigned_at, is_primary)
            SELECT
                ur.id,
                ur.user_id,
                ur.role_id,
                ur.assigned_by,
                ur.assigned_at,
                ur.is_primary
            FROM user_roles ur
            JOIN _role_consolidation_roles archived
              ON archived.id = ur.role_id
        """)
    )

    # 6. Archive the original permission assignments.
    conn.execute(
        sa.text("""
            INSERT INTO _role_consolidation_role_permissions
                (id, role_id, permission_id)
            SELECT
                rp.id,
                rp.role_id,
                rp.permission_id
            FROM role_permissions rp
            JOIN _role_consolidation_roles archived
              ON archived.id = rp.role_id
        """)
    )

    # 7. Move assignments to their canonical roles.
    for legacy in legacy_roles:
        target_name = ROLE_MERGES[legacy["name"]]
        target_id = canonical_ids[target_name]

        conn.execute(
            sa.text("""
                UPDATE user_roles
                SET role_id = :target_id
                WHERE role_id = :source_id
            """),
            {
                "source_id": legacy["id"],
                "target_id": target_id,
            },
        )

        conn.execute(
            sa.text("""
                UPDATE role_permissions
                SET role_id = :target_id
                WHERE role_id = :source_id
            """),
            {
                "source_id": legacy["id"],
                "target_id": target_id,
            },
        )

    # 8. Delete legacy role records after their references have moved.
    conn.execute(
        sa.text("""
            DELETE FROM roles
            WHERE name::text IN (
                'SUPER_ADMIN',
                'PROGRAM_COORDINATOR'
            )
        """)
    )

    # 9. Replace the PostgreSQL enum with the five canonical values.
    op.execute("""
        CREATE TYPE role_name_enum_new AS ENUM (
            'STUDENT',
            'RECRUITER',
            'EXAMINER',
            'PLACEMENT_COORDINATOR',
            'ADMIN'
        )
    """)

    op.execute("""
        ALTER TABLE roles
        ALTER COLUMN name TYPE role_name_enum_new
        USING name::text::role_name_enum_new
    """)

    op.execute("DROP TYPE role_name_enum")
    op.execute("ALTER TYPE role_name_enum_new RENAME TO role_name_enum")


def downgrade() -> None:
    if op.get_context().as_sql:
        raise RuntimeError(
            "This migration requires online execution because it restores data-dependent role assignments."
        )

    conn = op.get_bind()

    # 1. Restore the original seven-value enum.
    op.execute("""
        CREATE TYPE role_name_enum_old AS ENUM (
            'STUDENT',
            'RECRUITER',
            'EXAMINER',
            'PLACEMENT_COORDINATOR',
            'ADMIN',
            'SUPER_ADMIN',
            'PROGRAM_COORDINATOR'
        )
    """)

    op.execute("""
        ALTER TABLE roles
        ALTER COLUMN name TYPE role_name_enum_old
        USING name::text::role_name_enum_old
    """)

    op.execute("DROP TYPE role_name_enum")
    op.execute("ALTER TYPE role_name_enum_old RENAME TO role_name_enum")

    # 2. Restore the original legacy role records.
    conn.execute(
        sa.text("""
            INSERT INTO roles
                (id, name, description, created_at, updated_at)
            SELECT
                id,
                name::role_name_enum,
                description,
                created_at,
                updated_at
            FROM _role_consolidation_roles
            ON CONFLICT (id) DO NOTHING
        """)
    )

    # 3. Check for unique-key conflicts before restoring assignments.
    user_role_conflict = conn.execute(
        sa.text("""
            SELECT EXISTS (
                SELECT 1
                FROM _role_consolidation_user_roles archived
                JOIN user_roles current
                  ON current.user_id = archived.user_id
                 AND current.role_id = archived.role_id
                 AND current.id <> archived.id
            )
        """)
    ).scalar_one()

    if user_role_conflict:
        raise RuntimeError(
            "Cannot downgrade: restoring archived user-role assignments would violate uq_user_role."
        )

    permission_conflict = conn.execute(
        sa.text("""
            SELECT EXISTS (
                SELECT 1
                FROM _role_consolidation_role_permissions archived
                JOIN role_permissions current
                  ON current.role_id = archived.role_id
                 AND current.permission_id = archived.permission_id
                 AND current.id <> archived.id
            )
        """)
    ).scalar_one()

    if permission_conflict:
        raise RuntimeError(
            "Cannot downgrade: restoring archived permission assignments would violate uq_role_permission."
        )

    # 3. Restore original user-role records and metadata.
    conn.execute(
        sa.text("""
            INSERT INTO user_roles
                (id, user_id, role_id, assigned_by, assigned_at, is_primary)
            SELECT
                id,
                user_id,
                role_id,
                assigned_by,
                assigned_at,
                is_primary
            FROM _role_consolidation_user_roles
            ON CONFLICT (id) DO UPDATE SET
                user_id = EXCLUDED.user_id,
                role_id = EXCLUDED.role_id,
                assigned_by = EXCLUDED.assigned_by,
                assigned_at = EXCLUDED.assigned_at,
                is_primary = EXCLUDED.is_primary
        """)
    )

    # 4. Restore original role-permission records.
    conn.execute(
        sa.text("""
            INSERT INTO role_permissions
                (id, role_id, permission_id)
            SELECT
                id,
                role_id,
                permission_id
            FROM _role_consolidation_role_permissions
            ON CONFLICT (id) DO UPDATE SET
                role_id = EXCLUDED.role_id,
                permission_id = EXCLUDED.permission_id
        """)
    )

    # 5. Remove archive tables.
    op.drop_table("_role_consolidation_role_permissions")
    op.drop_table("_role_consolidation_user_roles")
    op.drop_table("_role_consolidation_roles")
