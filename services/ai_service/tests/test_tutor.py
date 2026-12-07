from app.generation import validate_payload
from app.providers.mock import MockProvider


def test_tutor_generation_and_validation():
    prompt = 'Task: tutor. Context: {"question": "How do I start Docker?", "skillKey": "docker"}'
    payload = MockProvider().generate(prompt, "tutor")
    validated = validate_payload("tutor", payload)
    assert "Docker" in validated["answer"]
    assert len(validated["answer"].split("\n")) >= 3


def test_tutor_answer_must_be_text():
    for bad in ({"answer": ""}, {"answer": 12}, {"reply": "hello"}):
        try:
            validate_payload("tutor", bad)
        except Exception as error:
            assert "answer" in str(error)
        else:
            raise AssertionError(f"accepted invalid tutor payload: {bad}")
