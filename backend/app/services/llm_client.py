from dataclasses import dataclass, asdict
import json
import urllib.parse
import urllib.request
from app.core.config import settings

@dataclass
class LLMUsage:
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    estimated_cost_usd: float = 0.0
    cost_mode: str = 'estimate'

    def to_dict(self):
        return asdict(self)

class LLMClient:
    def __init__(self):
        if not settings.ai_api_key:
            raise ValueError('AI_API_KEY is not configured')
        self.provider = (settings.ai_provider or 'mock').lower()
        self.client = None
        if self.provider in {'openai', 'mock'}:
            from openai import OpenAI
            self.client = OpenAI(
                api_key=settings.ai_api_key,
                timeout=min(settings.ai_timeout_seconds, settings.ai_request_timeout_cap_seconds),
                max_retries=0,
            )

    @staticmethod
    def _usage_from_response(response) -> LLMUsage:
        usage = getattr(response, 'usage', None)
        if usage is None:
            return LLMUsage()
        def pick(name: str) -> int:
            if isinstance(usage, dict):
                return int(usage.get(name, 0) or 0)
            return int(getattr(usage, name, 0) or 0)
        input_tokens = pick('input_tokens')
        output_tokens = pick('output_tokens')
        total_tokens = pick('total_tokens') or input_tokens + output_tokens
        estimated = (
            input_tokens / 1_000_000 * settings.estimated_input_usd_per_million
            + output_tokens / 1_000_000 * settings.estimated_output_usd_per_million
        )
        return LLMUsage(
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=total_tokens,
            estimated_cost_usd=round(estimated, 6),
        )

    def generate_with_meta(self, instructions: str, payload: str) -> tuple[str, dict]:
        if self.provider == 'gemini':
            body = json.dumps({'system_instruction': {'parts': [{'text': instructions}]},
                               'contents': [{'role': 'user', 'parts': [{'text': payload}]}],
                               'generationConfig': {'temperature': 0.2}}).encode('utf-8')
            url = 'https://generativelanguage.googleapis.com/v1beta/models/' + urllib.parse.quote(settings.ai_model, safe='') + ':generateContent?key=' + urllib.parse.quote(settings.ai_api_key or '')
            request = urllib.request.Request(url, data=body, headers={'Content-Type': 'application/json'}, method='POST')
            with urllib.request.urlopen(request, timeout=min(settings.ai_timeout_seconds, settings.ai_request_timeout_cap_seconds)) as response:
                data = json.loads(response.read().decode('utf-8'))
            parts = (((data.get('candidates') or [{}])[0].get('content') or {}).get('parts') or [])
            text = ''.join(str(p.get('text', '')) for p in parts).strip()
            if not text:
                raise ValueError('Gemini returned no text')
            usage = data.get('usageMetadata') or {}
            return text, LLMUsage(input_tokens=int(usage.get('promptTokenCount', 0) or 0), output_tokens=int(usage.get('candidatesTokenCount', 0) or 0), total_tokens=int(usage.get('totalTokenCount', 0) or 0)).to_dict()
        if self.provider != 'openai':
            raise ValueError(f'Unsupported AI provider: {self.provider}')
        response = self.client.responses.create(model=settings.ai_model, instructions=instructions, input=payload)
        return response.output_text, self._usage_from_response(response).to_dict()

    def generate(self, instructions: str, payload: str) -> str:
        text, _ = self.generate_with_meta(instructions, payload)
        return text
