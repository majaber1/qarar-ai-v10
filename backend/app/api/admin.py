from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.auth import Principal, require_platform_admin
from app.core.database import get_db
from app.models.case import DecisionCase
from app.models.platform import UsageRecord
from app.models.workspace import WorkspaceUser, Project
from app.core.config import settings

router=APIRouter(prefix='/admin',tags=['platform-admin'])

@router.get('/overview')
def overview(db:Session=Depends(get_db),principal:Principal=Depends(require_platform_admin)):
    tenants=sorted({x for x in db.scalars(select(WorkspaceUser.tenant_id).distinct()).all() if x})
    rows=[]
    for tenant in tenants:
        users=db.scalar(select(func.count()).select_from(WorkspaceUser).where(WorkspaceUser.tenant_id==tenant)) or 0
        projects=db.scalar(select(func.count()).select_from(Project).where(Project.tenant_id==tenant)) or 0
        cases=db.scalar(select(func.count()).select_from(DecisionCase).where(DecisionCase.tenant_id==tenant)) or 0
        usage=db.scalar(select(func.coalesce(func.sum(UsageRecord.cost_usd),0.0)).where(UsageRecord.tenant_id==tenant)) or 0
        rows.append({'tenant_id':tenant,'users':users,'projects':projects,'cases':cases,'ai_cost_usd':round(float(usage),6)})
    return {'platform_admin':True,'active_provider':settings.ai_provider,'tenants':rows,'totals':{'tenants':len(rows),'users':sum(x['users'] for x in rows),'projects':sum(x['projects'] for x in rows),'cases':sum(x['cases'] for x in rows),'ai_cost_usd':round(sum(x['ai_cost_usd'] for x in rows),6)}}
