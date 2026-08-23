"""Regression tests: missing evidence on a mandatory gate must be INDETERMINATE, never an
automatic fail/zero. Covers the confirmed defect where `_build_provenance_entry` used to
set gate_passed=False for an unscored gate criterion, silently disqualifying the option."""
from app.services.tools.scoring import score_options


CRITERIA = [
    {'key': 'compliance', 'name': 'الامتثال', 'weight': 0.5, 'is_gate': True, 'gate_min': 80.0},
    {'key': 'cost', 'name': 'التكلفة', 'weight': 0.5},
]


def test_missing_gate_score_is_indeterminate_not_disqualified():
    options = [{'id': 'a', 'criterion_scores': {'cost': 70.0}}]  # compliance never scored
    result = score_options(options, criteria=CRITERIA)[0]
    prov = result['criterion_provenance']['compliance']
    assert prov['gate_status'] == 'indeterminate'
    assert prov['evidence_state'] == 'UNKNOWN'
    assert prov['gate_passed'] is False  # unproven, but distinct from a real fail
    assert result['is_disqualified'] is False
    assert result['has_indeterminate_gates'] is True
    # Overall status is 'incomplete' (default missing_policy also blocks the weighted
    # score itself); the per-criterion gate_status is what carries the INDETERMINATE
    # signal precisely — never rounded up to a fail.
    assert result['status'] == 'incomplete'
    assert len(result['gate_failures']) == 0
    assert len(result['gate_indeterminate']) == 1


def test_missing_gate_score_with_optional_policy_yields_conditional_status():
    criteria = [
        {'key': 'compliance', 'name': 'الامتثال', 'weight': 0.5, 'is_gate': True, 'gate_min': 80.0, 'missing_policy': 'exclude'},
        {'key': 'cost', 'name': 'التكلفة', 'weight': 0.5},
    ]
    options = [{'id': 'a', 'criterion_scores': {'cost': 70.0}}]
    result = score_options(options, criteria=criteria)[0]
    assert result['score_valid'] is True
    assert result['is_disqualified'] is False
    assert result['has_indeterminate_gates'] is True
    assert result['status'] == 'conditional'


def test_real_gate_failure_still_disqualifies():
    options = [{'id': 'a', 'criterion_scores': {'compliance': 50.0, 'cost': 70.0}}]
    result = score_options(options, criteria=CRITERIA)[0]
    prov = result['criterion_provenance']['compliance']
    assert prov['gate_status'] == 'fail'
    assert result['is_disqualified'] is True
    assert result['status'] == 'disqualified'
    assert len(result['gate_failures']) == 1
    assert result['has_indeterminate_gates'] is False


def test_gate_pass_with_real_score():
    options = [{'id': 'a', 'criterion_scores': {'compliance': 92.0, 'cost': 70.0}}]
    result = score_options(options, criteria=CRITERIA)[0]
    prov = result['criterion_provenance']['compliance']
    assert prov['gate_status'] == 'pass'
    assert result['is_disqualified'] is False
    assert result['status'] == 'valid'


def test_explicit_not_applicable_state_skips_gate_entirely():
    options = [{'id': 'a', 'criterion_scores': {'cost': 70.0}, 'criterion_states': {'compliance': 'NOT_APPLICABLE'}}]
    result = score_options(options, criteria=CRITERIA)[0]
    prov = result['criterion_provenance']['compliance']
    assert prov['evidence_state'] == 'NOT_APPLICABLE'
    assert prov['gate_status'] == 'not_applicable'
    assert prov['gate_passed'] is True
    assert result['is_disqualified'] is False
    assert result['has_indeterminate_gates'] is False


def test_explicit_disputed_state_on_gate_is_indeterminate():
    options = [{'id': 'a', 'criterion_scores': {'compliance': 95.0, 'cost': 70.0}, 'criterion_states': {'compliance': 'DISPUTED'}}]
    result = score_options(options, criteria=CRITERIA)[0]
    prov = result['criterion_provenance']['compliance']
    assert prov['evidence_state'] == 'DISPUTED'
    assert prov['gate_status'] == 'indeterminate'
    assert result['status'] == 'conditional'


def test_non_gate_criterion_partial_evidence_state_is_tracked():
    options = [{'id': 'a', 'criterion_scores': {'compliance': 92.0, 'cost': 60.0}, 'criterion_states': {'cost': 'PARTIAL'}}]
    result = score_options(options, criteria=CRITERIA)[0]
    prov = result['criterion_provenance']['cost']
    assert prov['evidence_state'] == 'PARTIAL'
    # PARTIAL is still non-blocking for a non-gate criterion; it still contributes its score.
    assert result['weighted_score'] is not None
