import json
import logging
import queue
import re
import threading
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from app.core.audit import record_audit
from app.core.notifications import record_notification
log = logging.getLogger(__name__)
from app.core.auth import Principal, current_principal, require_principal, require_roles
from app.core.database import get_db, SessionLocal
from app.core.ratelimit import check_ai_rate_limit, check_budget
from app.models.case import DecisionAction, DecisionCase, DecisionOutcome, OutcomeContract, OutcomeMeasurement
from app.models.fabric import KnowledgeSource
from app.models.security import DecisionApproval
from app.models.workspace import Project, ProjectMember
from app.schemas.case import (
    CaseCreate, CaseResponse, CaseTransitionRequest, CaseUpdate,
    ApprovalRequest, ScoreOverrideRequest
)
from app.services.advisor import analyze_case
from app.services.clarification import classify_missing_information
from app.services.contracts import CaseInput
from app.services.fabric import ingest_source
from app.services.orchestrator import orchestrator
from app.services.tools.scoring import (
    normalize_criteria, normalize_weights, sensitivity_analysis,
    score_options, compose_confidence, DECISION_TEMPLATES, SCENARIO_PRESETS
)
from app.models.criteria import CriteriaFrameworkVersion
from app.services import criteria_intelligence as ci
from app.services import option_intelligence as oi

class ClarificationAnswers(BaseModel):
    answers: dict[str, str]

class SensitivityRequest(BaseModel):
    weight_changes:dict[str,float]={}
    score_changes:dict[str,dict[str,float]]={}

class ActionCreate(BaseModel):
    title:str
    description:str|None=None
    owner:str
    status:str='not_started'
    priority:str='medium'
    due_date:date|None=None
    dependency_id:int|None=None
    source_reference:str|None=None
    notes:str|None=None

class ActionUpdate(BaseModel):
    title:str|None=None;description:str|None=None;owner:str|None=None;status:str|None=None
    priority:str|None=None;due_date:date|None=None;dependency_id:int|None=None;notes:str|None=None

class CompileFrameworkRequest(BaseModel):
    profile: str = 'balanced'
    max_criteria: int = 7
    decision_type_override: str | None = None

class CustomizeFrameworkRequest(BaseModel):
    criteria: list[dict]
    reason: str = Field(min_length=3, max_length=500)
    weight_profile: str = 'balanced'

class DetectOptionsRequest(BaseModel):
    use_ai: bool = True

class OutcomeCreate(BaseModel):
    result:str
    expected_result:str
    actual_result:str
    lessons_learned:str|None=None
    corrective_action:str|None=None
    next_review_date:date|None=None

class OutcomeContractInput(BaseModel):
    outcome_name:str=Field(min_length=3,max_length=250)
    metric_name:str=Field(min_length=2,max_length=160)
    baseline_value:float|None=None
    target_value:float|None=None
    unit:str='unit'
    owner:str=Field(min_length=2,max_length=200)
    review_cadence:str='monthly'

class OutcomeMeasurementInput(BaseModel):
    value:float
    note:str|None=None
    measured_at:datetime|None=None

router = APIRouter(prefix='/cases', tags=['cases'])


def _case_for_tenant(db: Session, case_id: int, tenant_id: str, principal: Principal | None = None) -> DecisionCase | None:
    case = db.scalar(select(DecisionCase).where(DecisionCase.id == case_id, DecisionCase.tenant_id == tenant_id))
    if principal is None:
        try:
            principal = current_principal()
        except RuntimeError:
            pass
    if not case or principal is None or case.project_id is None:
        return case
    members = list(db.scalars(select(ProjectMember).where(
        ProjectMember.project_id == case.project_id, ProjectMember.tenant_id == tenant_id)).all())
    if not members:
        return case  # backwards-compatible legacy projects
    try:
        user_id = int(principal.subject.split(':', 1)[1])
    except (ValueError, IndexError):
        return None
    membership = next((m for m in members if m.user_id == user_id), None)
    return case if membership and membership.access in {'owner', 'editor', 'viewer', 'approver'} else None


def _notify_case_event(db: Session, case: DecisionCase, event_type: str, message_ar: str, message_en: str) -> None:
    """Minimum-viable notification fan-out: always notify the case author, and additionally
    notify project-level approvers (ProjectMember.access == 'approver') when the case belongs
    to a project. Never raises - notification delivery must not break the request."""
    recipients = {case.created_by}
    if case.project_id is not None:
        try:
            members = db.scalars(select(ProjectMember).where(
                ProjectMember.project_id == case.project_id, ProjectMember.tenant_id == case.tenant_id,
                ProjectMember.access == 'approver',
            )).all()
            recipients.update(f'user:{m.user_id}' for m in members)
        except Exception:
            pass
    for recipient in recipients:
        record_notification(case.tenant_id, recipient, event_type, message_ar, message_en,
                             resource_type='case', resource_id=case.id)


@router.get('/templates')
def get_templates():
    return DECISION_TEMPLATES


@router.get('/scenarios/presets')
def get_scenario_presets():
    return SCENARIO_PRESETS


