"""Focused tests for post-upload evidence trust/association editing and its audit history.
Covers the confirmed manual QA bug: source strength could not be changed after upload
without delete/reupload."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
AUTH_PM = {'X-Qarar-API-Key': 'key-a'}


def _make_case():
    # Every upload below is scoped to its own dedicated case. Un-scoped (case_id=None)
    # evidence is visible to hybrid_search for every case in the tenant (see
    # fabric.py's `case_id IS NULL` clause), so leaving these uploads unscoped would leak
    # noise chunks into other tests' retrieval-quality assertions elsewhere in the suite.
    resp = client.post('/api/cases', json={'title': 'Evidence trust-editing test case', 'description': 'Dedicated case to keep uploaded evidence scoped for this test file.'}, headers=AUTH_PM)
    assert resp.status_code == 201, resp.text
    return resp.json()['id']


def _upload(trust='B'):
    case_id = _make_case()
    resp = client.post(
        '/api/fabric/upload',
        files={'file': ('evidence.txt', b'Some evidence content about the vendor proposal.', 'text/plain')},
        data={'trust_level': trust, 'case_id': str(case_id)},
        headers=AUTH_PM,
    )
    assert resp.status_code == 200, resp.text
    return resp.json()['source_id'] if 'source_id' in resp.json() else resp.json()['id']


def test_trust_level_can_be_changed_after_upload_without_reupload():
    source_id = _upload(trust='C')
    resp = client.patch(f'/api/fabric/sources/{source_id}', json={'trust_level': 'B', 'reason': 'verified against internal SLA'}, headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    assert resp.json()['trust_level'] == 'B'


def test_trust_level_rejects_invalid_value():
    source_id = _upload()
    resp = client.patch(f'/api/fabric/sources/{source_id}', json={'trust_level': 'A'}, headers=AUTH_PM)
    assert resp.status_code == 422


def test_history_endpoint_records_old_new_actor_reason_timestamp():
    source_id = _upload(trust='D')
    client.patch(f'/api/fabric/sources/{source_id}', json={'trust_level': 'C', 'reason': 'vendor confirmed identity'}, headers=AUTH_PM)
    resp = client.get(f'/api/fabric/sources/{source_id}/history', headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    history = resp.json()
    update_events = [h for h in history if h['event_type'] == 'evidence_updated']
    assert update_events, 'expected an evidence_updated audit row'
    entry = update_events[0]
    assert entry['old_values']['trust_level'] == 'D'
    assert entry['new_values']['trust_level'] == 'C'
    assert entry['reason'] == 'vendor confirmed identity'
    assert entry['actor']
    assert entry['created_at']


def test_no_op_update_does_not_write_a_spurious_audit_row():
    source_id = _upload(trust='B')
    before = client.get(f'/api/fabric/sources/{source_id}/history', headers=AUTH_PM).json()
    client.patch(f'/api/fabric/sources/{source_id}', json={'trust_level': 'B'}, headers=AUTH_PM)
    after = client.get(f'/api/fabric/sources/{source_id}/history', headers=AUTH_PM).json()
    assert len(after) == len(before)


def test_project_and_case_association_can_be_edited():
    project = client.post('/api/projects', json={'name': 'Evidence Reassignment Test', 'objective': 'Reassign evidence between projects and cases.', 'owner': 'Test Owner'}, headers=AUTH_PM).json()
    case = client.post('/api/cases', json={'title': 'Reassignment target case', 'description': 'A case to reassign evidence to.'}, headers=AUTH_PM).json()
    source_id = _upload()
    resp = client.patch(f'/api/fabric/sources/{source_id}', json={'project_id': project['id'], 'case_id': case['id']}, headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    assert resp.json()['project_id'] == project['id']
    assert resp.json()['case_id'] == case['id']


def test_association_edit_rejects_foreign_or_missing_project():
    source_id = _upload()
    resp = client.patch(f'/api/fabric/sources/{source_id}', json={'project_id': 999999}, headers=AUTH_PM)
    assert resp.status_code == 404
