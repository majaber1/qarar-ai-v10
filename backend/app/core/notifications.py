from __future__ import annotations
import logging
from app.core.database import SessionLocal
from app.models.platform import Notification
log=logging.getLogger(__name__)


def record_notification(tenant_id: str, recipient: str, event_type: str, message_ar: str, message_en: str, *,
                          resource_type: str | None = None, resource_id: str | int | None = None) -> None:
    """Create an in-app notification row. Never raises - a notification failure must not break
    the request that triggered it (mirrors record_audit's never-raise contract)."""
    try:
        with SessionLocal() as db:
            db.add(Notification(
                tenant_id=tenant_id, recipient=recipient, event_type=event_type,
                resource_type=resource_type, resource_id=str(resource_id) if resource_id is not None else None,
                message_ar=message_ar, message_en=message_en,
            ))
            db.commit()
    except Exception:
        log.exception('Failed to persist notification tenant=%s recipient=%s event=%s',tenant_id,recipient,event_type)
