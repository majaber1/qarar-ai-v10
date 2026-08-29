"""Regression test (Phase 1B, found live on a Vercel preview): POST /cases/{id}/clarify
committed the clarification_answers/status change first, but a subsequent best-effort object
storage write (persisting the answers as searchable knowledge-fabric evidence) could fail and
turn an already-successful clarification into a misleading 500 to the caller. The critical state
change must not be undone or hidden by a failure in the non-critical follow-up step."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
H = {'X-Qarar-API-Key': 'key-b'}


def test_clarify_succeeds_even_if_knowledge_fabric_persistence_fails(monkeypatch):
    r = client.post('/api/cases', headers=H, json={
        'title': 'Storage resilience case', 'description': 'Exercises the clarify() storage failure path',
        'urgency': 'high', 'category': 'technology',
    })
    case_id = r.json()['id']
    a = client.post(f'/api/cases/{case_id}/analyze', headers=H).json()
    assert a['status'] == 'needs_clarification', a['status']

    import app.services.object_storage as object_storage_module

    def boom(*args, **kwargs):
        raise RuntimeError('simulated object storage failure')

    monkeypatch.setattr(object_storage_module, 'storage', lambda: type('X', (), {'put': staticmethod(boom)})())

    answers = {q: 'n/a' for q in a['pending_clarifications']}
    c = client.post(f'/api/cases/{case_id}/clarify', headers=H, json={'answers': answers})
    assert c.status_code == 200, c.text
    assert c.json()['status'] == 'ready_for_analysis'
    assert c.json()['clarification_answers']
