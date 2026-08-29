from types import SimpleNamespace

from app.services.mock_engine import mock_result


def _case():
    return SimpleNamespace(
        description='CCoE operating model decision',
        evidence_context=[{'text': 'Three-year TCO and risk evidence', 'source_id': 1, 'title': 'TCO.xlsx'}],
        scoring_criteria=[
            {'key': 'compliance'}, {'key': 'risk'}, {'key': 'financial'},
            {'key': 'time'}, {'key': 'strategy'}, {'key': 'stakeholder'},
        ],
        options=[
            {'id': 'build_in_house', 'title': 'Build internally', 'criterion_scores': {'time': 99}},
            {'id': 'hybrid_approach', 'title': 'Hybrid', 'criterion_scores': {'time': 10}},
            {'id': 'status_quo', 'title': 'Status quo', 'criterion_scores': {'time': 99}},
        ],
        override_history=[],
        analysis_source='mock',
        analysis={'previous': True},
    )


def test_mock_scores_are_criterion_and_option_specific():
    result = mock_result('options', _case())
    internal, hybrid, status_quo = result.data['options']
    assert hybrid['criterion_scores']['time'] == 92
    assert internal['criterion_scores']['compliance'] > internal['criterion_scores']['time']
    assert hybrid['criterion_scores']['time'] > internal['criterion_scores']['time']
    assert status_quo['criterion_scores']['strategy'] < hybrid['criterion_scores']['strategy']


def test_mock_chief_advisor_recommends_best_profile_not_first_option():
    result = mock_result('chief_advisor', _case())
    assert result.data['recommended_option_id'] == 'hybrid_approach'
