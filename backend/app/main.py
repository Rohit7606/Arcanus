import asyncio
import os
import secrets
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import TypeAdapter
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .core import layer3_judge
from .core.db import TTL, Store
from .core.policy import evaluate
from .models.schemas import Event, FirewallRequestPayload, Mode, Result, Role, SignIn


def problem(code: int) -> JSONResponse:
    return JSONResponse(
        {
            "error": {
                400: "Invalid request.",
                401: "Session expired or access denied.",
                403: "Access denied.",
                413: "Request too large.",
                415: "JSON required.",
                422: "Check your input.",
                429: "Request limit reached. Try later.",
            }.get(code, "Service unavailable. No permission granted.")
        },
        status_code=code,
        headers={"Cache-Control": "no-store"},
    )


def create_app() -> FastAPI:
    mode = TypeAdapter(Mode).validate_python(os.getenv("ARC_MODE", "demo"))
    live = mode == "groq"
    secret = os.environ.get("ARC_ACCESS_KEY", "")
    role = TypeAdapter(Role).validate_python(os.getenv("ARC_ROLE", "intern"))
    url = (
        os.getenv("ARC_DATABASE_URL", "arcanus.sqlite3")
        if live
        else os.getenv("ARC_DEMO_DB", "arcanus.sqlite3")
    )
    store = Store(url, mode)
    if store.pg != live or (
        live
        and (not os.getenv("GROQ_API_KEY") or len(secret) < 32 or not secret.isascii())
    ):
        raise RuntimeError("Invalid gateway configuration")
    slots = asyncio.Semaphore(8)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if live:
            await run_in_threadpool(layer3_judge.initialize)
        await run_in_threadpool(store.check)

        async def clean() -> None:
            while True:
                await asyncio.sleep(60)
                try:
                    await run_in_threadpool(store.check)
                except Exception:
                    app.state.ready = False

        task = asyncio.create_task(clean())
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    app = FastAPI(title="Arcanus", lifespan=lifespan, debug=False)
    app.state.store = store
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        return problem(422)

    @app.exception_handler(HTTPException)
    async def failure(request: Request, exc: HTTPException) -> JSONResponse:
        return problem(exc.status_code)

    @app.middleware("http")
    async def guard(request: Request, call_next: Any) -> Any:
        if request.headers.get("origin") or request.url.query:
            return problem(403)
        try:
            if request.method == "POST":
                if (
                    request.headers.get("content-type", "").split(";")[0]
                    != "application/json"
                ):
                    return problem(415)
                if int(request.headers.get("content-length", "8193")) > 8192:
                    return problem(413)
                if len(await request.body()) > 8192:
                    return problem(413)
            response = await call_next(request)
            response.headers["Cache-Control"] = "no-store"
            return response
        except Exception:
            return problem(503)

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "up"}

    @app.get("/ready")
    def ready() -> dict[str, str]:
        store.check()
        return {"mode": mode, "status": "ready"}

    def session(r: Request) -> str:
        return r.headers.get("x-arcanus-session", "")[:64]

    @app.post("/api/v1/session")
    def login(body: SignIn, request: Request) -> dict[str, str | int]:
        if live:
            if (
                body.persona
                or not body.access_key
                or not secrets.compare_digest(secret, body.access_key)
            ):
                raise HTTPException(401)
            selected = role
        else:
            if body.access_key or not body.persona:
                raise HTTPException(422)
            selected = body.persona
        token = store.create(selected, session(request))
        return {
            "expires": int(time.time()) + TTL,
            "token": token,
            "role": selected,
            "mode": mode,
        }

    @app.get("/api/v1/session")
    def activity(request: Request) -> dict[str, Any]:
        return store.history(session(request))

    @app.delete("/api/v1/session")
    def logout(request: Request) -> dict[str, bool]:
        store.end(session(request))
        return {"deleted": True}

    @app.post("/api/v1/firewall/evaluate")
    async def evaluate_prompt(body: FirewallRequestPayload, request: Request) -> Result:
        token = session(request)
        if slots.locked():
            raise HTTPException(429)
        async with slots:
            selected = await run_in_threadpool(store.reserve, token)
            start = time.perf_counter()
            verdict = await evaluate(selected, body, mode)
            event = Event(
                id=uuid4().hex,
                created=time.time_ns() // 1000,
                role=selected,
                action=verdict.action,
                layer_triggered=verdict.layer_triggered,
                reason=verdict.reason,
                threat_score=verdict.threat_score,
                elapsed_ms=round((time.perf_counter() - start) * 1000),
                provider_attempted=verdict.provider_attempted,
            )
            await run_in_threadpool(store.append, token, event)
            return Result(**verdict.model_dump(), event=event)

    return app


app = create_app()
