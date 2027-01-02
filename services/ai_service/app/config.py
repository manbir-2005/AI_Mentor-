import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    provider_mode: str = os.getenv("AI_PROVIDER_MODE", "mock")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    groq_api_key: str = os.getenv("GROQ_API_KEY", "")
    ollama_url: str = os.getenv("OLLAMA_URL", "http://localhost:11434")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    groq_model: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
    ollama_model: str = os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b")
    prompt_version: str = os.getenv("PROMPT_VERSION", "v2")
    max_retries: int = int(os.getenv("AI_MAX_RETRIES", "3"))
    timeout_seconds: int = int(os.getenv("AI_REQUEST_TIMEOUT_SECONDS", "60"))


settings = Settings()
