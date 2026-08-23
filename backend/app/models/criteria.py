from datetime import datetime, timezone
from typing import Any
from sqlalchemy import JSON, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class CriteriaFrameworkVersion(Base):
    """Immutable snapshot of a compiled criteria framework for one decision case.

    Frameworks are never mutated in place — any change (add/remove criterion, priority,
    weight, gate) creates a new version and supersedes the previous one. Every analysis
    run should reference the exact version_id it scored against.
    """
    __tablename__ = 'criteria_framework_versions'
    id: Mapped[int] = mapped_column(primary_key=True)
    tenant_id: Mapped[str] = mapped_column(String(80), index=True)
    case_id: Mapped[int] = mapped_column(Integer, index=True)
    version_number: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default='draft')  # draft | active | superseded
    decision_classification: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    criteria: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    weight_profile: Mapped[str] = mapped_column(String(40), default='balanced')
    rule_version: Mapped[str] = mapped_column(String(20), default='v1')
    source: Mapped[str] = mapped_column(String(20), default='compiled')  # compiled | customized
    change_reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_by: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
