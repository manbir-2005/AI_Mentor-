import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.generation.validator import ValidationError, validate_payload
from app.main import app
from app.prompts import build_prompt
from app.prompts.registry import SKILL_KEYS
from app.providers.mock import MockProvider
from app.schemas import GenerationRequest

CHAPTER = "A SELECT statement reads rows from a table. WHERE filters those rows."


def _request(task):
    return GenerationRequest(task=task, chapterText=CHAPTER)


def test_topic_match_lists_all_36_seed_skill_keys():
    seeds = Path(__file__).resolve().parents[3] / "db" / "seeds"
    found = set()
    for path in seeds.rglob("*.json"):
        found |= set(re.findall(r'"(?:skill_key|skillKey)"\s*:\s*"([^"]+)"', path.read_text(encoding="utf-8")))
    assert set(SKILL_KEYS) == found
    assert len(SKILL_KEYS) == 36
    text = build_prompt(_request("topic_match"))
    assert all(key in text for key in SKILL_KEYS)


@pytest.mark.parametrize("task", ["topic_match", "course_draft"])
def test_course_prompt_uses_only_the_chapter(task):
    text = build_prompt(_request(task))
    assert CHAPTER in text
    assert "Use ONLY the chapter text" in text
    assert "JSON" in text


@pytest.mark.parametrize("task", ["topic_match", "course_draft"])
def test_mock_output_is_valid(task):
    payload = MockProvider().generate(build_prompt(_request(task)), task)
    assert validate_payload(task, payload) == payload


def test_unknown_skill_key_is_rejected():
    with pytest.raises(ValidationError):
        validate_payload("topic_match", {"skill_key": "cooking", "level": 1})


def test_missing_chapter_text_returns_422():
    response = TestClient(app).post("/generate/course_draft", json={})
    assert response.status_code == 422
