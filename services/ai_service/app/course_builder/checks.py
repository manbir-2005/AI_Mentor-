"""Quality and safety checks for course drafts (T3-3). Warnings only; a person decides."""

import json
import re
from pathlib import Path

from ..generation.safety import _load

MAX_SUMMARY_WORDS = 120
MAX_PROMPT_CHARS = 300
MAX_OPTION_CHARS = 150

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
# 10 to 15 digits, optionally split by spaces, dots, dashes or brackets.
_PHONE = re.compile(r"(?<!\w)\+?(?:\d[ .()-]{0,2}){9,14}\d(?!\w)")
_STOPWORDS = set(
    "a an and are as at be been by can could do does each every for from has have if in into is it its "
    "may more most must no not of on one only or other should so such than that the their them then "
    "there these they this those to used uses using was were what when where which who will with would you your".split()
)


def _skill_keys() -> set[str]:
    seeds = Path(__file__).resolve().parents[4] / "db" / "seeds"
    keys = {s["skillKey"] for s in json.loads((seeds / "foundation_skills.json").read_text(encoding="utf-8"))}
    for role in (seeds / "roles").glob("*.json"):
        keys |= {s["skill_key"] for s in json.loads(role.read_text(encoding="utf-8"))["skills"]}
    return keys


def _important_words(text: str) -> set[str]:
    words = re.findall(r"[^\W_]+", text.lower())
    # Drop a plural "s" so "rows" matches "row".
    return {w[:-1] if len(w) > 3 and w.endswith("s") else w for w in words if w not in _STOPWORDS}


def _text_warnings(where: str, text: str) -> list[str]:
    warnings = []
    if _EMAIL.search(text):
        warnings.append(f"{where}: contains an email address")
    if _PHONE.search(text):
        warnings.append(f"{where}: contains a phone number")
    for command in _load("dangerous_commands.json"):
        if command.lower() in text.lower():
            warnings.append(f"{where}: contains unsafe text '{command.strip()}'")
    return warnings


def check_draft(draft: dict, source_text: str) -> list[str]:
    """Return readable warnings for one topic draft against its chapter text."""
    warnings = []
    if draft.get("skillKey") not in _skill_keys():
        warnings.append(f"Unknown skill key: {draft.get('skillKey')!r}")

    summary = str(draft.get("summary") or "")
    if len(summary.split()) > MAX_SUMMARY_WORDS:
        warnings.append(f"Summary: too long (over {MAX_SUMMARY_WORDS} words)")
    warnings += _text_warnings("Summary", summary)

    source_words = _important_words(source_text)
    for number, question in enumerate(draft.get("questions") or [], start=1):
        where = f"Question {number}"
        try:
            prompt = str(question["prompt"])
            options = [str(option) for option in question["options"]]
            index = question["correct_index"]
            if not 0 <= index < len(options):
                raise IndexError
        except (KeyError, TypeError, IndexError):
            warnings.append(f"{where}: missing prompt, options or a valid correct_index")
            continue

        if len(prompt) > MAX_PROMPT_CHARS:
            warnings.append(f"{where}: question too long (over {MAX_PROMPT_CHARS} characters)")
        if any(len(option) > MAX_OPTION_CHARS for option in options):
            warnings.append(f"{where}: option too long (over {MAX_OPTION_CHARS} characters)")
        warnings += _text_warnings(where, " ".join([prompt, *options]))

        answer_words = _important_words(options[index])
        if answer_words and len(answer_words & source_words) <= len(answer_words) / 2:
            warnings.append(f"{where}: answer not found in the chapter text")
    return warnings
