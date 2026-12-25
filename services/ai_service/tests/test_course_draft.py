from dataclasses import dataclass

from app.course_builder.draft import ALLOWED_SKILL_KEYS, draft_chapter, split_chapter_words


@dataclass
class _FakeResult:
    success: bool
    data: dict
    prompt_version: str = "v1"
    provider: str = "mock"


def test_manual_mode_skips_orchestrator_completely():
    calls = []

    def fake_generate(req):
        calls.append(req)
        raise AssertionError("Should not call orchestrator in manual mode")

    long_text = " ".join(["word"] * 3500)
    res = draft_chapter(
        chapter_title="Intro",
        chapter_text=long_text,
        ai_mode="manual",
        skill_keys=["python", "git"],
        generate_fn=fake_generate,
    )

    assert len(calls) == 0
    assert len(res.chunks) == 2
    assert res.needs_human_review is False
    assert all(c["status"] == "manual_pending" for c in res.chunks)


def test_splits_chapter_over_3000_words():
    calls = []

    def fake_generate(req):
        calls.append(req.skill_key)
        return _FakeResult(success=True, data={"summary": "ok"})

    text = " ".join(["token"] * 6500)
    res = draft_chapter(
        chapter_title="Deep Dive",
        chapter_text=text,
        ai_mode="mock",
        skill_keys=["python"],
        generate_fn=fake_generate,
    )

    assert len(calls) == 3
    assert len(res.chunks) == 3
    assert all(len(c["text"].split()) <= 3000 for c in res.chunks)
    assert res.provider == "mock"


def test_rejects_disallowed_skill_keys_for_human_review():
    assert len(ALLOWED_SKILL_KEYS) == 36

    res = draft_chapter(
        chapter_title="Skills Test",
        chapter_text="Short chapter text",
        ai_mode="manual",
        skill_keys=["python", "unknown_custom_skill"],
    )

    assert res.needs_human_review is True
    assert res.chunks[0]["skills"] == ["python"]
    assert any("unknown_custom_skill" in r for r in res.review_reasons)


def test_runs_quality_check_standin_on_mock_draft():
    def fake_generate(req):
        return _FakeResult(success=True, data={"draft": "sample"})

    def fake_t3_3_check(data):
        return False, ["missing_citation"]

    res = draft_chapter(
        chapter_title="Check Test",
        chapter_text="Some chapter text",
        ai_mode="mock",
        skill_keys=["python"],
        generate_fn=fake_generate,
        quality_check_fn=fake_t3_3_check,
    )

    assert res.needs_human_review is True
    assert res.chunks[0]["status"] == "needs_review"
    assert "missing_citation" in res.review_reasons


def test_split_chapter_words_empty():
    assert split_chapter_words("   ") == []