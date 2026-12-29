from ..prompts.registry import SKILL_KEYS


class ValidationError(Exception):
    retryable = True


_QUESTION_TASKS = {"quiz": 10, "retest": 5, "lesson_check": 5}
_LESSON_PARTS = {"objectives", "explanation", "code_examples", "practice", "summary"}


def validate_payload(task: str, payload: dict) -> dict:
    """Validate every AI answer by code before saving or showing it (AI-01 to AI-06)."""
    if not isinstance(payload, dict):
        raise ValidationError("AI output must be a JSON object")

    if task == "topic_match":
        level = payload.get("level")
        if payload.get("skill_key") not in SKILL_KEYS:
            raise ValidationError("topic_match returned an unknown skill_key")
        if type(level) is not int or level not in (1, 2, 3):
            raise ValidationError("topic_match level must be 1, 2 or 3")
        return payload

    if task == "course_draft":
        summary = payload.get("summary")
        if not isinstance(summary, str) or not summary.strip():
            raise ValidationError("course_draft needs a summary")
        validate_payload("lesson_check", payload)  # same rules: 5 questions, 4 options
        return payload

    if task in _QUESTION_TASKS:
        questions = payload.get("questions")
        if not isinstance(questions, list) or len(questions) != _QUESTION_TASKS[task]:
            raise ValidationError(f"{task} must contain exactly {_QUESTION_TASKS[task]} questions")
        for question in questions:
            options = question.get("options")
            if not isinstance(options, list) or len(options) != 4:
                raise ValidationError("Each question must have exactly 4 options")
            correct = question.get("correct_index")
            if not isinstance(correct, int) or not 0 <= correct < 4:
                raise ValidationError("Each question needs exactly one valid correct option")
        return payload

    if task == "outline":
        topics = payload.get("topics")
        if not isinstance(topics, list) or not 4 <= len(topics) <= 6:
            raise ValidationError("Outline must contain 4 to 6 topics")
        return payload

    if task == "lesson":
        content = payload.get("content")
        if not isinstance(content, dict) or not _LESSON_PARTS.issubset(content):
            raise ValidationError("Lesson must contain all five named parts")
        return payload

    if task == "tutor":
        answer = payload.get("answer")
        if not isinstance(answer, str) or not answer.strip() or len(answer) > 4000:
            raise ValidationError("Tutor answer must be non-empty text of at most 4000 characters")
        return payload

    raise ValidationError(f"Unknown generation task: {task}")
