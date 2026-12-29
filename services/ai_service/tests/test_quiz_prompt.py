import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import pytest  # noqa: E402
import score_quiz_prompt as scorer  # noqa: E402

from app.prompts import build_prompt  # noqa: E402
from app.schemas import GenerationRequest  # noqa: E402


def _request(task: str, level: int = 1, version: str = "v2") -> GenerationRequest:
    return GenerationRequest(task=task, skillKey="sql", level=level, promptVersion=version)


def test_quiz_prompt_v1_preserves_original_instructions():
    text = build_prompt(_request("quiz", version="v1"))
    assert "10 MCQ questions" in text
    assert "options[4]" in text
    assert "correct_index" in text
    assert "Difficulty:" not in text


def test_quiz_prompt_v2_has_improved_rules():
    text = build_prompt(_request("quiz"))
    assert "exactly 10" in text
    assert "exactly 4 options" in text
    assert "correct_index" in text
    assert "Beginner" in text
    assert "no markdown" in text


@pytest.mark.parametrize("level,label", [(1, "Beginner"), (2, "Intermediate"), (3, "Advanced")])
def test_v2_difficulty_changes_with_level(level, label):
    assert label in build_prompt(_request("quiz", level))


def test_retest_prompt_asks_for_five():
    assert "exactly 5" in build_prompt(_request("retest"))


def test_prompt_carries_no_personal_fields():
    assert "email" not in build_prompt(_request("quiz")).lower()


def test_unsupported_prompt_version_is_rejected():
    with pytest.raises(ValueError, match="Unsupported prompt version"):
        build_prompt(_request("quiz", version="v3"))


def test_golden_set_has_60_valid_questions():
    blocks = list(scorer.iter_golden(scorer.load_golden()))
    assert {(skill, level) for skill, level, _ in blocks} == {
        (skill, level) for skill in ("sql", "python_basics") for level in (1, 2, 3)
    }
    for skill, level, questions in blocks:
        assert scorer.check_quiz(questions, 10) == [], f"{skill} level {level}"
    prompts = [q["prompt"] for _, _, questions in blocks for q in questions]
    assert len(prompts) == len(set(prompts)) == 60


@pytest.mark.parametrize("version", ["v1", "v2"])
def test_scorer_passes_mock_quiz(version):
    questions = scorer.load_golden()["skills"]["sql"]["levels"]["1"]["questions"]
    result = scorer.score_skill("sql", 1, questions, live=False, prompt_version=version)
    assert result["score"] == 100.0


def test_scorer_catches_bad_quizzes():
    good = scorer.load_golden()["skills"]["sql"]["levels"]["1"]["questions"]
    assert scorer.check_quiz(good[:9], 10)

    duplicate = [dict(q) for q in good]
    duplicate[0]["options"] = ["A", "A", "B", "C"]
    assert any("duplicate options" in p for p in scorer.check_quiz(duplicate, 10))

    bad_index = [dict(q) for q in good]
    bad_index[0]["correct_index"] = True
    assert any("correct_index" in p for p in scorer.check_quiz(bad_index, 10))
