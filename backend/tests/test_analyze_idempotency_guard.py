"""Regression test (Phase 1B, Phase 4): POST /cases/{id}/analyze used a read-then-write
status transition (previous=x.status; x.status='analyzing'; db.commit()) with no atomicity,
so two near-simultaneous requests could both pass the status check and both trigger paid LLM
work. The endpoint now does an atomic compare-and-set UPDATE ... WHERE status IN (...) and
returns 409 if it loses the race, i.e. if the case is already 'analyzing'."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
# Use tenant-b's key to avoid sharing the per-user AI rate-limit budget with the many
# pre-existing tests that already exercise key-a (tenant-a) heavily.
H = {'X-Qarar-API-Key': 'key-b'}


def test_second_analyze_call_on_an_already_analyzing_case_is_rejected():
    r = client.post('/api/cases', headers=H, json={
        'title': 'Concurrent analysis race', 'description': 'Should only allow one in-flight analysis',
        'urgency': 'high', 'category': 'technology',
    })
    case_id = r.json()['id']
    # Manually force the DB row into 'analyzing' state to simulate a request already in flight
    # (the mock engine's analyze() call is fast enough that firing two real concurrent HTTP
    # requests in a synchronous TestClient is not a reliable race reproduction).
    from app.core.database import SessionLocal
    from app.models.case import DecisionCase
    with SessionLocal() as db:
        row = db.get(DecisionCase, case_id)
        row.status = 'analyzing'
        db.commit()

    r2 = client.post(f'/api/cases/{case_id}/analyze', headers=H)
    assert r2.status_code == 409
