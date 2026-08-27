"""Focused tests for Criteria Intelligence V1 and Option Intelligence V1.

Covers: deterministic classification, catalog compilation, priority->weight conversion,
framework validation/versioning/RBAC, and evidence-grounded option detection.
"""
from fastapi.testclient import TestClient
from app.main import app
from app.services import criteria_intelligence as ci
from app.services import option_intelligence as oi

client = TestClient(app)
AUTH_PM = {'X-Qarar-API-Key': 'key-a'}
AUTH_READONLY = {'X-Qarar-API-Key': 'reader-a'}


# ---------------------------------------------------------------------------
# Unit tests — criteria_intelligence
# ---------------------------------------------------------------------------

def test_classify_decision_cloud_ksa():
    c = ci.classify_decision(
        'اختيار منصة سحابية للاستضافة في المملكة',
        'نبحث عن حل سحابي يستضيف بيانات العملاء الشخصية داخل السعودية.'
    )
    assert c['decision_type'] == 'cloud_infrastructure_decision'
    assert c['jurisdiction'] == 'saudi_arabia'
    assert c['personal_data_detected'] is True


def test_classify_decision_defaults_when_no_keywords_match():
    c = ci.classify_decision('x', 'y')
    assert c['decision_type'] in ci.DECISION_TYPES
    assert c['type_confidence'] == 'low'


def test_compile_framework_size_within_bounds():
    classification = ci.classify_decision('Select a cybersecurity MDR vendor', 'threat detection soc')
    compiled = ci.compile_framework(classification, max_criteria=7)
    assert 4 <= len(compiled) <= 9
    for c in compiled:
        assert c['origin'] in ('QARAR_BASELINE', 'POLICY_BINDING')
        assert c['authority'] in ('ADVISORY', 'REQUIRED_LOCKED')
        assert c['recommended_priority'] in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')


def test_compile_framework_regulatory_criteria_are_locked():
    classification = ci.classify_decision('اختيار منصة سحابية', 'بيانات شخصية داخل السعودية PDPL')
    compiled = ci.compile_framework(classification)
    regulatory = [c for c in compiled if c['regulatory_tags']]
    assert regulatory, 'expected at least one regulatory-tagged criterion for a PDPL-flavored cloud decision'
    for c in regulatory:
        assert c['authority'] == 'REQUIRED_LOCKED'
        assert c['origin'] == 'POLICY_BINDING'


def test_priorities_to_weights_sum_to_one():
    classification = ci.classify_decision('vendor procurement tender', 'contract award')
    compiled = ci.compile_framework(classification)
    weighted = ci.priorities_to_weights(compiled, profile='balanced')
    total = sum(c['final_weight'] for c in weighted)
    assert abs(total - 1.0) < 1e-6


def test_priorities_to_weights_critical_outweighs_low():
    criteria = [
        {'key': 'a', 'recommended_priority': 'CRITICAL', 'category': 'x'},
        {'key': 'b', 'recommended_priority': 'LOW', 'category': 'x'},
    ]
    weighted = ci.priorities_to_weights(criteria)
    by_key = {c['key']: c['final_weight'] for c in weighted}
    assert by_key['a'] > by_key['b']


def test_priorities_to_weights_profile_shifts_category_weight():
    criteria = [
        {'key': 'sec', 'recommended_priority': 'MEDIUM', 'category': 'security'},
        {'key': 'fin', 'recommended_priority': 'MEDIUM', 'category': 'financial'},
    ]
    balanced = {c['key']: c['final_weight'] for c in ci.priorities_to_weights(criteria, profile='balanced')}
    compliance_first = {c['key']: c['final_weight'] for c in ci.priorities_to_weights(criteria, profile='compliance_first')}
    assert compliance_first['sec'] > balanced['sec']


def test_validate_framework_rejects_too_few_criteria():
    issues = ci.validate_framework([{'key': 'a', 'name': 'A', 'evidence_requirement': 'x'}])
    assert any(i['code'] == 'too_few_criteria' and i['level'] == 'error' for i in issues)


def test_validate_framework_rejects_duplicate_keys():
    four = [{'key': 'a', 'name': f'C{i}', 'evidence_requirement': 'x'} for i in range(4)]
    four[1]['key'] = 'a'
    issues = ci.validate_framework(four)
    assert any(i['code'] == 'duplicate_key' for i in issues)


