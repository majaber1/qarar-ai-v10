from __future__ import annotations
from app.services.fabric import hybrid_search

# Conservative heuristic: only treat an unknown as safely inferable if it explicitly describes
# something low-stakes/operational. Anything about approval authority, budget, legal or compliance
# always goes to a human — Qarar never silently assumes those.
_LOW_STAKES_HINTS = ['تفضيل', 'تنسيق', 'صياغة', 'ترتيب', 'preference', 'formatting', 'scheduling detail']
_RETRIEVAL_SCORE_THRESHOLD = 0.35
_MAX_QUESTIONS = 5


def _as_text(item) -> str:
    """LLM-produced 'missing information' entries are sometimes rich objects
    (e.g. {'item': ..., 'impact': ...}) instead of plain strings. Every downstream
    consumer (the pending_clarifications DB column and its CaseResponse schema)
    is a strict list[str], so normalize here rather than let a shape mismatch
    corrupt stored data and 500 every future read of the case."""
    if isinstance(item, dict):
        return str(item.get('item') or item.get('description') or item.get('text') or item)
    return str(item)


def classify_missing_information(missing: list[str], tenant_id: str, case_id: int | None) -> dict:
    auto_retrievable, inferable, human_required = [], [], []
    for raw in missing:
        item = _as_text(raw)
        try:
            hits = hybrid_search(item, case_id=case_id, tenant_id=tenant_id, limit=1)
        except Exception:
            hits = []
        if hits and hits[0]['score'] >= _RETRIEVAL_SCORE_THRESHOLD:
            auto_retrievable.append({'item': item, 'source_id': hits[0]['source_id'], 'score': hits[0]['score']})
            continue
        if any(h in item for h in _LOW_STAKES_HINTS):
            inferable.append(item)
            continue
        human_required.append(item)

    return {
        'auto_retrievable': auto_retrievable,
        'inferable': inferable,
        'human_required': human_required,
        'top_questions': human_required[:_MAX_QUESTIONS],
    }
