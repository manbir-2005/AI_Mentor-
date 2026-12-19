import re
import time
from dataclasses import dataclass, field

from ..config import settings
from ..prompts import build_prompt
from ..providers import get_backup, get_primary
from ..providers.base import ProviderError
from ..schemas import GenerationRequest, GenerationResult
from .safety import check_safety
from .validator import validate_payload

_REJECTION_PREFIX = "\nYour previous answer was rejected:"
_REJECTION_RE = re.compile(r"\nYour previous answer was rejected:.*$", re.DOTALL)


class GenerationError(Exception):
    def __init__(self, message: str, details: list[str] | None = None):
        super().__init__(message)
        self.details = details or []


@dataclass
class _AttemptLog:
    failures: list[str] = field(default_factory=list)


def _with_latest_rejection(base_prompt: str, reason: str) -> str:
    cleaned = _REJECTION_RE.sub("", base_prompt)
    suffix = reason.strip()
    if request_hint := _task_hint_from_prompt(cleaned):
        if "exactly 10 questions" not in suffix.lower() and "quiz" in request_hint:
            suffix = f"{suffix} (return exactly 10 questions)"
    return f"{cleaned}{_REJECTION_PREFIX} {suffix}"


def _task_hint_from_prompt(prompt: str) -> str:
    first_line = prompt.splitlines()[0].lower() if prompt else ""
    return first_line


def generate(request: GenerationRequest, budget_seconds: float | None = None) -> GenerationResult:
    """Retry 3 times, switch to backup, then show a friendly failure (AI-07 to AI-09).

    Every attempt shares one time budget (NFR-03): the caller's deadline, capped at the
    service limit, so retries stop once nobody is waiting for the answer.
    """
    base_prompt = build_prompt(request)
    log = _AttemptLog()
    budget = min(budget_seconds or settings.timeout_seconds, settings.timeout_seconds)
    deadline = time.monotonic() + budget

    providers = [
        (get_primary(), False),
        (get_backup(), True),
    ]

    for provider, is_backup in providers:
        attempt_prompt = base_prompt
        for _ in range(settings.max_retries + 1):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise GenerationError("Try again in a moment", log.failures + ["time budget spent"])
            try:
                raw = provider.generate(attempt_prompt, request.task, timeout=remaining)
                data = validate_payload(request.task, raw)
                check_safety(data)
                provider_name = "backup" if is_backup else provider.name
                return GenerationResult(
                    success=True,
                    data=data,
                    prompt_version=request.prompt_version,
                    provider=provider_name,
                )
            except ProviderError as exc:
                log.failures.append(f"{provider.name}: {exc}")
                attempt_prompt = base_prompt
                if not getattr(exc, "retryable", True):
                    break
            except Exception as exc:  # noqa: BLE001 - validation/safety failures are retryable
                log.failures.append(f"{provider.name}: {exc}")
                attempt_prompt = _with_latest_rejection(base_prompt, str(exc))

    raise GenerationError("Try again in a moment", log.failures)