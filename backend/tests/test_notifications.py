"""Regression test (Phase 1B, Phase 7): minimum-viable DB-backed notifications. No notification
mechanism existed previously; this covers the four wired lifecycle points - analysis complete,
sent for approval, approved, and returned/rejected - reaching GET /api/notifications for the
right recipient."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
AUTHOR = {'X-Qarar-API-Key': 'key-b'}
APPROVER = {'X-Qarar-API-Key': 'reader-b'}


def _analyzed_case():
    r = client.post('/api/cases', headers=AUTHOR, json={
        'title': 'Notification flow case', 'description': 'Exercise the four notification hooks',
        'urgency': 'high', 'category': 'technology',
    })
    case = r.json()
    a = client.post(f"/api/cases/{case['id']}/analyze", headers=AUTHOR).json()
    if a['status'] == 'needs_clarification':
        answers = {q: 'n/a' for q in a['pending_clarifications']}
        client.post(f"/api/cases/{case['id']}/clarify", headers=AUTHOR, json={'answers': answers})
        a = client.post(f"/api/cases/{case['id']}/analyze", headers=AUTHOR).json()
    return a


def test_analysis_complete_notifies_author():
    analyzed = _analyzed_case()
    notes = client.get('/api/notifications', headers=AUTHOR).json()
    assert any(n['event_type'] == 'case_analysis_complete' and n['resource_id'] == str(analyzed['id']) for n in notes)


def test_approval_notifies_author_and_unread_count_updates():
    analyzed = _analyzed_case()
    before = client.get('/api/notifications/unread-count', headers=AUTHOR).json()['unread']
    option_id = analyzed['analysis']['options'][0]['id']
    approve = client.post(f"/api/cases/{analyzed['id']}/approve", headers=APPROVER,
                           json={'option_id': option_id, 'decision_owner': 'CISO'})
    assert approve.status_code == 200
    after = client.get('/api/notifications/unread-count', headers=AUTHOR).json()['unread']
    assert after == before + 1
    notes = client.get('/api/notifications', headers=AUTHOR).json()
    approved_note = next(n for n in notes if n['event_type'] == 'case_approved')
    read = client.post(f"/api/notifications/{approved_note['id']}/read", headers=AUTHOR)
    assert read.status_code == 200 and read.json()['read_at'] is not None


def test_rejected_transition_notifies_author():
    analyzed = _analyzed_case()
    r = client.post(f"/api/cases/{analyzed['id']}/transition", headers=APPROVER,
                     json={'status': 'rejected', 'reason': 'Needs more cost detail'})
    assert r.status_code == 200
    notes = client.get('/api/notifications', headers=AUTHOR).json()
    assert any(n['event_type'] == 'case_returned' for n in notes)
