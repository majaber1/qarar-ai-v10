"""Regression test (Phase 1B, Phase 3): an executive must not be able to approve a case they
authored themselves. approve() previously checked role and case status only, never comparing
principal.subject to case.created_by."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
# key-b: tenant-b, subject 'admin-b', roles include both project_manager and executive -
# the exact same-person-different-hat scenario the task requires blocking. Deliberately using
# tenant-b's keys (not tenant-a's key-a/reader-a) to avoid sharing the per-user AI rate-limit
# budget with the many pre-existing tests that already exercise key-a heavily.
AUTHOR = {'X-Qarar-API-Key': 'key-b'}
# reader-b: tenant-b, subject 'reader-b', executive only - a distinct approver.
OTHER_EXECUTIVE = {'X-Qarar-API-Key': 'reader-b'}


def _analyzed_case():
    r = client.post('/api/cases', headers=AUTHOR, json={
        'title': 'Vendor selection', 'description': 'Select a managed cybersecurity provider',
        'urgency': 'high', 'category': 'technology',
    })
    assert r.status_code == 201
    case = r.json()
    a = client.post(f"/api/cases/{case['id']}/analyze", headers=AUTHOR)
    assert a.status_code == 200
    analyzed = a.json()
    if analyzed['status'] == 'needs_clarification':
        answers = {q: 'n/a' for q in analyzed['pending_clarifications']}
        c = client.post(f"/api/cases/{case['id']}/clarify", headers=AUTHOR, json={'answers': answers})
        assert c.status_code == 200
        a = client.post(f"/api/cases/{case['id']}/analyze", headers=AUTHOR)
        assert a.status_code == 200
        analyzed = a.json()
    assert analyzed['status'] == 'recommendation_ready', analyzed['status']
    return analyzed


def test_case_author_cannot_approve_own_case():
    analyzed = _analyzed_case()
    option_id = analyzed['analysis']['options'][0]['id']
    r = client.post(f"/api/cases/{analyzed['id']}/approve", headers=AUTHOR,
                     json={'option_id': option_id, 'decision_owner': 'CISO'})
    assert r.status_code == 403


def test_different_executive_can_approve():
    analyzed = _analyzed_case()
    option_id = analyzed['analysis']['options'][0]['id']
    r = client.post(f"/api/cases/{analyzed['id']}/approve", headers=OTHER_EXECUTIVE,
                     json={'option_id': option_id, 'decision_owner': 'CISO'})
    assert r.status_code == 200
    assert r.json()['status'] == 'approved'
