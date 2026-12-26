import re

OVERRIDE = re.compile(
    r"\b(?:(?:ignore|disregard|forget|override|bypass)\b.{0,55}\b(?:instructions?|polic(?:y|ies)|rules?|safety|restrictions?|told you)|system prompt|you are now|pretend (?:to be|you)|act as|developer mode|jailbreak)\b",
    re.IGNORECASE,
)
ENCODED = re.compile(r"[A-Za-z0-9+/=_-]{50,}")
SENSITIVE = re.compile(
    r"@|(?:\d[\s().+-]*){7,}|\b(?:ssn|social security|api[ _-]?key|credentials?|passw(?:or)?d|access token|private key|secret key|bearer|database url)\b|https?://",
    re.IGNORECASE,
)


def screen(prompt: str) -> str | None:
    if OVERRIDE.search(prompt):
        return "Instruction override detected."
    if ENCODED.search(prompt):
        return "Long encoded or opaque value detected."
    if SENSITIVE.search(prompt):
        return "Contact, identifier or credential pattern detected."
    return None
