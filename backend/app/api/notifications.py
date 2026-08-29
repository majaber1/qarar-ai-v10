from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.auth import Principal, require_principal
from app.core.database import get_db
from app.models.platform import Notification

router = APIRouter(prefix='/notifications', tags=['notifications'])


class NotificationResponse(BaseModel):
    id: int
    event_type: str
    resource_type: str | None
    resource_id: str | None
    message_ar: str
    message_en: str
    read_at: datetime | None
    created_at: datetime
    model_config = {'from_attributes': True}


@router.get('', response_model=list[NotificationResponse])
def list_notifications(limit: int = 20, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    q = select(Notification).where(
        Notification.tenant_id == principal.tenant_id, Notification.recipient == principal.subject,
    ).order_by(Notification.created_at.desc()).limit(min(max(limit, 1), 100))
    return list(db.scalars(q).all())


@router.get('/unread-count')
def unread_count(db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    count = db.scalar(select(func.count()).select_from(Notification).where(
        Notification.tenant_id == principal.tenant_id, Notification.recipient == principal.subject,
        Notification.read_at.is_(None),
    )) or 0
    return {'unread': count}


@router.post('/{notification_id}/read', response_model=NotificationResponse)
def mark_read(notification_id: int, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    n = db.scalar(select(Notification).where(
        Notification.id == notification_id, Notification.tenant_id == principal.tenant_id,
        Notification.recipient == principal.subject,
    ))
    if not n:
        raise HTTPException(404, 'Notification not found')
    if n.read_at is None:
        n.read_at = datetime.now(timezone.utc)
        db.commit(); db.refresh(n)
    return n
