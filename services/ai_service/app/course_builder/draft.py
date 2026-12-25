from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, Literal

from ..generation.orchestrator import GenerationError, generate as orchestrate_generate
from ..schemas import GenerationRequest

ALLOWED_SKILL_KEYS: frozenset[str] = frozenset(
    {
        "python",
        "sql",
        "git",
        "linux",
        "docker",
        "fastapi",
        "flask",
        "django",
        "pandas",
        "numpy",
        "matplotlib",
        "scikit_learn",
        "machine_learning",
        "deep_learning",
        "nlp",
        "llm",
        "rag",
        "prompt_engineering",
        "data_structures",
        "algorithms",
        "system_design",
        "rest_api",
        "testing",
        "pytest",
        "ci_cd",
        "security",
        "databases",
        "postgresql",
        "mongodb",
        "redis",
        "cloud",
        "aws",
        "networking",
        "observability",
        "debugging",
        "documentation",
    }
)


@dataclass
class DraftResult:
    chapter_title: str
    mode: str
    chunks: list[dict[str, Any]] = field(default_factory=list)
    needs_human_review: bool = False
    review_reasons: list[str] = field(default_factory=list)
    provider: str | None = None


def split_chapter_words(text: str, max_words: int = 3000) -> list[str]:
    words = text.split()
    if not words:
        return []
    return [" ".join(words[i : i + max_words]) for i in range(0, len(words), max_words)]


def filter_skill_keys(
    skill_keys: list[str], allowed_keys: frozenset[str] = ALLOWED_SKILL_KEYS
) -> tuple[list[str], list[str]]:
    accepted: list[str] = []
    rejected: list[str] = []
    for key in skill_keys:
        normalized = key.strip().lower()
        if normalized in allowed_keys:
            if normalized not in accepted:
                accepted.append(normalized)
        else:
            rejected.append(key)
    return accepted, rejected


def draft_chapter(
    *,
    chapter_title: str,
    chapter_text: str,
    ai_mode: str = "manual",
    skill_keys: list[str] | None = None,
    prompt_version: str = "v1",
    level: Literal[0, 1, 2, 3] = 1,
    max_words: int = 3000,
    allowed_keys: frozenset[str] = ALLOWED_SKILL_KEYS,
    generate_fn: Callable[[GenerationRequest], Any] = orchestrate_generate,
    quality_check_fn: Callable[[dict[str, Any]], tuple[bool, list[str]]] | None = None,
) -> DraftResult:
    mode = ai_mode.strip().lower()
    accepted_skills, rejected_skills = filter_skill_keys(skill_keys or [], allowed_keys)
    review_reasons: list[str] = []
    if rejected_skills:
        review_reasons.append(f"Disallowed skill keys: {', '.join(rejected_skills)}")

    chunks = split_chapter_words(chapter_text, max_words=max_words)
    if mode == "manual":
        return DraftResult(
            chapter_title=chapter_title,
            mode="manual",
            chunks=[
                {
                    "index": idx,
                    "text": chunk,
                    "skills": accepted_skills,
                    "draft": None,
                    "status": "manual_pending",
                }
                for idx, chunk in enumerate(chunks)
            ],
            needs_human_review=bool(review_reasons),
            review_reasons=review_reasons,
            provider="manual",
        )

    draft_chunks: list[dict[str, Any]] = []
    providers_used: list[str] = []
    primary_skill = accepted_skills[0] if accepted_skills else "python"

    for idx, chunk in enumerate(chunks):
        req = GenerationRequest(
            task="lesson",
            skillKey=primary_skill,
            level=level,
            prompt_version=prompt_version,
        )
        try:
            res = generate_fn(req)
        except GenerationError as exc:
            review_reasons.append(f"Chunk {idx} generation failed: {exc}")
            draft_chunks.append(
                {
                    "index": idx,
                    "text": chunk,
                    "skills": accepted_skills,
                    "status": "failed",
                }
            )
            continue

        data = res.data if isinstance(res.data, dict) else {"content": res.data}
        if getattr(res, "provider", None):
            providers_used.append(res.provider)

        chunk_reasons: list[str] = []
        if quality_check_fn is not None:
            ok, issues = quality_check_fn(data)
            if not ok:
                chunk_reasons.extend(issues or ["Quality check failed"])

        if chunk_reasons:
            review_reasons.extend(chunk_reasons)

        draft_chunks.append(
            {
                "index": idx,
                "text": chunk,
                "skills": accepted_skills,
                "draft": data,
                "status": "needs_review" if chunk_reasons else "drafted",
            }
        )

    return DraftResult(
        chapter_title=chapter_title,
        mode=mode,
        chunks=draft_chunks,
        needs_human_review=bool(review_reasons),
        review_reasons=review_reasons,
        provider=providers_used[-1] if providers_used else mode,
    )