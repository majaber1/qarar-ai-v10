#!/usr/bin/env python
"""Pre-traffic production migration gate (Phase 1B).

Fails loudly (non-zero exit) if the database DATABASE_URL points at is not on the
repository's alembic head. This is the exact class of drift that caused the confirmed
production bug where `decision_cases.options` was missing: a migration existed in the
repository and was reportedly run once, but the database DATABASE_URL now points at was
never brought up to date (or drifted back), and every GET of an affected case/project 500'd
until a human noticed.

Usage (run against the real production DATABASE_URL before directing traffic to a new
backend deployment):

    cd backend
    DATABASE_URL=<production-url> python scripts/predeploy_check.py

Exit code 0: database is at head, safe to proceed.
Exit code 1: database is behind head (or unreadable) - run `alembic upgrade head` first.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from alembic.config import Config
from alembic.script import ScriptDirectory
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine

from app.core.config import settings


def main() -> int:
    cfg = Config(str(Path(__file__).resolve().parent.parent / 'alembic.ini'))
    script = ScriptDirectory.from_config(cfg)
    heads = set(script.get_heads())

    engine = create_engine(settings.database_url)
    try:
        with engine.connect() as conn:
            context = MigrationContext.configure(conn)
            current = set(context.get_current_heads())
    except Exception as exc:
        print(f'PREDEPLOY CHECK FAILED: could not read migration state from the database: {exc}')
        return 1

    if current != heads:
        print('PREDEPLOY CHECK FAILED: database is not at the repository alembic head.')
        print(f'  database current revision(s): {sorted(current) or "(none - unmigrated database)"}')
        print(f'  repository head revision(s):   {sorted(heads)}')
        print('  Run: DATABASE_URL=<this database> python -m alembic upgrade head')
        return 1

    print(f'PREDEPLOY CHECK PASSED: database is at head {sorted(heads)}.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