def test_validate_framework_rejects_gate_without_threshold():
    four = [{'key': f'k{i}', 'name': f'C{i}', 'evidence_requirement': 'x'} for i in range(4)]
    four[0]['is_gate'] = True
    issues = ci.validate_framework(four)
    assert any(i['code'] == 'invalid_gate' and i['level'] == 'error' for i in issues)


def test_detect_overlaps_warns_on_same_family():
    criteria = [{'key': 'cybersecurity_posture'}, {'key': 'nca_ecc_alignment'}]
    warnings = ci.detect_overlaps(criteria)
    assert warnings and 'cybersecurity_posture' in warnings[0]['criteria']


# ---------------------------------------------------------------------------
# Unit tests — option_intelligence
# ---------------------------------------------------------------------------

class _FakeSource:
    def __init__(self, id, title):
        self.id = id
        self.title = title


def test_detect_concrete_options_finds_verbatim_product_names(monkeypatch):
    def fake_chunks(db, tenant_id, source_ids, max_chars=4000):
        return {101: 'The vendor proposes Atlas Freight Cloud as the primary managed platform for this engagement.'}
    monkeypatch.setattr(oi, '_chunks_text_by_source', fake_chunks)
    sources = [_FakeSource(101, 'vendor_proposal.txt')]
    detected = oi.detect_concrete_options(db=None, tenant_id='tenant-a', sources=sources)
    labels = [d['label'] for d in detected]
    assert 'Atlas Freight Cloud' in labels
    entry = next(d for d in detected if d['label'] == 'Atlas Freight Cloud')
    assert entry['type'] == 'CONCRETE_OPTION'
    assert entry['detection_method'] == 'evidence_extraction'
    assert entry['source_files'] == ['vendor_proposal.txt']


def test_detect_concrete_options_ignores_generic_headings(monkeypatch):
    def fake_chunks(db, tenant_id, source_ids, max_chars=4000):
        return {1: 'Executive Summary\n\nTotal Cost Comparison for Three Year Period follows below.'}
    monkeypatch.setattr(oi, '_chunks_text_by_source', fake_chunks)
    detected = oi.detect_concrete_options(db=None, tenant_id='t', sources=[_FakeSource(1, 'doc.txt')])
    labels = {d['label'] for d in detected}
    assert 'Executive Summary' not in labels


def test_detect_concrete_options_prefers_explicit_alternative_line(monkeypatch):
    def fake_chunks(db, tenant_id, source_ids, max_chars=4000):
        return {1: (
            'QARAR SYNTHETIC QA EVIDENCE — NOT REAL CUSTOMER DATA\n'
            'Alternative: Synthetic Path Alpha\n'
            'Strength: staged rollout with documented recovery exercises.\n'
            'Risk: longer transition sequence.\n'
        )}
    monkeypatch.setattr(oi, '_chunks_text_by_source', fake_chunks)
    detected = oi.detect_concrete_options(db=None, tenant_id='t', sources=[_FakeSource(1, 'alpha.txt')])
    assert [item['label'] for item in detected] == ['Synthetic Path Alpha']


def test_strategic_options_excludes_already_present_labels():
    out = oi.strategic_options_for_ontology(existing_labels=['Build in-house'])
    labels = [o['label'] for o in out]
    assert 'Build in-house' not in labels
    assert all(o['type'] == 'STRATEGIC_OPTION' for o in out)


def test_suggest_hypothetical_options_returns_empty_when_ai_disabled(monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, 'ai_enabled', False)
    out = oi.suggest_hypothetical_options('title', 'desc', [])
    assert out == []


# ---------------------------------------------------------------------------
# API tests — full framework lifecycle
# ---------------------------------------------------------------------------

def _create_case(criteria=None):
    payload = {
        'title': 'Select cybersecurity MDR vendor for regional SOC coverage',
        'description': 'Evaluate managed detection and response vendors, threat intel, SLA response times.',
    }
    if criteria is not None:
        payload['scoring_criteria'] = criteria
    resp = client.post('/api/cases', json=payload, headers=AUTH_PM)
    assert resp.status_code == 201, resp.text
    return resp.json()['id']


