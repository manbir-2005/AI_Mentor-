import json
import httpx

from ..config import settings
from . import base as base_mod
from .base import Provider, ProviderError


class GroqProvider(Provider):
    """Backup provider. Uses a shared HTTP client behind the shared provider interface."""

    name = "groq"
    endpoint = "https://api.groq.com/openai/v1/chat/completions"

    def generate(self, prompt: str, task: str, timeout: float) -> dict:
        if not settings.groq_api_key:
            raise ProviderError("GROQ_API_KEY is not configured", retryable=False)
        headers = {"Authorization": f"Bearer {settings.groq_api_key}"}
        payload = {
            "model": settings.groq_model,
            "messages": [{"role": "user", "content": prompt}],
            "response_format": {"type": "json_object"},
        }
        try:
            getter = getattr(base_mod, "get_http_client", None)
            client = getter() if callable(getter) else getattr(base_mod, "http_client", None)
            if client is not None:
                response = client.post(self.endpoint, headers=headers, json=payload, timeout=timeout)
            else:
                response = httpx.post(self.endpoint, headers=headers, json=payload, timeout=timeout)
            response.raise_for_status()
            text = response.json()["choices"][0]["message"]["content"]
        except (httpx.HTTPError, KeyError, IndexError) as exc:
            raise ProviderError(f"Groq request failed: {exc}") from exc

        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise ProviderError("Groq returned invalid JSON") from exc