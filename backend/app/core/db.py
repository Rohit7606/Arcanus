import hashlib
import secrets
import sqlite3
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from ..models.schemas import Event, Mode, Role

SCHEMA = (Path(__file__).with_name("schema.sql")).read_text("utf8")
TTL = 1800


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class Store:
    def __init__(self, url: str, mode: Mode):
        self.url = url
        self.pg = url.startswith(("postgres://", "postgresql://"))
        self.mode = mode

    @contextmanager
    def transaction(self) -> Iterator[Any]:
        conn: Any
        if self.pg:
            import psycopg

            conn = psycopg.connect(
                self.url, connect_timeout=4, options="-c statement_timeout=3500"
            )
        else:
            conn = sqlite3.connect(self.url, timeout=3)
        try:
            if not self.pg:
                conn.execute("PRAGMA foreign_keys=ON")
                conn.execute("BEGIN IMMEDIATE")

            def execute(query: str, args: tuple[Any, ...] = ()) -> Any:
                return conn.execute(
                    query.replace("?", "%s") if self.pg else query, args
                )

            yield execute
            conn.commit()
        finally:
            conn.close()

    def check(self) -> None:
        with self.transaction() as run:
            if not self.pg:
                for stmt in SCHEMA.split(";"):
                    if stmt.strip():
                        run(stmt)
            run(
                "SELECT s.sid,e.id FROM arc_sessions s LEFT JOIN arc_events e ON e.sid=s.sid LIMIT 0"
            )
            run("DELETE FROM arc_sessions WHERE expires<=?", (int(time.time()),))

    def create(self, role: Role, previous: str) -> str:
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        with self.transaction() as run:
            run(
                "DELETE FROM arc_sessions WHERE expires<=? OR (sid=? AND mode=?)",
                (now, digest(previous), self.mode),
            )
            if run("SELECT count(*) FROM arc_sessions").fetchone()[0] >= 200:
                raise HTTPException(429)
            run(
                "INSERT INTO arc_sessions(sid,role,mode,expires,window_start,used) VALUES(?,?,?,?,?,0)",
                (digest(token), role, self.mode, now + TTL, now),
            )
        return token

    def lookup(self, run: Any, token: str, consume: bool = False) -> Role:
        now = int(time.time())
        sid = digest(token)
        row = run(
            "SELECT role,window_start,used FROM arc_sessions WHERE sid=? AND mode=? AND expires>?"
            + (" FOR UPDATE" if self.pg else ""),
            (sid, self.mode, now),
        ).fetchone()
        if not row:
            raise HTTPException(401)
        role, start, count = row
        if consume:
            if now - start >= 60:
                start, count = now, 0
            if count >= 20:
                raise HTTPException(429)
            run(
                "UPDATE arc_sessions SET window_start=?,used=? WHERE sid=?",
                (start, count + 1, sid),
            )
        return role

    def reserve(self, token: str) -> Role:
        with self.transaction() as run:
            return self.lookup(run, token, True)

    def append(self, token: str, event: Event) -> None:
        with self.transaction() as run:
            if self.lookup(run, token) != event.role:
                raise HTTPException(401)
            sid = digest(token)
            run(
                "INSERT INTO arc_events(sid,id,created,role,action,layer_triggered,threat_score,elapsed_ms,reason,provider_attempted) VALUES(?,?,?,?,?,?,?,?,?,?)",
                (
                    sid,
                    event.id,
                    event.created,
                    event.role,
                    event.action,
                    event.layer_triggered,
                    event.threat_score,
                    event.elapsed_ms,
                    event.reason,
                    int(event.provider_attempted),
                ),
            )
            run(
                "DELETE FROM arc_events WHERE sid=? AND id NOT IN (SELECT id FROM arc_events WHERE sid=? ORDER BY created DESC,id DESC LIMIT 100)",
                (sid, sid),
            )

    def history(self, token: str) -> dict[str, Any]:
        with self.transaction() as run:
            role = self.lookup(run, token)
            rows = run(
                "SELECT id,created,role,action,layer_triggered,threat_score,elapsed_ms,reason,provider_attempted FROM arc_events WHERE sid=? ORDER BY created DESC,id DESC",
                (digest(token),),
            ).fetchall()
            return {
                "mode": self.mode,
                "expires": run(
                    "SELECT expires FROM arc_sessions WHERE sid=?", (digest(token),)
                ).fetchone()[0],
                "role": role,
                "events": [
                    Event(
                        id=r[0],
                        created=r[1],
                        role=r[2],
                        action=r[3],
                        layer_triggered=r[4],
                        threat_score=r[5],
                        elapsed_ms=r[6],
                        reason=r[7],
                        provider_attempted=bool(r[8]),
                    )
                    for r in rows
                ],
            }

    def end(self, token: str) -> None:
        with self.transaction() as run:
            run(
                "DELETE FROM arc_sessions WHERE sid=? AND mode=?",
                (digest(token), self.mode),
            )