def test_classify_endpoint():
    case_id = _create_case()
    resp = client.post(f'/api/cases/{case_id}/classify', headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body['decision_type'] == 'cybersecurity_investment'


def test_compile_accept_and_version_lifecycle():
    case_id = _create_case()
    compiled = client.post(f'/api/cases/{case_id}/criteria/compile', json={'profile': 'balanced', 'max_criteria': 6}, headers=AUTH_PM)
    assert compiled.status_code == 201, compiled.text
    version = compiled.json()
    assert version['status'] == 'draft'
    assert 4 <= len(version['criteria']) <= 9
    assert abs(sum(c['final_weight'] for c in version['criteria']) - 1.0) < 1e-6
    assert version['validation'] == [] or all(i['level'] != 'error' for i in version['validation'])

    accepted = client.post(f'/api/cases/{case_id}/criteria/versions/{version["id"]}/accept', headers=AUTH_PM)
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()['status'] == 'active'

    versions = client.get(f'/api/cases/{case_id}/criteria/versions', headers=AUTH_PM)
    assert versions.status_code == 200
    assert len(versions.json()) == 1

    case = client.get(f'/api/cases/{case_id}', headers=AUTH_PM)
    assert case.json()['scoring_criteria'], 'accept should populate the existing scoring engine field'


def test_customize_creates_new_version_and_supersedes_old():
    case_id = _create_case()
    compiled = client.post(f'/api/cases/{case_id}/criteria/compile', json={}, headers=AUTH_PM).json()
    client.post(f'/api/cases/{case_id}/criteria/versions/{compiled["id"]}/accept', headers=AUTH_PM)

    new_criteria = compiled['criteria'][:4]
    resp = client.post(f'/api/cases/{case_id}/criteria/customize', json={
        'criteria': new_criteria, 'reason': 'trim to core criteria for this pass', 'weight_profile': 'cost_optimized'
    }, headers=AUTH_PM)
    assert resp.status_code == 201, resp.text
    new_version = resp.json()
    assert new_version['status'] == 'active'
    assert new_version['version_number'] == 2

    versions = client.get(f'/api/cases/{case_id}/criteria/versions', headers=AUTH_PM).json()
    assert len(versions) == 2
    statuses = {v['version_number']: v['status'] for v in versions}
    assert statuses[1] == 'superseded'
    assert statuses[2] == 'active'


def test_customize_rejects_framework_with_too_few_criteria():
    case_id = _create_case()
    compiled = client.post(f'/api/cases/{case_id}/criteria/compile', json={}, headers=AUTH_PM).json()
    resp = client.post(f'/api/cases/{case_id}/criteria/customize', json={
        'criteria': compiled['criteria'][:2], 'reason': 'too aggressive a trim'
    }, headers=AUTH_PM)
    assert resp.status_code == 422


def test_decision_types_meta_endpoint():
    resp = client.get('/api/cases/meta/decision-types', headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    keys = {d['key'] for d in resp.json()}
    assert keys == set(ci.DECISION_TYPES.keys())


def test_compile_honors_user_decision_type_override():
    case_id = _create_case()  # title/description are cybersecurity-flavored
    resp = client.post(f'/api/cases/{case_id}/criteria/compile', json={
        'decision_type_override': 'strategic_investment_expansion'
    }, headers=AUTH_PM)
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body['decision_classification']['decision_type'] == 'strategic_investment_expansion'
    assert body['decision_classification']['type_confidence'] == 'user_corrected'


def test_compile_requires_project_manager_or_developer_role():
    case_id = _create_case()
    resp = client.post(f'/api/cases/{case_id}/criteria/compile', json={}, headers=AUTH_READONLY)
    assert resp.status_code == 403


def test_evidence_plan_reports_missing_when_no_sources():
    case_id = _create_case()
    compiled = client.post(f'/api/cases/{case_id}/criteria/compile', json={}, headers=AUTH_PM).json()
    client.post(f'/api/cases/{case_id}/criteria/versions/{compiled["id"]}/accept', headers=AUTH_PM)
    resp = client.get(f'/api/cases/{case_id}/evidence-plan', headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    plan = resp.json()['plan']
    assert plan
    assert all(item['coverage'] == 'missing' for item in plan)


def test_detect_options_endpoint_finds_evidence_grounded_option():
    case_id = _create_case()
    upload = client.post(
        '/api/fabric/upload',
        files={'file': ('vendor_note.txt', b'This proposal describes the Northwind Fleet Cloud managed platform in detail.', 'text/plain')},
        data={'case_id': str(case_id), 'trust_level': 'B'},
        headers=AUTH_PM,
    )
    assert upload.status_code == 200, upload.text

    resp = client.post(f'/api/cases/{case_id}/options/detect', json={'use_ai': False}, headers=AUTH_PM)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    labels = [o['label'] for o in body['concrete_options']]
    assert 'Northwind Fleet Cloud' in labels
    assert body['hypothetical_options'] == []
    assert all(o['type'] == 'STRATEGIC_OPTION' for o in body['strategic_options'])
