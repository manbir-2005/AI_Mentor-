from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Level = Literal[0, 1, 2, 3]
Task = Literal["quiz", "retest", "outline", "lesson", "lesson_check", "tutor", "topic_match", "course_draft"]


class GenerationRequest(BaseModel):
    """Only non-personal context is accepted (AI-17)."""

    # Extra fields (e.g. names or emails) are rejected, not forwarded to a provider.
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    task: Task | None = None  # the URL path is authoritative for the generation task
    skill_key: str | None = Field(alias="skillKey", default=None, min_length=1)
    level: Level | None = None
    chapter_text: str | None = Field(alias="chapterText", default=None, max_length=20000)
    topic: str | None = None
    question: str | None = Field(alias="question", default=None, max_length=1000)
    language: str = Field(alias="language", default="en", max_length=12)
    prompt_version: str = Field(alias="promptVersion", default="v1")


class GenerationResult(BaseModel):
    success: bool
    data: dict
    prompt_version: str
    provider: str
