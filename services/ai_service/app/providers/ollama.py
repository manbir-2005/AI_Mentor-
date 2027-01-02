import json

import httpx

from ..config import settings
from . import base as base_mod
from .base import Provider, ProviderError


class OllamaProvider(Provider):
    """Local CPU/GPU provider via Ollama. Uses the shared HTTP client with no API key."""

    name = "ollama"

    def generate(self, prompt: str, task: str, timeout: float) -> dict:
        endpoint = f"{settings.ollama_url.rstrip('/')}/api/chat"
        payload = {
            "model": settings.ollama_model,
            "messages": [{"role": "user", "content": prompt}],
            "stream": False,
            "format": "json",
        }
        try:
            response = base_mod.get_http_client().post(endpoint, json=payload, timeout=timeout)
            response.raise_for_status()
            text = response.json()["message"]["content"]
        except (httpx.HTTPError, KeyError, TypeError) as exc:
            raise ProviderError(f"Ollama request failed: {exc}") from exc

        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise ProviderError("Ollama returned invalid JSON") from exc
