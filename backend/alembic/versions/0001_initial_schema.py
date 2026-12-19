"""Initial Pano PostGIS schema, triggers, indexes, and Lusaka seed configuration.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-19
"""
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _split_sql_statements(sql: str) -> list[str]:
    """Split PostgreSQL DDL/seed script into individual statements while respecting
    single-quoted strings, -- line comments, and $$ dollar-quoted PL/pgSQL bodies."""
    statements: list[str] = []
    buf: list[str] = []
    in_single_quote = False
    in_dollar_quote = False
    in_line_comment = False
    i = 0
    n = len(sql)

    while i < n:
        ch = sql[i]

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
                buf.append(ch)
            i += 1
            continue

        if not in_single_quote and not in_dollar_quote and ch == "-" and i + 1 < n and sql[i + 1] == "-":
            in_line_comment = True
            i += 2
            continue

        if not in_single_quote and ch == "$" and i + 1 < n and sql[i + 1] == "$":
            in_dollar_quote = not in_dollar_quote
            buf.append("$$")
            i += 2
            continue

        if not in_dollar_quote and ch == "'":
            buf.append(ch)
            if in_single_quote and i + 1 < n and sql[i + 1] == "'":
                buf.append("'")
                i += 2
                continue
            in_single_quote = not in_single_quote
            i += 1
            continue

        if ch == ";" and not in_single_quote and not in_dollar_quote:
            stmt = "".join(buf).strip()
            if stmt:
                statements.append(stmt)
            buf = []
            i += 1
            continue

        buf.append(ch)
        i += 1

    tail = "".join(buf).strip()
    if tail:
        statements.append(tail)
    return statements


def upgrade() -> None:
    alembic_schema = Path(__file__).resolve().parents[1] / "schema.sql"
    docs_schema = Path(__file__).resolve().parents[3] / "docs" / "schema.sql"
    schema_file = docs_schema if docs_schema.exists() else alembic_schema
    if not schema_file.exists():
        raise RuntimeError(f"Expected canonical DDL at {alembic_schema} or {docs_schema}")

    conn = op.get_bind()
    sql_text = schema_file.read_text(encoding="utf-8")
    for statement in _split_sql_statements(sql_text):
        conn.exec_driver_sql(statement)


def downgrade() -> None:
    drop_order = [
        "DROP TRIGGER IF EXISTS trg_wishes_snap_location ON wishes",
        "DROP TRIGGER IF EXISTS trg_event_tags_search ON event_tags",
        "DROP TRIGGER IF EXISTS trg_events_search_vector ON events",
        "DROP FUNCTION IF EXISTS fn_snap_wish_location()",
        "DROP FUNCTION IF EXISTS fn_event_tags_refresh_search()",
        "DROP FUNCTION IF EXISTS fn_events_search_vector_update()",
        "DROP TABLE IF EXISTS search_logs CASCADE",
        "DROP TABLE IF EXISTS push_subscriptions CASCADE",
        "DROP TABLE IF EXISTS notifications CASCADE",
        "DROP TABLE IF EXISTS rate_limit_buckets CASCADE",
        "DROP TABLE IF EXISTS blocks CASCADE",
        "DROP TABLE IF EXISTS reports CASCADE",
        "DROP TABLE IF EXISTS wish_supports CASCADE",
        "DROP TABLE IF EXISTS wish_tags CASCADE",
        "ALTER TABLE IF EXISTS events DROP CONSTRAINT IF EXISTS fk_events_source_wish",
        "DROP TABLE IF EXISTS wishes CASCADE",
        "DROP TABLE IF EXISTS follows CASCADE",
        "DROP TABLE IF EXISTS saved_events CASCADE",
        "DROP TABLE IF EXISTS event_rsvps CASCADE",
        "DROP TABLE IF EXISTS event_tags CASCADE",
        "DROP TABLE IF EXISTS events CASCADE",
        "DROP TABLE IF EXISTS venues CASCADE",
        "DROP TABLE IF EXISTS media_assets CASCADE",
        "DROP TABLE IF EXISTS auth_otp_codes CASCADE",
        "DROP TABLE IF EXISTS auth_sessions CASCADE",
        "ALTER TABLE IF EXISTS tags DROP CONSTRAINT IF EXISTS fk_tags_suggested_by",
        "DROP TABLE IF EXISTS users CASCADE",
        "DROP TABLE IF EXISTS areas CASCADE",
        "DROP TABLE IF EXISTS tags CASCADE",
        "DROP TABLE IF EXISTS niches CASCADE",
    ]
    for stmt in drop_order:
        op.execute(sa.text(stmt))
