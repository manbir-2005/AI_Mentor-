from dataclasses import replace
import json

import app.config as cfg_mod
from app.config import settings
from app.providers import base as base_mod
from app.providers import gemini as gemini_mod
from app.providers import groq as groq_mod
from app.providers.gemini import GeminiProvider
from app.providers.groq import GroqProvider


class _R:
    def __init__(self, d): self._d = d
    def raise_for_status(self): return None
    def json(self): return self._d


class _C:
    def __init__(self, d): self._d = d; self.calls = []
    def post(self, url, **kw): self.calls.append({"url": url, **kw}); return _R(self._d)


def test_shared_client_and_headers(monkeypatch):
    gp = {"candidates": [{"content": {"parts": [{"text": json.dumps({"topics": ["A", "B", "C", "D"]})}]}}]}
    qp = {"choices": [{"message": {"content": json.dumps({"topics": ["A", "B", "C", "D"]})}}]}
    c1 = _C(gp)
    monkeypatch.setattr(base_mod, "get_http_client", lambda: c1, raising=False)
    monkeypatch.setattr(base_mod, "http_client", c1, raising=False)
    s1 = replace(settings, gemini_api_key="k1")
    monkeypatch.setattr(cfg_mod, "settings", s1)
    monkeypatch.setattr(gemini_mod, "settings", s1, raising=False)
    GeminiProvider().generate("p", "outline", timeout=4.5)
    assert c1.calls[0]["headers"]["x-goog-api-key"] == "k1" and "key=" not in c1.calls[0]["url"] and c1.calls[0]["timeout"] == 4.5
    c2 = _C(qp)
    monkeypatch.setattr(base_mod, "get_http_client", lambda: c2, raising=False)
    monkeypatch.setattr(base_mod, "http_client", c2, raising=False)
    s2 = replace(settings, groq_api_key="k2")
    monkeypatch.setattr(cfg_mod, "settings", s2)
    monkeypatch.setattr(groq_mod, "settings", s2, raising=False)
    GroqProvider().generate("p", "outline", timeout=3.2)
    assert c2.calls[0]["timeout"] == 3.2

def test_one_real_pooled_client_is_shared_and_used(monkeypatch):
    """Not a fake: base.py owns one httpx.Client (keep-alive), and both providers post through it."""
    import httpx

    first = base_mod.get_http_client()
    assert isinstance(first, httpx.Client)
    assert base_mod.get_http_client() is first
    gp = {"candidates": [{"content": {"parts": [{"text": json.dumps({"topics": ["A", "B", "C", "D"]})}]}}]}
    calls = []
    monkeypatch.setattr(first, "post", lambda url, **kw: calls.append(url) or _R(gp))
    s1 = replace(settings, gemini_api_key="k1")
    monkeypatch.setattr(gemini_mod, "settings", s1, raising=False)
    GeminiProvider().generate("p", "outline", timeout=2)
    assert len(calls) == 1


def test_client_is_closed_on_shutdown_and_reopened_after():
    from fastapi.testclient import TestClient

    from app.main import app

    client = base_mod.get_http_client()
    with TestClient(app):
        pass
    assert client.is_closed
    assert not base_mod.get_http_client().is_closed