@router.get('/follow-up/summary')
def follow_up_summary(db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    actions = list(db.scalars(select(DecisionAction).where(DecisionAction.tenant_id == principal.tenant_id)).all())
    today = date.today()
    return {
        'open_actions': sum(x.status not in {'completed', 'cancelled'} for x in actions),
        'overdue_actions': sum(
            bool(x.due_date and x.due_date < today and x.status not in {'completed', 'cancelled'}) for x in actions
        ),
        'completed_actions': sum(x.status == 'completed' for x in actions),
    }


@router.post('', response_model=CaseResponse, status_code=201)
def create_case(p: CaseCreate, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    if p.project_id is not None and not db.scalar(select(Project).where(Project.id == p.project_id, Project.tenant_id == principal.tenant_id)):
        raise HTTPException(404, 'Project not found')
    values = p.model_dump()
    if values.get('scoring_weights') is not None:
        try:
            values['scoring_weights'] = normalize_weights(values['scoring_weights'])
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    if values.get('scoring_criteria') is not None:
        try: values['scoring_criteria']=normalize_criteria(values['scoring_criteria'])
        except ValueError as exc: raise HTTPException(422,str(exc)) from exc
    if values.get('scoring_criteria') is None: values['scoring_criteria']=normalize_criteria(None,values.get('scoring_weights'))
    x = DecisionCase(tenant_id=principal.tenant_id, created_by=principal.subject, status='draft', **values)
    db.add(x); db.commit(); db.refresh(x)
    record_audit(principal.tenant_id, principal.subject, 'case_created', auth_type=principal.auth_type,
                 resource_type='case', resource_id=x.id, metadata={'title': x.title, 'project_id': x.project_id})
    return x


@router.get('', response_model=list[CaseResponse])
def list_cases(db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    q = select(DecisionCase).where(DecisionCase.tenant_id == principal.tenant_id).order_by(DecisionCase.created_at.desc())
    return [case for case in db.scalars(q).all() if _case_for_tenant(db, case.id, principal.tenant_id, principal)]


@router.get('/{case_id}', response_model=CaseResponse)
def get_case(case_id: int, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    x = _case_for_tenant(db, case_id, principal.tenant_id, principal)
    if not x:
        raise HTTPException(404, 'Case not found')
    return x


@router.patch('/{case_id}', response_model=CaseResponse)
def update_case(case_id: int, payload: CaseUpdate, db: Session = Depends(get_db),
                principal: Principal = Depends(require_roles('project_manager', 'developer'))):
    case = _case_for_tenant(db, case_id, principal.tenant_id)
    if not case:
        raise HTTPException(404, 'Case not found')
    if case.status in {'approved', 'archived'}:
        raise HTTPException(409, 'Approved or archived cases must be reopened before editing')
    values = payload.model_dump(exclude_unset=True)
    if 'project_id' in values and values['project_id'] is not None and not db.scalar(
        select(Project).where(Project.id == values['project_id'], Project.tenant_id == principal.tenant_id)
    ):
        raise HTTPException(404, 'Project not found')
    if values.get('scoring_weights') is not None:
        try:
            values['scoring_weights'] = normalize_weights(values['scoring_weights'])
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    if values.get('scoring_criteria') is not None:
        try: values['scoring_criteria']=normalize_criteria(values['scoring_criteria'])
        except ValueError as exc: raise HTTPException(422,str(exc)) from exc
    for field, value in values.items():
        setattr(case, field, value)
    db.commit(); db.refresh(case)
    record_audit(principal.tenant_id, principal.subject, 'case_updated', auth_type=principal.auth_type,
                 resource_type='case', resource_id=case.id, metadata={'fields': sorted(values)})
    return case


@router.post('/{case_id}/transition', response_model=CaseResponse)
def transition_case(case_id: int, payload: CaseTransitionRequest, db: Session = Depends(get_db),
                    principal: Principal = Depends(require_roles('project_manager', 'developer', 'executive'))):
    case = _case_for_tenant(db, case_id, principal.tenant_id)
    if not case:
        raise HTTPException(404, 'Case not found')
    target_status='reopened' if payload.status=='open' else payload.status
    if target_status in {'approved','rejected'} and 'executive' not in principal.roles:
        raise HTTPException(403, 'Only an executive can approve or reject a recommendation')
    allowed = {
        'open': {'ready_for_analysis','deferred','archived'}, 'draft': {'ready_for_analysis','deferred','archived'},
        'needs_clarification': {'needs_information','ready_for_analysis','deferred','archived'},
        'needs_information': {'ready_for_analysis','deferred','archived'},
        'ready_for_analysis': {'analyzing','deferred','archived'}, 'analyzing': {'recommendation_ready','needs_information'},
        'recommendation_ready': {'pending_approval','rejected','deferred','archived'},
        'pending_approval': {'approved','rejected','deferred','archived'},
        'approved': {'reopened','archived'}, 'rejected': {'reopened','archived'},
        'deferred': {'reopened','archived'}, 'reopened': {'ready_for_analysis','deferred','archived'},
        'archived': {'reopened'},
    }
    if target_status not in allowed.get(case.status, set()):
        raise HTTPException(409, f'Cannot transition case from {case.status} to {target_status}')
    previous = case.status
    case.status = target_status
    if target_status == 'reopened':
        case.approved_option = None
        case.decision_owner = None
        case.due_date = None
    db.commit(); db.refresh(case)
    record_audit(principal.tenant_id, principal.subject, 'case_status_changed', auth_type=principal.auth_type,
                 resource_type='case', resource_id=case.id,
                 metadata={'from': previous, 'to': target_status, 'reason': payload.reason})
    if target_status == 'pending_approval':
        _notify_case_event(db, case, 'case_sent_for_approval',
                            f'الحالة "{case.title}" أُرسلت للاعتماد.', f'Case "{case.title}" was sent for approval.')
    elif target_status == 'rejected':
        _notify_case_event(db, case, 'case_returned',
                            f'أُعيدت الحالة "{case.title}" للمزيد من المعلومات. السبب: {payload.reason}',
                            f'Case "{case.title}" was returned. Reason: {payload.reason}')
    return case


_ANALYZABLE_STATUSES = {'draft','open','reopened','ready_for_analysis','needs_information','needs_clarification','recommendation_ready'}


@router.post('/{case_id}/analyze', response_model=CaseResponse)
def analyze(case_id: int, db: Session = Depends(get_db), principal: Principal = Depends(require_roles('project_manager','developer'))):
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    if x.status not in _ANALYZABLE_STATUSES:
        raise HTTPException(409,'Case must be reopened before analysis')
    ok, reason = check_budget(principal.tenant_id)
    if not ok:
        raise HTTPException(429, reason)
    ok, reason = check_ai_rate_limit(principal.subject)
    if not ok:
        raise HTTPException(429, reason)
    # Atomic compare-and-set: closes the race window where two near-simultaneous requests
    # both read status='recommendation_ready' before either commit lands and both kick off
    # duplicate (paid) LLM work.
    locked = db.execute(update(DecisionCase).where(
        DecisionCase.id == x.id, DecisionCase.status.in_(_ANALYZABLE_STATUSES),
    ).values(status='analyzing')).rowcount
    db.commit()
    if not locked:
        raise HTTPException(409, 'Analysis already in progress for this case')
    db.refresh(x)
    r = analyze_case(x.id, x.title, x.description, x.urgency, x.category, x.language, principal.tenant_id, x.scoring_weights, x.scoring_criteria, options=x.options)
    x.selected_agents=r['selected_agents']; x.skipped_agents=r['skipped_agents']; x.agent_results=r['agent_results']
    x.analysis=r['analysis']; x.audit_log=r['audit_log']; x.analysis_source=r['analysis_source'];x.calculation_metadata=(r['analysis'] or {}).get('calculation_metadata')
    x.options = r.get('options')
    x.score_provenance = r.get('score_provenance')

    # Intelligent clarification gate: only surface it the FIRST time (once the PM has answered,
    # x.clarification_answers is set and we don't re-block on the same unresolved unknowns forever).
    unknowns = (r['analysis'] or {}).get('unknowns') or []
    if unknowns and not x.clarification_answers:
        gate = classify_missing_information(unknowns, principal.tenant_id, x.id)
        if gate['top_questions']:
            x.pending_clarifications = [str(q) for q in gate['top_questions']]
            x.status = 'needs_clarification'
        else:
            x.status = 'recommendation_ready'
    else:
        x.status = 'recommendation_ready'

    db.commit(); db.refresh(x)
    record_audit(principal.tenant_id, principal.subject, 'case_analyzed', auth_type=principal.auth_type,
                 resource_type='case', resource_id=x.id,
                 metadata={'selected_agents': r['selected_agents'], 'analysis_source': r['analysis_source'], 'status': x.status})
    record_notification(principal.tenant_id, x.created_by, 'case_analysis_complete',
                         f'اكتمل تحليل الحالة "{x.title}".', f'Analysis for case "{x.title}" is complete.',
                         resource_type='case', resource_id=x.id)
    return x


@router.post('/{case_id}/clarify', response_model=CaseResponse)
def clarify(case_id: int, req: ClarificationAnswers, db: Session = Depends(get_db),
            principal: Principal = Depends(require_roles('project_manager', 'developer'))):
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    if not req.answers:
        raise HTTPException(400, 'At least one answer is required')
    x.clarification_answers = {**(x.clarification_answers or {}), **req.answers}
    x.pending_clarifications = None
    x.status = 'ready_for_analysis'
    db.commit()

    # Answers become organizational evidence (Trust B) so the next analysis run can see them.
    # Best-effort: the clarification itself already succeeded and committed above, so a storage
    # failure here (e.g. object storage misconfigured) must not turn a successful clarification
    # into a misleading 500 to the caller.
    try:
        note = '\n'.join(f'{q}\n{a}' for q, a in req.answers.items())
        from app.services.object_storage import storage
        key = storage().put(f'clarification-{case_id}.txt', note.encode('utf-8'))
        src = KnowledgeSource(tenant_id=principal.tenant_id, case_id=case_id, source_type='clarification',
                              title=f'PM clarification for case {case_id}', source_ref='clarification-gate',
                              object_key=key, trust_level='B', status='queued')
        db.add(src); db.commit(); db.refresh(src)
        ingest_source(src.id)
    except Exception:
        db.rollback()
        log.exception('Failed to persist clarification answers as knowledge fabric evidence for case %s', case_id)

    db.refresh(x)
    record_audit(principal.tenant_id, principal.subject, 'case_clarified', auth_type=principal.auth_type,
                 resource_type='case', resource_id=x.id, metadata={'questions_answered': list(req.answers.keys())})
    return x


@router.post('/{case_id}/analyze-stream')
def analyze_stream(case_id: int, principal: Principal = Depends(require_roles('project_manager','developer'))):
    tenant_id = principal.tenant_id
    with SessionLocal() as db:
        x = _case_for_tenant(db, case_id, tenant_id)
        if not x:
            raise HTTPException(404, 'Case not found')
        if x.status not in _ANALYZABLE_STATUSES:
            raise HTTPException(409, 'Case must be reopened before analysis')
        ok, reason = check_budget(tenant_id)
        if not ok:
            raise HTTPException(429, reason)
        ok, reason = check_ai_rate_limit(principal.subject)
        if not ok:
            raise HTTPException(429, reason)
        locked = db.execute(update(DecisionCase).where(
            DecisionCase.id == x.id, DecisionCase.status.in_(_ANALYZABLE_STATUSES),
        ).values(status='analyzing')).rowcount
        db.commit()
        if not locked:
            raise HTTPException(409, 'Analysis already in progress for this case')
        db.refresh(x)
        case = CaseInput(x.id, x.title, x.description, x.urgency, x.category, x.language, tenant_id,
                         scoring_weights=x.scoring_weights, scoring_criteria=x.scoring_criteria, options=x.options)

    events: queue.Queue = queue.Queue()
    done = object()

    def emit(event: dict):
        events.put(event)

    def worker():
        try:
            result = orchestrator.analyze(case, event_callback=emit)
            with SessionLocal() as db:
                target = _case_for_tenant(db, case_id, tenant_id)
                if target:
                    target.selected_agents=result['selected_agents']; target.skipped_agents=result['skipped_agents']
                    target.agent_results=result['agent_results']; target.analysis=result['analysis']; target.audit_log=result['audit_log']
                    target.analysis_source=result['analysis_source'];target.calculation_metadata=(result['analysis'] or {}).get('calculation_metadata')
                    target.options = result.get('options')
                    target.score_provenance = result.get('score_provenance')
                    unknowns=(result['analysis'] or {}).get('unknowns') or []
                    gate=classify_missing_information(unknowns,tenant_id,target.id) if unknowns and not target.clarification_answers else {'top_questions':[]}
                    target.pending_clarifications=[str(q) for q in gate['top_questions']] or None
                    target.status='needs_clarification' if gate['top_questions'] else 'recommendation_ready'
                    db.commit()
                    record_audit(tenant_id, principal.subject, 'case_analyzed_stream', auth_type=principal.auth_type,
                                 resource_type='case', resource_id=target.id, metadata={'status':target.status})
                    record_notification(tenant_id, target.created_by, 'case_analysis_complete',
                                         f'اكتمل تحليل الحالة "{target.title}".', f'Analysis for case "{target.title}" is complete.',
                                         resource_type='case', resource_id=target.id)
        except Exception as exc:
            emit({'type':'fatal_error','message':str(exc)})
        finally:
            events.put(done)

    threading.Thread(target=worker, daemon=True).start()

    def stream():
        while True:
            item = events.get()
            if item is done:
                break
            yield json.dumps(item, ensure_ascii=False) + '\n'

    return StreamingResponse(
        stream(),
        media_type='application/x-ndjson',
        headers={'Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'},
    )


@router.post('/{case_id}/override', response_model=CaseResponse)
def override_score(case_id: int, payload: ScoreOverrideRequest, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_roles('project_manager', 'developer', 'executive'))):
    case = _case_for_tenant(db, case_id, principal.tenant_id)
    if not case:
        raise HTTPException(404, 'Case not found')
    if not case.analysis:
        raise HTTPException(400, 'Case must be analyzed before overriding scores')
    
    options = case.analysis.get('options') or []
    target_opt = next((o for o in options if str(o.get('id')) == str(payload.option_id)), None)
    if not target_opt:
        raise HTTPException(404, f"Option '{payload.option_id}' not found in case analysis")
    
    criteria = case.scoring_criteria or []
    target_crit = next((c for c in criteria if c.get('key') == payload.criterion_key), None)
    if not target_crit:
        raise HTTPException(404, f"Criterion '{payload.criterion_key}' not found in scoring criteria")
    
    now_iso = datetime.now(timezone.utc).isoformat()
    prev_raw = (target_opt.get('criterion_scores') or {}).get(payload.criterion_key)
    override_entry = {
        'option_id': payload.option_id,
        'criterion_key': payload.criterion_key,
        'criterion_name': target_crit.get('name', payload.criterion_key),
        'previous_score': prev_raw,
        'new_score': payload.new_score,
        'reason': payload.reason,
        'actor': principal.subject,
        'timestamp': now_iso,
    }
    
    existing_overrides = list(case.override_history or [])
    existing_overrides = [o for o in existing_overrides if not (str(o.get('option_id')) == str(payload.option_id) and o.get('criterion_key') == payload.criterion_key)]
    existing_overrides.append(override_entry)
    case.override_history = existing_overrides
    
    base_options = case.options or [
        {'id': o.get('id'), 'title': o.get('title'), 'description': o.get('description'), 'benefits': o.get('benefits'), 'risks': o.get('risks'), 'conditions': o.get('conditions'), 'criterion_scores': o.get('criterion_scores', {})}
        for o in options
    ]
    recalculated_options = score_options(base_options, criteria=criteria, overrides=existing_overrides)
    
    provenance_map = dict(case.score_provenance or {})
    for opt in recalculated_options:
        opt_id = opt.get('id')
        for prov_key, cell_prov in (opt.get('criterion_provenance') or {}).items():
            provenance_map[f"{opt_id}:{prov_key}"] = cell_prov
            
    case.score_provenance = provenance_map
    case.options = recalculated_options
    
    new_sensitivity = sensitivity_analysis(recalculated_options, criteria)
    
    prev_leader = (case.analysis.get('executive') or {}).get('recommended_option_id')
    new_leader = recalculated_options[0].get('id') if (recalculated_options and recalculated_options[0].get('score_valid') and not recalculated_options[0].get('is_disqualified')) else prev_leader
    leader_changed = (prev_leader != new_leader)
    
    evidence_sources = case.analysis.get('evidence_sources') or []
    facts = case.analysis.get('facts') or []
    unknowns = case.analysis.get('unknowns') or []
    det_conf, conf_breakdown = compose_confidence(
        {'facts': facts, 'missing_information': unknowns, 'sources': evidence_sources},
        recalculated_options,
        clarifications=unknowns,
        sensitivity=new_sensitivity,
    )
    
    from sqlalchemy.orm.attributes import flag_modified
    
    updated_analysis = dict(case.analysis or {})
    exec_block = dict(updated_analysis.get('executive') or {})
    exec_block['recommended_option_id'] = new_leader
    exec_block['confidence'] = det_conf
    exec_block['confidence_breakdown'] = conf_breakdown
    
    if leader_changed:
        exec_block['recommendation_stale'] = True
        exec_block['stale_reason'] = f"تم تعديل الدرجة بواسطة {principal.subject} مما غيّر التوصية من الخيار '{prev_leader}' إلى الخيار '{new_leader}'."
        if case.status == 'approved' and case.approved_option != new_leader:
            case.status = 'recommendation_ready'
            case.approved_option = None

    updated_analysis['executive'] = exec_block
    updated_analysis['options'] = recalculated_options
    updated_analysis['score_provenance'] = provenance_map
    updated_analysis['sensitivity'] = new_sensitivity
    updated_analysis['scenarios'] = new_sensitivity.get('presets', [])
    
    case.analysis = updated_analysis
    case.options = recalculated_options
    case.score_provenance = provenance_map
    case.override_history = existing_overrides
    
    flag_modified(case, 'analysis')
    flag_modified(case, 'options')
    flag_modified(case, 'score_provenance')
    flag_modified(case, 'override_history')
            
    db.commit()
    db.refresh(case)
    
    record_audit(principal.tenant_id, principal.subject, 'score_overridden', auth_type=principal.auth_type,
                 resource_type='case', resource_id=case.id,
                 metadata={'option_id': payload.option_id, 'criterion_key': payload.criterion_key, 'new_score': payload.new_score, 'reason': payload.reason})
    return case


@router.get('/{case_id}/provenance/{option_id}/{criterion_key}')
def get_score_provenance(case_id: int, option_id: str, criterion_key: str, db: Session = Depends(get_db),
                         principal: Principal = Depends(require_principal)):
    case = _case_for_tenant(db, case_id, principal.tenant_id)
    if not case or not case.analysis:
        raise HTTPException(404, 'Analyzed case not found')
    prov_map = case.score_provenance or case.analysis.get('score_provenance') or {}
    cell_key = f"{option_id}:{criterion_key}"
    if cell_key in prov_map:
        return prov_map[cell_key]
    options = case.analysis.get('options') or []
    target_opt = next((o for o in options if str(o.get('id')) == str(option_id)), None)
    if target_opt:
        prov = (target_opt.get('criterion_provenance') or {}).get(criterion_key)
        if prov:
            return prov
    raise HTTPException(404, f"Provenance for option '{option_id}' criterion '{criterion_key}' not found")



def _framework_dict(v: CriteriaFrameworkVersion) -> dict:
    return {'id': v.id, 'case_id': v.case_id, 'version_number': v.version_number, 'status': v.status,
            'decision_classification': v.decision_classification, 'criteria': v.criteria,
            'weight_profile': v.weight_profile, 'rule_version': v.rule_version, 'source': v.source,
            'change_reason': v.change_reason, 'created_by': v.created_by, 'created_at': v.created_at,
            'validation': ci.validate_framework(v.criteria)}


@router.post('/{case_id}/classify')
def classify_case_decision(case_id: int, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    """Rule-based decision classification (§10) — deterministic, never a free-form LLM guess."""
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    return ci.classify_decision(x.title, x.description)


@router.get('/meta/decision-types')
def list_decision_types(principal: Principal = Depends(require_principal)):
    """§10 — lets the UI offer a manual correction list for the classified decision type."""
    return [{'key': k, 'name_ar': v['name_ar'], 'name_en': v['name_en']} for k, v in ci.DECISION_TYPES.items()]


@router.get('/{case_id}/criteria/versions')
def list_framework_versions(case_id: int, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    if not _case_for_tenant(db, case_id, principal.tenant_id):
        raise HTTPException(404, 'Case not found')
    q = select(CriteriaFrameworkVersion).where(CriteriaFrameworkVersion.case_id == case_id,
                                                CriteriaFrameworkVersion.tenant_id == principal.tenant_id
                                                ).order_by(CriteriaFrameworkVersion.version_number.desc())
    return [_framework_dict(v) for v in db.scalars(q).all()]


@router.post('/{case_id}/criteria/compile', status_code=201)
def compile_criteria_framework(case_id: int, payload: CompileFrameworkRequest, db: Session = Depends(get_db),
                                principal: Principal = Depends(require_roles('project_manager', 'developer'))):
    """§8-9 — governed Criteria Compiler. No LLM call in this path: classification and
    catalog selection are rule-based; only the deterministic priority->weight rules
    (§14, versioned) turn tiers into percentages."""
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    classification = ci.classify_decision(x.title, x.description)
    if payload.decision_type_override and payload.decision_type_override in ci.DECISION_TYPES:
        override_meta = ci.DECISION_TYPES[payload.decision_type_override]
        classification = {
            **classification,
            'decision_type': payload.decision_type_override,
            'decision_type_label_ar': override_meta['name_ar'],
            'decision_type_label_en': override_meta['name_en'],
            'type_confidence': 'user_corrected',
        }
    compiled = ci.compile_framework(classification, max_criteria=payload.max_criteria)
    weighted = ci.priorities_to_weights(compiled, profile=payload.profile)
    next_version = (db.scalar(select(CriteriaFrameworkVersion.version_number).where(
        CriteriaFrameworkVersion.case_id == case_id, CriteriaFrameworkVersion.tenant_id == principal.tenant_id
    ).order_by(CriteriaFrameworkVersion.version_number.desc())) or 0) + 1
    version = CriteriaFrameworkVersion(
        tenant_id=principal.tenant_id, case_id=case_id, version_number=next_version, status='draft',
        decision_classification=classification, criteria=weighted, weight_profile=payload.profile,
        rule_version=ci.RULE_VERSION, source='compiled', created_by=principal.subject,
    )
    db.add(version); db.commit(); db.refresh(version)
    record_audit(principal.tenant_id, principal.subject, 'criteria_framework_compiled', auth_type=principal.auth_type,
                 resource_type='criteria_framework_version', resource_id=version.id,
                 metadata={'case_id': case_id, 'decision_type': classification['decision_type'], 'criteria_count': len(weighted)})
    return _framework_dict(version)


@router.post('/{case_id}/criteria/customize', status_code=201)
def customize_criteria_framework(case_id: int, payload: CustomizeFrameworkRequest, db: Session = Depends(get_db),
                                  principal: Principal = Depends(require_roles('project_manager', 'developer', 'executive'))):
    """§18 — customization always creates a NEW immutable version; never mutates history.
    §19 — a REQUIRED_LOCKED (regulatory-sourced) criterion cannot be removed by a normal
    project_manager; only executive/developer may do so, and only with a reason (captured)."""
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    prior = db.scalar(select(CriteriaFrameworkVersion).where(
        CriteriaFrameworkVersion.case_id == case_id, CriteriaFrameworkVersion.tenant_id == principal.tenant_id,
        CriteriaFrameworkVersion.status == 'active'
    ))
    if prior and 'executive' not in principal.roles and 'developer' not in principal.roles:
        prior_locked = {c['key'] for c in prior.criteria if c.get('authority') == 'REQUIRED_LOCKED'}
        new_keys = {c.get('key') for c in payload.criteria}
        removed_locked = prior_locked - new_keys
        if removed_locked:
            raise HTTPException(403, f"Removing locked regulatory criteria requires executive or developer authority: {sorted(removed_locked)}")
    weighted = ci.priorities_to_weights(payload.criteria, profile=payload.weight_profile)
    issues = ci.validate_framework(weighted)
    if any(i['level'] == 'error' for i in issues):
        raise HTTPException(422, {'message': 'Framework failed validity checks', 'issues': issues})
    next_version = (db.scalar(select(CriteriaFrameworkVersion.version_number).where(
        CriteriaFrameworkVersion.case_id == case_id, CriteriaFrameworkVersion.tenant_id == principal.tenant_id
    ).order_by(CriteriaFrameworkVersion.version_number.desc())) or 0) + 1
    version = CriteriaFrameworkVersion(
        tenant_id=principal.tenant_id, case_id=case_id, version_number=next_version, status='active',
        decision_classification=(prior.decision_classification if prior else None), criteria=weighted,
        weight_profile=payload.weight_profile, rule_version=ci.RULE_VERSION, source='customized',
        change_reason=payload.reason, created_by=principal.subject,
    )
    if prior:
        prior.status = 'superseded'
    db.add(version); db.commit(); db.refresh(version)
    x.scoring_criteria = ci.to_scoring_criteria(weighted)
    x.criteria_framework_version_id = version.id
    db.commit()
    record_audit(principal.tenant_id, principal.subject, 'criteria_framework_customized', auth_type=principal.auth_type,
                 resource_type='criteria_framework_version', resource_id=version.id,
                 metadata={'case_id': case_id, 'reason': payload.reason, 'criteria_count': len(weighted)})
    return _framework_dict(version)


@router.post('/{case_id}/criteria/versions/{version_id}/accept')
def accept_criteria_framework(case_id: int, version_id: int, db: Session = Depends(get_db),
                               principal: Principal = Depends(require_roles('project_manager', 'developer'))):
    """§11 — one-click 'اعتماد الإطار المقترح'. Locks the compiled framework onto the case's
    scoring_criteria (existing, unmodified scoring engine) and marks the version active."""
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    version = db.scalar(select(CriteriaFrameworkVersion).where(
        CriteriaFrameworkVersion.id == version_id, CriteriaFrameworkVersion.case_id == case_id,
        CriteriaFrameworkVersion.tenant_id == principal.tenant_id))
    if not version:
        raise HTTPException(404, 'Framework version not found')
    issues = ci.validate_framework(version.criteria)
    if any(i['level'] == 'error' for i in issues):
        raise HTTPException(422, {'message': 'Framework failed validity checks', 'issues': issues})
    prior_active = db.scalar(select(CriteriaFrameworkVersion).where(
        CriteriaFrameworkVersion.case_id == case_id, CriteriaFrameworkVersion.tenant_id == principal.tenant_id,
        CriteriaFrameworkVersion.status == 'active'))
    if prior_active and prior_active.id != version.id:
        prior_active.status = 'superseded'
    version.status = 'active'
    x.scoring_criteria = ci.to_scoring_criteria(version.criteria)
    x.criteria_framework_version_id = version.id
    db.commit(); db.refresh(version)
    record_audit(principal.tenant_id, principal.subject, 'criteria_framework_accepted', auth_type=principal.auth_type,
                 resource_type='criteria_framework_version', resource_id=version.id, metadata={'case_id': case_id})
    return _framework_dict(version)


@router.get('/{case_id}/evidence-plan')
def evidence_plan(case_id: int, db: Session = Depends(get_db), principal: Principal = Depends(require_principal)):
    """§33 — derives required evidence from the active framework's criteria and reports
    coverage (Sufficient/Thin/Missing) against evidence actually linked to this case/project."""
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    sources = list(db.scalars(select(KnowledgeSource).where(
        KnowledgeSource.tenant_id == principal.tenant_id, KnowledgeSource.deleted_at.is_(None),
        (KnowledgeSource.case_id == case_id) | (KnowledgeSource.project_id == x.project_id) if x.project_id else (KnowledgeSource.case_id == case_id)
    )).all())
    plan = []
    for c in (x.scoring_criteria or []):
        req_text = (c.get('evidence_requirement') or '').lower()
        req_terms = set(re.findall(r'[a-zA-Z؀-ۿ]{3,}', req_text))
        matches = 0
        for s in sources:
            title_terms = set(re.findall(r'[a-zA-Z؀-ۿ]{3,}', (s.title or '').lower()))
            if req_terms & title_terms:
                matches += 1
        coverage = 'sufficient' if matches >= 2 else ('thin' if matches == 1 else 'missing')
        plan.append({
            'criterion_key': c.get('key'), 'criterion_name': c.get('name'),
            'evidence_requirement': c.get('evidence_requirement'), 'is_gate': c.get('is_gate', False),
            'matched_sources': matches, 'coverage': coverage,
        })
    return {'case_id': case_id, 'plan': plan, 'total_sources_considered': len(sources)}


@router.post('/{case_id}/options/detect')
def detect_options(case_id: int, payload: DetectOptionsRequest, db: Session = Depends(get_db),
                    principal: Principal = Depends(require_roles('project_manager', 'developer'))):
    """§21-24 Option Intelligence — never fabricates a real vendor: CONCRETE options are
    grounded in actual uploaded evidence (filenames/content), AI_SUGGESTED_HYPOTHETICAL
    options are clearly labeled and require user confirmation before use."""
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x:
        raise HTTPException(404, 'Case not found')
    sources = list(db.scalars(select(KnowledgeSource).where(
        KnowledgeSource.tenant_id == principal.tenant_id, KnowledgeSource.deleted_at.is_(None),
        (KnowledgeSource.case_id == case_id) | (KnowledgeSource.project_id == x.project_id) if x.project_id else (KnowledgeSource.case_id == case_id)
    )).all())
    detected = oi.detect_concrete_options(db, principal.tenant_id, sources)
    existing_labels = [d['label'] for d in detected]
    strategic = oi.strategic_options_for_ontology(existing_labels)
    hypothetical = []
    if payload.use_ai:
        try:
            hypothetical = oi.suggest_hypothetical_options(x.title, x.description, existing_labels + [s['label'] for s in strategic])
        except Exception:
            hypothetical = []
    record_audit(principal.tenant_id, principal.subject, 'options_detected', auth_type=principal.auth_type,
                 resource_type='case', resource_id=case_id,
                 metadata={'concrete_count': len(detected), 'strategic_count': len(strategic), 'hypothetical_count': len(hypothetical)})
    return {'concrete_options': detected, 'strategic_options': strategic, 'hypothetical_options': hypothetical}


@router.post('/{case_id}/approve', response_model=CaseResponse)
def approve(case_id: int, p: ApprovalRequest, db: Session = Depends(get_db), principal: Principal = Depends(require_roles('executive'))):
    x = _case_for_tenant(db, case_id, principal.tenant_id)
    if not x or not x.analysis:
        raise HTTPException(404, 'Analyzed case not found')
    if p.option_id not in {o.get('id') for o in x.analysis.get('options', [])}:
        raise HTTPException(400, 'Invalid option')
    if x.status not in {'recommendation_ready','pending_approval'}: raise HTTPException(409,'Case is not ready for approval')
    if x.created_by == principal.subject:
        raise HTTPException(403, 'An executive cannot approve a case they authored')
    x.approved_option=p.option_id; x.decision_owner=p.decision_owner; x.due_date=p.due_date; x.status='approved'
    db.add(DecisionApproval(
        tenant_id=principal.tenant_id,
        case_id=x.id,
        option_id=p.option_id,
        decision_owner=p.decision_owner,
        approved_by=principal.subject,
        status='approved',
    ))
    for index, title in enumerate((x.analysis or {}).get('executive', {}).get('next_actions', [])):
        if not isinstance(title, str) or not title.strip():
            continue
        reference = f'chief_advisor:{index}'
        existing = db.scalar(select(DecisionAction).where(
            DecisionAction.tenant_id == principal.tenant_id,
            DecisionAction.case_id == x.id,
            DecisionAction.source_reference == reference,
        ))
        if not existing:
            db.add(DecisionAction(
                tenant_id=principal.tenant_id,
                case_id=x.id,
                title=title.strip(),
                owner=p.decision_owner,
                due_date=p.due_date,
                created_by=principal.subject,
                source_reference=reference,
            ))
    db.commit(); db.refresh(x)
    record_audit(principal.tenant_id, principal.subject, 'case_approved', auth_type=principal.auth_type,
                 resource_type='case', resource_id=x.id,
                 metadata={'option_id': p.option_id, 'decision_owner': p.decision_owner})
    record_notification(principal.tenant_id, x.created_by, 'case_approved',
                         f'اعتُمدت الحالة "{x.title}".', f'Case "{x.title}" was approved.',
                         resource_type='case', resource_id=x.id)
    return x

@router.post('/{case_id}/sensitivity')
def sensitivity(case_id:int,payload:SensitivityRequest,db:Session=Depends(get_db),principal:Principal=Depends(require_principal)):
    case=_case_for_tenant(db,case_id,principal.tenant_id)
    if not case or not case.analysis: raise HTTPException(404,'Analyzed case not found')
    options=case.analysis.get('options') or []
    criteria=case.scoring_criteria or [x for x in (options[0].get('criterion_details') if options else [])]
    result=sensitivity_analysis(options,criteria,dict(payload.weight_changes),dict(payload.score_changes))
    record_audit(principal.tenant_id,principal.subject,'sensitivity_run',auth_type=principal.auth_type,resource_type='case',resource_id=case.id,metadata={'stability':result['stability']})
    return result

def _action_dict(x):
    return {c.name:getattr(x,c.name) for c in x.__table__.columns}

@router.get('/{case_id}/actions')
def list_actions(case_id:int,status:str|None=None,db:Session=Depends(get_db),principal:Principal=Depends(require_principal)):
    if not _case_for_tenant(db,case_id,principal.tenant_id):raise HTTPException(404,'Case not found')
    q=select(DecisionAction).where(DecisionAction.case_id==case_id,DecisionAction.tenant_id==principal.tenant_id)
    if status:q=q.where(DecisionAction.status==status)
    return [_action_dict(x) for x in db.scalars(q.order_by(DecisionAction.created_at.desc())).all()]

@router.post('/{case_id}/actions',status_code=201)
def create_action(case_id:int,payload:ActionCreate,db:Session=Depends(get_db),principal:Principal=Depends(require_roles('project_manager','executive'))):
    case=_case_for_tenant(db,case_id,principal.tenant_id)
    if not case:raise HTTPException(404,'Case not found')
    if payload.status not in {'not_started','in_progress','blocked','completed','cancelled'}:raise HTTPException(422,'Invalid action status')
    if payload.dependency_id and not db.scalar(select(DecisionAction).where(DecisionAction.id==payload.dependency_id,DecisionAction.case_id==case_id,DecisionAction.tenant_id==principal.tenant_id)):raise HTTPException(404,'Dependency not found')
    action=DecisionAction(tenant_id=principal.tenant_id,case_id=case_id,created_by=principal.subject,**payload.model_dump())
    if action.status=='completed':action.completion_date=date.today()
    db.add(action);db.commit();db.refresh(action)
    record_audit(principal.tenant_id,principal.subject,'action_created',auth_type=principal.auth_type,resource_type='decision_action',resource_id=action.id,metadata={'case_id':case_id})
    return _action_dict(action)

@router.patch('/{case_id}/actions/{action_id}')
def update_action(case_id:int,action_id:int,payload:ActionUpdate,db:Session=Depends(get_db),principal:Principal=Depends(require_roles('project_manager','executive'))):
    action=db.scalar(select(DecisionAction).where(DecisionAction.id==action_id,DecisionAction.case_id==case_id,DecisionAction.tenant_id==principal.tenant_id))
    if not action:raise HTTPException(404,'Action not found')
    values=payload.model_dump(exclude_unset=True)
    if values.get('status') and values['status'] not in {'not_started','in_progress','blocked','completed','cancelled'}:raise HTTPException(422,'Invalid action status')
    for key,value in values.items():setattr(action,key,value)
    if values.get('status')=='completed' and not action.completion_date:action.completion_date=date.today()
    if values.get('status')!='completed' and 'status' in values:action.completion_date=None
    db.commit();db.refresh(action)
    record_audit(principal.tenant_id,principal.subject,'action_updated',auth_type=principal.auth_type,resource_type='decision_action',resource_id=action.id,metadata={'fields':sorted(values)})
    return _action_dict(action)

@router.get('/{case_id}/outcomes')
def outcomes(case_id:int,db:Session=Depends(get_db),principal:Principal=Depends(require_principal)):
    if not _case_for_tenant(db,case_id,principal.tenant_id):raise HTTPException(404,'Case not found')
    return [_action_dict(x) for x in db.scalars(select(DecisionOutcome).where(DecisionOutcome.case_id==case_id,DecisionOutcome.tenant_id==principal.tenant_id).order_by(DecisionOutcome.created_at.desc())).all()]

@router.post('/{case_id}/outcomes',status_code=201)
def record_outcome(case_id:int,payload:OutcomeCreate,db:Session=Depends(get_db),principal:Principal=Depends(require_roles('project_manager','executive'))):
    case=_case_for_tenant(db,case_id,principal.tenant_id)
    if not case or case.status not in {'approved','archived'}:raise HTTPException(409,'Outcome requires an approved decision')
    if payload.result not in {'success','partial','failure'}:raise HTTPException(422,'Invalid outcome result')
    outcome=DecisionOutcome(tenant_id=principal.tenant_id,case_id=case_id,recorded_by=principal.subject,**payload.model_dump())
    db.add(outcome);db.commit();db.refresh(outcome)
    record_audit(principal.tenant_id,principal.subject,'outcome_recorded',auth_type=principal.auth_type,resource_type='decision_outcome',resource_id=outcome.id,metadata={'case_id':case_id,'result':outcome.result})
    return _action_dict(outcome)

@router.get('/{case_id}/outcome-contract')
def get_outcome_contract(case_id:int,db:Session=Depends(get_db),principal:Principal=Depends(require_principal)):
    if not _case_for_tenant(db,case_id,principal.tenant_id): raise HTTPException(404,'Case not found')
    contract=db.scalar(select(OutcomeContract).where(OutcomeContract.case_id==case_id,OutcomeContract.tenant_id==principal.tenant_id))
    if not contract: return {'contract':None,'measurements':[]}
    measurements=db.scalars(select(OutcomeMeasurement).where(OutcomeMeasurement.contract_id==contract.id,OutcomeMeasurement.tenant_id==principal.tenant_id).order_by(OutcomeMeasurement.measured_at.desc())).all()
    return {'contract':_action_dict(contract),'measurements':[_action_dict(x) for x in measurements]}

@router.put('/{case_id}/outcome-contract')
def upsert_outcome_contract(case_id:int,payload:OutcomeContractInput,db:Session=Depends(get_db),principal:Principal=Depends(require_roles('project_manager','executive'))):
    case=_case_for_tenant(db,case_id,principal.tenant_id)
    if not case or case.status not in {'approved','archived'}: raise HTTPException(409,'Outcome contract requires an approved decision')
    contract=db.scalar(select(OutcomeContract).where(OutcomeContract.case_id==case_id,OutcomeContract.tenant_id==principal.tenant_id))
    if contract:
        for key,value in payload.model_dump().items(): setattr(contract,key,value)
    else:
        contract=OutcomeContract(tenant_id=principal.tenant_id,case_id=case_id,**payload.model_dump()); db.add(contract)
    db.commit();db.refresh(contract)
    record_audit(principal.tenant_id,principal.subject,'outcome_contract_saved',auth_type=principal.auth_type,resource_type='outcome_contract',resource_id=contract.id,metadata={'case_id':case_id})
    return _action_dict(contract)

@router.post('/{case_id}/outcome-contract/measurements',status_code=201)
def add_outcome_measurement(case_id:int,payload:OutcomeMeasurementInput,db:Session=Depends(get_db),principal:Principal=Depends(require_roles('project_manager','executive'))):
    if not _case_for_tenant(db,case_id,principal.tenant_id): raise HTTPException(404,'Case not found')
    contract=db.scalar(select(OutcomeContract).where(OutcomeContract.case_id==case_id,OutcomeContract.tenant_id==principal.tenant_id))
    if not contract: raise HTTPException(409,'Create an outcome contract first')
    measurement=OutcomeMeasurement(tenant_id=principal.tenant_id,contract_id=contract.id,recorded_by=principal.subject,**payload.model_dump(exclude_none=True)); db.add(measurement);db.commit();db.refresh(measurement)
    record_audit(principal.tenant_id,principal.subject,'outcome_measurement_recorded',auth_type=principal.auth_type,resource_type='outcome_measurement',resource_id=measurement.id,metadata={'case_id':case_id,'value':payload.value})
    return _action_dict(measurement)
