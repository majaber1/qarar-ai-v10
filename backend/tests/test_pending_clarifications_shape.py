"""Regression tests for the confirmed production defect (Phase 1B, Bug A): a live LLM can
return 'missing_information' entries as rich objects ({'item':...,'impact':...}) instead of
plain strings. Downstream, pending_clarifications is a strict list[str] DB column and
CaseResponse schema field, so an unnormalized dict corrupts the row and 500s every future
read of that case (GET /api/cases/{id}, GET /api/cases, GET /api/projects/{id}).

Covers both halves of the fix:
1. classify_missing_information() now coerces every item to a string before use (forward fix).
2. CaseResponse.pending_clarifications tolerates already-corrupted dict-shaped historical data
   on read, so previously-broken production rows become readable again without a DB backfill.
"""
from datetime import datetime, timezone

from app.services.clarification import classify_missing_information
from app.schemas.case import CaseResponse


def test_classify_missing_information_coerces_dict_items_to_strings():
    missing = [
        {'item': 'وصف تشغيلي وتجاري كامل لكل من البدائل', 'impact': 'يمنع المقارنة المباشرة بين البدائل.'},
        'plain string question',
    ]
    gate = classify_missing_information(missing, tenant_id='t1', case_id=None)
    assert all(isinstance(q, str) for q in gate['top_questions'])
    assert gate['top_questions'][0] == 'وصف تشغيلي وتجاري كامل لكل من البدائل'
    assert gate['top_questions'][1] == 'plain string question'


def _base_case_kwargs():
    now = datetime.now(timezone.utc)
    return dict(
        id=1, tenant_id='t1', created_by='user:1', project_id=None, title='x', description='y',
        urgency='medium', category=None, language='ar', status='needs_clarification',
        selected_agents=None, skipped_agents=None, agent_results=None, analysis=None,
        audit_log=None, analysis_source=None, approved_option=None, decision_owner=None,
        due_date=None, clarification_answers=None, scoring_weights=None, scoring_criteria=None,
        calculation_metadata=None, options=None, score_provenance=None, override_history=None,
        created_at=now, updated_at=now,
    )


def test_case_response_tolerates_historical_dict_shaped_pending_clarifications():
    payload = _base_case_kwargs()
    payload['pending_clarifications'] = [
        {'item': 'نموذج مالي موحد لكل بديل', 'impact': 'يمنع التحقق من العائد.'},
    ]
    response = CaseResponse(**payload)
    assert response.pending_clarifications == ['نموذج مالي موحد لكل بديل']


def test_case_response_still_accepts_plain_string_list():
    payload = _base_case_kwargs()
    payload['pending_clarifications'] = ['a plain question']
    response = CaseResponse(**payload)
    assert response.pending_clarifications == ['a plain question']


def test_case_response_fails_open_on_unexpected_shape():
    payload = _base_case_kwargs()
    payload['pending_clarifications'] = {'not': 'a list'}
    response = CaseResponse(**payload)
    assert response.pending_clarifications is None
