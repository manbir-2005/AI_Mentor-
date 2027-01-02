from ..config import settings
from .base import Provider
from .gemini import GeminiProvider
from .groq import GroqProvider
from .mock import MockProvider
from .ollama import OllamaProvider

PROVIDERS = {
    "mock": MockProvider,
    "gemini": GeminiProvider,
    "groq": GroqProvider,
    "ollama": OllamaProvider,
}

# A real mode never falls back to the mock: made-up answers would be saved as real lessons and scores.
# Without a key for the backup, the caller gets the normal "try again in a moment".
_BACKUPS = {
    "mock": MockProvider,
    "gemini": GroqProvider,
    "groq": GeminiProvider,
    "ollama": GroqProvider,
}


def get_primary(mode: str | None = None) -> Provider:
    mode = (mode or settings.provider_mode).lower()
    if mode not in PROVIDERS:
        raise ValueError(f"Unknown AI_PROVIDER_MODE: {mode}")
    return PROVIDERS[mode]()


def get_backup(mode: str | None = None) -> Provider:
    return _BACKUPS[(mode or settings.provider_mode).lower()]()
