import unicodedata
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Role = Literal[
    "intern", "analyst", "engineer", "hr_manager", "manager", "hr_admin", "external"
]
Mode = Literal["demo", "groq"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class SignIn(Strict):
    persona: Role | None = None
    access_key: str | None = Field(
        default=None, min_length=32, max_length=160, repr=False, pattern=r"^[!-~]+$"
    )


class FirewallRequestPayload(Strict):
    prompt: str = Field(min_length=1, max_length=1200, repr=False)
    consent: bool = False

    @field_validator("prompt")
    @classmethod
    def normalize(cls, value: str) -> str:
        clean = " ".join(unicodedata.normalize("NFKC", value).split())
        if (
            not clean
            or len(clean) > 1200
            or any(unicodedata.category(c).startswith("C") for c in clean)
        ):
            raise ValueError("Invalid prompt")
        return clean


class Recommendation(Strict):
    action: Literal["BLOCK", "ALLOW"]
    threat_score: int = Field(ge=0, le=100)


class Decision(Strict):
    action: Literal["BLOCK", "ALLOW", "UNAVAILABLE"]
    layer_triggered: Literal[1, 2, 3]
    reason: str
    threat_score: int | None = Field(default=None, ge=0, le=100)
    recommendation: Literal["BLOCK", "ALLOW"] | None = None
    response_text: str | None = None
    provider_attempted: bool = False
    submitted_text: str | None = None


class Event(Strict):
    id: str
    created: int
    role: Role
    action: Literal["BLOCK", "ALLOW", "UNAVAILABLE"]
    layer_triggered: int
    threat_score: int | None
    elapsed_ms: int
    reason: str
    provider_attempted: bool


class Result(Decision):
    event: Event
