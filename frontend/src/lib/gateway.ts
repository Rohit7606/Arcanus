import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
function binding(token: string) {
  return createHash("sha256")
    .update("tab:" + token)
    .digest("hex")
    .slice(0, 24);
}
function reply(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export async function forward(
  req: NextRequest,
  route: "session" | "firewall/evaluate" | "ready",
) {
  const host = req.headers.get("host");
  if (
    !host ||
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
    (req.method !== "GET" && req.headers.get("origin") !== "http://" + host)
  ) {
    return reply({ error: "Local origin required." }, 403);
  }
  const current = req.cookies.get("arc_session")?.value ?? "";
  const tab = req.headers.get("x-arc-tab");
  if (tab && binding(current) !== tab)
    return reply(
      { error: "Workspace changed in another tab. Reload to continue." },
      401,
    );
  const post = req.method === "POST",
    login = route === "session" && post;
  if (
    post &&
    (!req.headers.get("content-type")?.startsWith("application/json") ||
      !req.headers.has("content-length") ||
      Number(req.headers.get("content-length")) > 8192)
  )
    return reply({ error: "Use a short JSON request." }, 413);
  try {
    const response = await fetch(
      "http://127.0.0.1:8000/" +
        (route === "ready" ? route : "api/v1/" + route),
      {
        method: req.method,
        headers: {
          "Content-Type": "application/json",
          "X-Arcanus-Session": req.cookies.get("arc_session")?.value ?? "",
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(12000)]),
        body: post ? await req.text() : undefined,
      },
    );
    const data = await response.json();
    if (!response.ok)
      return reply(
        {
          error:
            (
              {
                401: "Session expired or access denied.",
                422: "Check your input and try again.",
                429: "Request limit reached. Wait a minute before retrying.",
              } as Record<number, string>
            )[response.status] ?? "The gateway could not record a decision.",
        },
        response.status,
      );
    const result = reply(
      login
        ? { role: data.role, mode: data.mode, expires: data.expires }
        : data,
      200,
    );
    if (route === "session" && req.method !== "DELETE")
      result.headers.set("X-Arc-Tab", binding(login ? data.token : current));
    if (login || req.method === "DELETE")
      result.cookies.set("arc_session", login ? data.token : "", {
        httpOnly: true,
        path: "/api",
        sameSite: "strict",
        maxAge: login ? 1800 : 0,
      });
    return result;
  } catch {
    return reply(
      { error: "Gateway unavailable. Check the local API and retry." },
      503,
    );
  }
}
