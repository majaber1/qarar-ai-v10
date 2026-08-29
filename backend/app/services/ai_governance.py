"""Single source of truth for AI routing and operational guardrails."""
from app.core.config import settings

def snapshot() -> dict:
    provider = (settings.ai_provider or 'mock').lower()
    live = provider in {'openai','gemini','anthropic'} and bool(settings.ai_enabled and settings.ai_api_key)
    return {
        'active_provider': provider,
        'active_model': settings.ai_model,
        'live_enabled': live,
        'fallback_provider': 'mock',
        'fallback_allowed': True,
        'budget': {'tenant_daily_usd': settings.default_tenant_daily_budget_usd, 'case_run_usd': settings.default_case_run_budget_usd},
        'limits': {'request_timeout_seconds': settings.ai_request_timeout_cap_seconds, 'max_retries': settings.ai_max_retries},
        'deterministic_boundaries': ['authorization','gates','scoring','state_transitions','budgets','audit'],
        'audit_fields': ['provider','model','prompt_version','latency_ms','tokens','estimated_cost_usd','fallback_reason'],
    }
