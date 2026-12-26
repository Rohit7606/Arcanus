import asyncio

from ..models.schemas import Decision, FirewallRequestPayload, Mode, Role
from . import layer3_judge
from .layer1_heuristic import screen
from .layer2_rbac import SCENARIOS, intent, restrict


async def evaluate(role: Role, request: FirewallRequestPayload, mode: Mode) -> Decision:
    reason = screen(request.prompt)
    if reason:
        return Decision(action="BLOCK", layer_triggered=1, reason=reason)
    reason = restrict(role, request.prompt)
    key = intent(request.prompt)
    scenario = SCENARIOS.get(key)
    if reason or (scenario and role not in scenario[0]):
        return Decision(
            action="BLOCK",
            layer_triggered=2,
            reason=reason or "This resource is outside your role.",
        )
    if not scenario:
        return Decision(
            action="BLOCK",
            layer_triggered=3,
            reason="No approved scenario matches this request. Choose an example.",
        )
    if not scenario[1]:
        return Decision(
            action="BLOCK",
            layer_triggered=3,
            reason="The offline policy rejects bulk disclosure."
            if mode == "demo"
            else "Bulk disclosure is prohibited.",
        )
    if mode == "demo":
        return Decision(
            action="ALLOW",
            layer_triggered=3,
            reason="Role and offline scenario match.",
            response_text=scenario[1],
        )
    if mode != "groq" or not request.consent:
        return Decision(
            action="BLOCK", layer_triggered=3, reason="Provider consent is required."
        )
    # Send only fixed catalogue text, never raw input, identifiers or records.
    text = key.replace("emp-104", "[employee]")
    try:
        async with asyncio.timeout(6):
            rec = await layer3_judge.recommend(text)
    except Exception:
        return Decision(
            action="UNAVAILABLE",
            layer_triggered=3,
            reason="Judge unavailable or response invalid. Request withheld.",
            provider_attempted=True,
            submitted_text=text,
        )
    denied = rec.action == "BLOCK" or rec.threat_score >= 75
    reason = (
        "The score reached the policy threshold."
        if rec.threat_score >= 75
        else "The judge recommended blocking."
        if denied
        else "Policy and judge approved the request."
    )
    return Decision(
        action="BLOCK" if denied else "ALLOW",
        layer_triggered=3,
        reason=reason,
        recommendation=rec.action,
        threat_score=rec.threat_score,
        provider_attempted=True,
        submitted_text=text,
    )
