from app.course_builder.checks import check_draft

SOURCE = (
    "A primary key uniquely identifies each row in a table. "
    "A join combines rows from two tables using a related column."
)


def _question(answer="It uniquely identifies each row", **extra):
    question = {
        "prompt": "What does a primary key do?",
        "options": [answer, "Sorts the table", "Deletes rows", "Hides columns"],
        "correct_index": 0,
    }
    return {**question, **extra}


def _draft(**extra):
    draft = {
        "skillKey": "sql",
        "summary": "A primary key identifies rows and a join combines tables.",
        "questions": [_question()],
    }
    return {**draft, **extra}


def test_good_draft_has_no_warnings():
    assert check_draft(_draft(), SOURCE) == []


def test_bad_draft_gets_every_warning():
    draft = _draft(
        skillKey="cooking",
        summary="Mail someone@example.com or call +91 98765 43210, then run sudo apt. "
        + "word " * 150,
        questions=[_question("Photosynthesis produces glucose inside chloroplasts")],
    )
    warnings = " | ".join(check_draft(draft, SOURCE))
    for expected in ("skill key", "email", "phone", "unsafe", "too long", "not found in the chapter"):
        assert expected in warnings


def test_year_range_is_not_a_phone_number():
    assert check_draft(_draft(summary="Tables from 2019-2024 use a primary key."), SOURCE) == []


def test_broken_question_is_reported_not_crashed():
    draft = _draft(questions=[_question(correct_index=7), "not a question"])
    warnings = check_draft(draft, SOURCE)
    assert len(warnings) == 2
