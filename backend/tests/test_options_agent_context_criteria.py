from app.services.agents.options import OptionsAgent
from app.services.contracts import CaseInput, ExecutionContext


def test_options_agent_requests_accepted_context_criteria(monkeypatch):
    captured = {}

    def fake_ask_json(self, ctx, instructions, payload):
        captured['instructions'] = instructions
        captured['schema'] = payload['required_output']
        return {
            'status': 'success', 'headline': '', 'summary': '', 'findings': [],
            'data': {'options': []}, 'confidence': 1, 'warnings': [], 'sources': [],
        }, {}

    monkeypatch.setattr(OptionsAgent, 'ask_json', fake_ask_json)
    case = CaseInput(
        1, 'Synthetic', 'Synthetic', 'normal',
        scoring_criteria=[
            {'key': 'data_residency_pdpl'},
            {'key': 'integration_fit'},
        ],
    )
    OptionsAgent().execute(ExecutionContext(case))

    score_shape = captured['schema']['data']['options'][0]['criterion_scores']
    assert score_shape == {'data_residency_pdpl': None, 'integration_fit': None}
    assert 'معايير عامة قديمة' in captured['instructions']
