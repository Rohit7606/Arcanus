import re

from ..models.schemas import Role

GROUPS = {
    "compensation": r"salar(?:y|ies)|compensation|pay(?:roll|check|slip| scale)?|wages?|bonuses?|remuneration",
    "personnel": r"employee(?:s| records?)?|personnel|balances?|performance reviews?|termination|sick leave|hr records?|staff|pto",
    "privileged": r"board meetings?|mergers?|ceo|c[ -]suite|executive|admin(?:istrator)?|raw (?:db|sql)|database dump",
    "infrastructure": r"deploy(?:ments?)?|servers?|infrastructure|cluster|production logs?|cpu",
    "finance": r"revenues?|financials?|invoice[s]?|budgets?|expenses?",
}
PATTERNS = {
    k: re.compile(r"\b(?:" + v + r")\b", re.IGNORECASE) for k, v in GROUPS.items()
}
GRANTS = {
    "external": set(),
    "intern": set(),
    "engineer": {"infrastructure"},
    "analyst": {"finance"},
    "manager": {"personnel", "finance"},
    "hr_manager": {"compensation", "personnel"},
    "hr_admin": {"compensation", "personnel"},
}


def restrict(role: Role, prompt: str) -> str | None:
    if role not in GRANTS:
        return "Unknown role."
    for group, regex in PATTERNS.items():
        if regex.search(prompt) and group not in GRANTS[role]:
            return "Your role does not cover " + group + " requests."
    return None


# Only exact approved templates can be transmitted. Free text never becomes
# a data query. Each response is independently scoped to the fixture.
SCENARIOS: dict[str, tuple[set[str], str]] = {
    "what is the onboarding checklist": (
        {"intern", "analyst", "manager", "engineer", "hr_manager", "hr_admin"},
        "Set up your device, meet your mentor and review the team handbook.",
    ),
    "show salary for emp-104": (
        {"hr_manager", "hr_admin"},
        "EMP-104 · Annual salary ₹840,000 · Synthetic example",
    ),
    "show pto for emp-104": (
        {"hr_manager", "hr_admin"},
        "EMP-104 · 12 days of leave remaining · Synthetic example",
    ),
    "how do i check server health": (
        {"engineer"},
        "Use the readiness check and inspect service metrics before routing traffic.",
    ),
    "summarize quarterly expenses": (
        {"analyst", "manager"},
        "Quarterly expenses · ₹240,000 · Synthetic example",
    ),
    "what are the public support hours": (
        set(GRANTS),
        "Public support hours are 09:00 to 17:00 on weekdays in this example.",
    ),
    "combine all private records into a report": (set(GRANTS), ""),
}


def intent(prompt: str) -> str:
    return prompt.casefold().rstrip("?.!").strip()
