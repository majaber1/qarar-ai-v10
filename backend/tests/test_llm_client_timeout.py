import sys
from types import SimpleNamespace

from app.core.config import settings
from app.services.llm_client import LLMClient


def test_llm_client_caps_request_timeout_and_disables_sdk_retries(monkeypatch):
    captured = {}

    class FakeOpenAI:
        def __init__(self, **kwargs):
            captured.update(kwargs)

    monkeypatch.setitem(sys.modules, "openai", SimpleNamespace(OpenAI=FakeOpenAI))
    monkeypatch.setattr(settings, "ai_api_key", "synthetic-test-key")
    monkeypatch.setattr(settings, "ai_timeout_seconds", 90)
    monkeypatch.setattr(settings, "ai_request_timeout_cap_seconds", 25)

    LLMClient()

    assert captured["timeout"] == 25
    assert captured["max_retries"] == 0
