import json
import httpx

from ..config import settings
from . import base as base_mod
from .base import Provider, ProviderError


class GeminiProvider(Provider):
    """Primary provider. Uses a shared HTTP client behind the shared provider interface."""

    name = "gemini"
    endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    def generate(self, prompt: str, task: str, timeout: float) -> dict:
        if not settings.gemini_api_key:
            raise ProviderError("GEMINI_API_KEY is not configured", retryable=False)
        url = self.endpoint.format(model=settings.gemini_model)
        headers = {"x-goog-api-key": settings.gemini_api_key}
        payload = {"contents": [{"parts": [{"text": prompt}]}]}
        try:
            # Key in a header, not the URL: httpx error messages quote the URL.
            getter = getattr(base_mod, "get_http_client", None)
            client = getter() if callable(getter) else getattr(base_mod, "http_client", None)
            if client is not None:
                response = client.post(url, headers=headers, json=payload, timeout=timeout)
            else:
                response = httpx.post(url, headers=headers, json=payload, timeout=timeout)
            response.raise_for_status()
            text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
        except (httpx.HTTPError, KeyError, IndexError) as exc:
            raise ProviderError(f"Gemini request failed: {exc}") from exc

        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise ProviderError("Gemini returned invalid JSON") from exc