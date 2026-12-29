from dataclasses import replace
import time
import pytest

import app.config as cfg_mod
from app.config import settings
from app.generation import GenerationError, generate
from app.generation import orchestrator as orch_mod
from app.providers.base import Provider, ProviderError
from app.schemas import GenerationRequest


def test_generate_with_mock_provider():
    request = GenerationRequest(task="outline", skillKey="python", level=2, promptVersion="v1")
    result = generate(request)
    assert result.success is True
    assert result.provider == "mock"
    assert 4 <= len(result.data["topics"]) <= 6


def test_personal_fields_are_rejected():
    try:
        GenerationRequest(task="lesson", skillKey="python", level=1, promptVersion="v1", email="learner@example.com")
    except Exception as exc:
        assert "extra" in str(exc).lower()
    else:
        raise AssertionError("personal data field was accepted")


def test_unknown_task_fails_friendly():
    request = GenerationRequest(task="quiz", skillKey="python", level=1, promptVersion="v1")
    request.task = "unknown"  # type: ignore[assignment]
    try:
        generate(request)
    except GenerationError as exc:
        assert str(exc) == "Try again in a moment"
    else:
        raise AssertionError("unknown task should fail")


class _Rec(Provider):
    def __init__(self, name, items):
        self.name = name
        self._items = list(items)
        self.prompts = []

    def generate(self, prompt, task, timeout):
        self.prompts.append(prompt)
        val = self._items.pop(0)
        if isinstance(val, BaseException):
            raise val
        return val


class _Slow(Provider):
    name = "slow"

    def generate(self, prompt, task, timeout):
        time.sleep(0.3)
        return {"bad": True}


QUIZ = {"questions": [{"question": f"Q{i}?", "options": ["A", "B", "C", "D"], "correct_index": 0} for i in range(10)]}


def _patch_settings(monkeypatch, **overrides):
    updated = replace(settings, **overrides)
    monkeypatch.setattr(cfg_mod, "settings", updated)
    monkeypatch.setattr(orch_mod, "settings", updated, raising=False)


def test_retry_adds_error_line(monkeypatch):
    p = _Rec("p", [{"questions": []}, QUIZ])
    b = _Rec("b", [QUIZ])
    monkeypatch.setattr(orch_mod, "get_primary", lambda: p)
    monkeypatch.setattr(orch_mod, "get_backup", lambda: b)
    _patch_settings(monkeypatch, max_retries=2)
    res = generate(GenerationRequest(task="quiz", skillKey="python", level=1, promptVersion="v1"))
    assert res.success is True and len(p.prompts) == 2
    assert "Your previous answer was rejected" not in p.prompts[0]
    assert "Your previous answer was rejected" in p.prompts[1]
    assert "exactly 10 questions" in p.prompts[1].lower()


def test_three_invalid_keeps_latest_once(monkeypatch):
    bad = {"questions": []}
    p = _Rec("p", [bad, bad, bad, QUIZ])
    b = _Rec("b", [QUIZ])
    monkeypatch.setattr(orch_mod, "get_primary", lambda: p)
    monkeypatch.setattr(orch_mod, "get_backup", lambda: b)
    _patch_settings(monkeypatch, max_retries=3)
    generate(GenerationRequest(task="quiz", skillKey="python", level=1, promptVersion="v1"))
    assert p.prompts[2].count("Your previous answer was rejected:") == 1


def test_backup_clean_prompt_after_primary_fails(monkeypatch):
    bad = {"questions": []}
    p = _Rec("p", [bad, bad, bad])
    b = _Rec("b", [QUIZ])
    monkeypatch.setattr(orch_mod, "get_primary", lambda: p)
    monkeypatch.setattr(orch_mod, "get_backup", lambda: b)
    _patch_settings(monkeypatch, max_retries=2)
    res = generate(GenerationRequest(task="quiz", skillKey="python", level=1, promptVersion="v1"))
    assert res.provider == "b" and len(p.prompts) == 3  # the real provider name, not "backup" and len(b.prompts) == 1
    assert "Your previous answer was rejected" not in b.prompts[0]


def test_provider_error_no_rejection_line(monkeypatch):
    p = _Rec("p", [ProviderError("boom"), QUIZ])
    b = _Rec("b", [QUIZ])
    monkeypatch.setattr(orch_mod, "get_primary", lambda: p)
    monkeypatch.setattr(orch_mod, "get_backup", lambda: b)
    _patch_settings(monkeypatch, max_retries=2)
    generate(GenerationRequest(task="quiz", skillKey="python", level=1, promptVersion="v1"))
    assert "Your previous answer was rejected" not in p.prompts[1]


def test_budget_under_1_5s(monkeypatch):
    s = _Slow()
    monkeypatch.setattr(orch_mod, "get_primary", lambda: s)
    monkeypatch.setattr(orch_mod, "get_backup", lambda: s)
    _patch_settings(monkeypatch, max_retries=10, timeout_seconds=10.0)
    t0 = time.monotonic()
    with pytest.raises(GenerationError):
        generate(
            GenerationRequest(task="quiz", skillKey="python", level=1, promptVersion="v1"),
            budget_seconds=1.0,
        )
    assert time.monotonic() - t0 < 1.5