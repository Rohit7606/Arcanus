"""Use an isolated store and a stub adapter. No hosted credentials or traffic."""

import secrets

from fastapi.testclient import TestClient

from app import main
from app.core.db import Store
from app.models.schemas import Recommendation


def test_operator_identity_and_consent(tmp_path, monkeypatch):
    secret = secrets.token_urlsafe(32)
    for name, val in {
        "ARC_MODE": "groq",
        "ARC_ACCESS_KEY": secret,
        "GROQ_API_KEY": "fixture",
        "ARC_ROLE": "hr_manager",
        "ARC_DATABASE_URL": "postgresql://offline.invalid/example",
    }.items():
        monkeypatch.setenv(name, val)
    local = Store(str(tmp_path / "fixture.sqlite"), "groq")
    called = []

    def setup():
        local.pg = False

    async def recommend(text):
        called.append(text)
        return Recommendation(action="ALLOW", threat_score=24)

    monkeypatch.setattr(main.layer3_judge, "initialize", setup)
    monkeypatch.setattr(main.layer3_judge, "recommend", recommend)
    local.pg = True
    monkeypatch.setattr(main, "Store", lambda *args: local)
    with TestClient(main.create_app()) as c:
        path = "/api/v1/session"
        assert c.post(path, json={"persona": "hr_manager"}).status_code == 401
        assert (
            c.post(path, json={"access_key": secrets.token_urlsafe(32)}).status_code
            == 401
        )
        data = c.post(path, json={"access_key": secret}).json()
        assert data["role"] == "hr_manager"
        h = {"x-arcanus-session": data["token"]}
        q = {"prompt": "Show salary for EMP-104"}
        url = "/api/v1/firewall/evaluate"
        assert c.post(url, json=q, headers=h).json()["action"] == "BLOCK"
        assert not called
        result = c.post(url, json={**q, "consent": True}, headers=h).json()
        assert called == ["show salary for [employee]"]
        assert result["action"] == "ALLOW" and result["response_text"] is None
        assert result["threat_score"] == 24
        activity = c.get(path, headers=h)
        assert len(activity.json()["events"]) == 2
        assert "salary" not in activity.text and secret not in activity.text
