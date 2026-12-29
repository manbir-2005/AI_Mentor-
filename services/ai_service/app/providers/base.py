import threading
from abc import ABC, abstractmethod

import httpx


class ProviderError(Exception):
    def __init__(self, message: str, retryable: bool = True):
        super().__init__(message)
        self.retryable = retryable


class Provider(ABC):
    name = "base"

    @abstractmethod
    def generate(self, prompt: str, task: str, timeout: float) -> dict:
        """Return raw provider JSON within `timeout` seconds. Validation happens in the generation layer."""


_client: httpx.Client | None = None
_lock = threading.Lock()


def get_http_client() -> httpx.Client:
    """One pooled client for every provider call (keep-alive: no new TCP + TLS handshake per call)."""
    global _client
    with _lock:
        if _client is None or _client.is_closed:
            _client = httpx.Client()
        return _client


def close_http_client() -> None:
    """Called on app shutdown; the next call opens a fresh client."""
    global _client
    with _lock:
        if _client is not None:
            _client.close()
            _client = None
