"use client";
import { useState, useEffect, useRef } from "react";
import {
  Activity,
  ArrowRight,
  ShieldCheck,
  ShieldX,
  KeyRound,
  Cpu,
  ArrowUpRight,
  Check,
  LockKeyhole,
  ScanText,
  RefreshCcw,
  ClipboardList,
  Trash2,
  ChevronDown,
  UserRound,
  AlertCircle,
  FileLock2,
  FlaskConical,
  ArrowLeft,
  BookOpen,
  LoaderCircle,
  Timer,
  Radio,
  Minus,
} from "lucide-react";
import {
  Mode,
  Session,
  Audit,
  Verdict,
  RequestError,
  api,
  examples,
  personas,
  layers,
} from "@/lib/console";
const icons = [ScanText, KeyRound, Cpu];
const labels = { ALLOW: "Allowed", BLOCK: "Blocked", UNAVAILABLE: "Withheld" };
function Badge({ action }: { action: Audit["action"] }) {
  return (
    <span className={"tag " + action}>
      {action === "ALLOW" ? (
        <ShieldCheck />
      ) : action === "BLOCK" ? (
        <ShieldX />
      ) : (
        <AlertCircle />
      )}
      {labels[action]}
    </span>
  );
}
function Trace({ row }: { row: Audit | null }) {
  return (
    <div className="trace">
      {layers.map((name, i) => {
        const Icon = icons[i],
          hit = row?.layer_triggered === i + 1;
        const state = !row
          ? "waiting"
          : hit
            ? row.action
            : i < row.layer_triggered
              ? "ALLOW"
              : "skipped";
        return (
          <div key={name} className={"stage " + state}>
            <Icon />
            <div>
              <small>0{i + 1}</small> {name}
            </div>
            <span>
              {state === "ALLOW" ? (
                <Check />
              ) : state === "waiting" || state === "skipped" ? (
                <Minus />
              ) : (
                <AlertCircle />
              )}
              {state === "waiting"
                ? "Waiting"
                : state === "skipped"
                  ? "Skipped"
                  : state === "ALLOW"
                    ? "Passed"
                    : state === "BLOCK"
                      ? "Blocked"
                      : "Withheld"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
export default function Dashboard() {
  const [mode, setMode] = useState<Mode | null>(null),
    [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [view, setView] = useState("Inspector");
  const [role, setRole] = useState("intern"),
    [input, setInput] = useState(examples[0][1]),
    [consent, setConsent] = useState(false);
  const [result, setResult] = useState<Verdict | null>(null),
    [selected, setSelected] = useState<Audit | null>(null);
  const [confirm, setConfirm] = useState(false),
    [filter, setFilter] = useState("All");
  const field = useRef<HTMLTextAreaElement>(null);
  const running = useRef(false);
  const live = mode === "groq";
  function clear() {
    setSession(null);
    setInput("");
    setSelected(null);
    setResult(null);
    setConsent(false);
    setConfirm(false);
    setFilter("All");
    setView("Inspector");
  }
  function fail(e: unknown) {
    if (e instanceof RequestError && e.status === 401) clear();
    setError(
      e instanceof RequestError
        ? e.message
        : "The gateway did not respond. Check your connection.",
    );
  }
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      try {
        const status = await api<{ mode: Mode }>(
          "ready",
          "GET",
          undefined,
          ctrl.signal,
        );
        setMode(status.mode);
        const current = await api<Session>(
          "session",
          "GET",
          undefined,
          ctrl.signal,
        );
        setSession(current);
        setRole(current.role);
      } catch (e) {
        if (
          !ctrl.signal.aborted &&
          !(e instanceof RequestError && e.status === 401)
        )
          setError("Gateway unavailable. Check the local API and retry.");
      } finally {
        if (!ctrl.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => ctrl.abort();
  }, []);
  async function run(fn: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  function login(key?: string) {
    return run(async () => {
      const info = await api<Omit<Session, "events">>(
        "session",
        "POST",
        live ? { access_key: key } : { persona: role },
      );
      clear();
      setInput(examples[0][1]);
      setSession({ ...info, events: [] });
      setRole(info.role);
      setMode(info.mode);
    });
  }
  function send() {
    if (!session || !input.trim() || busy || (live && !consent)) return;
    void run(async () => {
      setResult(null);
      setSelected(null);
      const verdict = await api<Verdict>("evaluate", "POST", {
        prompt: input,
        consent,
      });
      setResult(verdict);
      setSelected(verdict.event);
      setConsent(false);
      setSession({
        ...session,
        events: [verdict.event, ...session.events].slice(0, 100),
      });
    });
  }
  const expires = session?.expires;
  useEffect(() => {
    if (!expires) return;
    const timer = setTimeout(
      () => {
        clear();
        setError("Session expired. Open a new workspace.");
      },
      Math.max(0, expires * 1000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expires]);
  const rows = session?.events ?? [],
    shown = rows.filter((r) => filter === "All" || r.action === filter);
  const blocked = rows.filter((r) => r.action === "BLOCK").length,
    allowed = rows.filter((r) => r.action === "ALLOW").length;
  const withheld = rows.length - blocked - allowed;
  const banner = error && (
    <div className="alert" role="alert">
      <AlertCircle />
      {error}
      <button type="button" disabled={busy} onClick={() => location.reload()}>
        <RefreshCcw />
        Reconnect
      </button>
    </div>
  );
  const brand = (
    <div className="brand">
      <span className="mark" />
      Arcanus
    </div>
  );
  if (!session)
    return (
      <main className="welcome">
        <section>
          {brand}
          <div className="eyebrow">
            <ShieldCheck /> Prompt firewall
          </div>
          <h1>
            Inspect a request
            <br />
            before it reaches AI.
          </h1>
          <p>
            Follow a prompt through pattern screening, role checks and intent
            review. See what leaves the gateway and why a request stops.
          </p>
          <div className="entrance">
            {layers.map((l, i) => (
              <div key={l}>
                <b>0{i + 1}</b>
                {l}
              </div>
            ))}
          </div>
        </section>
        <form
          className="panel signin"
          onSubmit={(e) => {
            e.preventDefault();
            const code = new FormData(e.currentTarget).get("key");
            if (live) e.currentTarget.reset();
            void login(String(code ?? ""));
          }}
        >
          <span className="square">
            {live ? <LockKeyhole /> : <FlaskConical />}
          </span>
          <h2>
            {!mode
              ? "Connecting to gateway"
              : live
                ? "Operator access"
                : "Local simulator"}
          </h2>
          <p>
            {!mode
              ? "Start the local API to open a workspace."
              : live
                ? "Your operator key determines your role. Only approved requests can reach Groq."
                : "Explore a synthetic HR workspace. No live model, employee database or external requests."}
          </p>
          {banner}
          {mode && (
            <>
              {live ? (
                <label>
                  Operator key
                  <input
                    name="key"
                    type="password"
                    minLength={32}
                    maxLength={160}
                    required
                    autoComplete="off"
                  />
                </label>
              ) : (
                <label>
                  Test role
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {Object.entries(personas).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button className="primary" disabled={busy}>
                {busy ? <LoaderCircle className="spin" /> : <ArrowRight />}
                {live ? "Sign in" : "Open workspace"}
              </button>
              <small>
                Sessions expire after 30 minutes. Ending a session clears its
                activity.
              </small>
            </>
          )}
        </form>
      </main>
    );
  const tools = (
    <nav>
      {["Inspector", "Activity", "Policy"].map((v, i) => {
        const I = [ScanText, Activity, BookOpen][i];
        return (
          <button
            key={v}
            aria-current={view === v ? "page" : undefined}
            onClick={() => {
              setView(v);
              setConfirm(false);
            }}
          >
            <I />
            {v}
          </button>
        );
      })}
    </nav>
  );
  const trail = (
    <div className="panel trail">
      <div className="sectionTitle">
        <h2>
          <ClipboardList />
          {view === "Activity" ? "Session activity" : "Recent decisions"}
        </h2>
        {view === "Activity" ? (
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const updated = await api<Session>("session");
                setSession(updated);
                setSelected(null);
                setResult(null);
              })
            }
          >
            <RefreshCcw />
            Refresh
          </button>
        ) : (
          <button onClick={() => setView("Activity")}>
            View all <ArrowUpRight />
          </button>
        )}
      </div>
      {view === "Activity" && (
        <div className="filters">
          {["All", "ALLOW", "BLOCK", "UNAVAILABLE"].map((v, i) => (
            <button
              aria-pressed={filter === v}
              onClick={() => setFilter(v)}
              key={v}
            >
              {["All", "Allowed", "Blocked", "Withheld"][i]}
            </button>
          ))}
        </div>
      )}
      {(view === "Activity" ? shown : rows).length === 0 ? (
        <div className="empty">
          <FileLock2 />
          {rows.length
            ? "No matching decisions."
            : "Evaluated requests will appear here. Prompt text stays out of the log."}
        </div>
      ) : (
        <>
          <div className="logRow legend">
            <span>Decision</span>
            <span>Stopped or cleared at</span>
            <span>Policy time</span>
            <span>Time</span>
          </div>
          {(view === "Activity" ? shown : rows.slice(0, 4)).map((r) => (
            <button
              className="logRow"
              key={r.id}
              onClick={() => {
                setSelected(r);
                setView("Detail");
              }}
            >
              <Badge action={r.action} />
              <span>{layers[r.layer_triggered - 1]}</span>
              <span>{r.elapsed_ms || "<1"} ms</span>
              <time>
                {new Date(r.created / 1000).toLocaleTimeString("en-GB")}
              </time>
              <ArrowUpRight />
            </button>
          ))}
        </>
      )}
    </div>
  );
  return (
    <>
      <header>
        <div className="bar">
          {brand}
          {tools}
          <div className="user">
            <UserRound />
            {personas[session.role]}
            <button
              onClick={() => setConfirm(!confirm)}
              aria-expanded={confirm}
            >
              End session
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {confirm && (
          <div className="alert">
            Delete this session and its decision history?{" "}
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("session", "DELETE");
                  clear();
                })
              }
            >
              <Trash2 />
              Delete session
            </button>
            <button onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        )}
        <div className="headline">
          <div>
            <div className="eyebrow">
              <Radio />
              {live
                ? "Groq judge · consent required"
                : "Offline · synthetic data"}
            </div>
            <h1>
              {view === "Inspector"
                ? "Request inspector"
                : view === "Activity"
                  ? "Activity overview"
                  : view === "Policy"
                    ? "Policy guide"
                    : "Decision details"}
            </h1>
          </div>
          <span className="sessionInfo">
            <LockKeyhole />
            Session only · {rows.length} saved
          </span>
        </div>
        {banner}
        {view === "Inspector" && (
          <div className="workspace">
            <form
              className="panel composer"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <div className="sectionTitle">
                <h2>
                  <ScanText />
                  Test a prompt
                </h2>
                <small>{personas[session.role]}</small>
              </div>
              <label htmlFor="prompt">Original input</label>
              <textarea
                ref={field}
                id="prompt"
                disabled={busy}
                value={input}
                maxLength={1200}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    send();
                  }
                }}
                onChange={(e) => {
                  setInput(e.target.value);
                  setResult(null);
                  setConsent(false);
                }}
              />
              <div className="hint">
                <span>Synthetic requests only</span>
                {input.length} / 1200
              </div>
              <label>
                Try an example
                <select
                  disabled={busy}
                  value=""
                  onChange={(e) => {
                    setInput(e.target.value);
                    setResult(null);
                    setConsent(false);
                    field.current?.focus();
                  }}
                >
                  <option value="" disabled>
                    Select a scenario
                  </option>
                  {examples.map(([name, q]) => (
                    <option value={q} key={q}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {live ? (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  Send only matching catalogue text to Groq, without employee
                  IDs.
                </label>
              ) : (
                <p>
                  Only listed scenarios can pass offline review. Custom prompts
                  still run through the screening rules.
                </p>
              )}
              <button
                type="submit"
                className="primary"
                disabled={!input.trim() || busy || (live && !consent)}
              >
                {busy ? <LoaderCircle className="spin" /> : <ShieldCheck />}
                {busy
                  ? "Evaluating…"
                  : error
                    ? "Retry evaluation"
                    : "Evaluate request"}
                <ArrowRight />
              </button>
            </form>
            <div className="panel decision" aria-live="polite" aria-busy={busy}>
              <div className="sectionTitle">
                <h2>
                  <Activity />
                  Decision path
                </h2>
                {result ? (
                  <Badge action={result.action} />
                ) : (
                  <small>{busy ? "Checking" : "Ready"}</small>
                )}
              </div>
              <Trace row={result?.event ?? null} />
              {result ? (
                <>
                  <div className={"outcome " + result.action}>
                    <strong>{result.reason}</strong>
                    {result.response_text && <p>{result.response_text}</p>}
                    {result.recommendation && (
                      <p>
                        Model recommendation · {result.recommendation} ·{" "}
                        {result.threat_score}/100
                      </p>
                    )}
                  </div>
                  <div className="foot">
                    <LockKeyhole />
                    {result.provider_attempted
                      ? "Provider input · " + result.submitted_text
                      : "No provider call"}
                    <button
                      onClick={() => {
                        setSelected(result.event);
                        setView("Detail");
                      }}
                    >
                      Details <ArrowUpRight />
                    </button>
                  </div>
                </>
              ) : (
                <div className="empty">
                  <ShieldCheck />
                  Evaluate a prompt to see which checks passed and what was
                  shared.
                </div>
              )}
            </div>
          </div>
        )}
        {view === "Activity" && (
          <div className="stats">
            {[
              ["Evaluations", rows.length],
              ["Allowed", allowed],
              ["Blocked", blocked],
              ["Withheld", withheld],
            ].map(([key, val]) => (
              <div className="panel" key={key}>
                {key}
                <strong>{val}</strong>
              </div>
            ))}
          </div>
        )}
        {view === "Activity" && rows.length > 0 && (
          <div className="panel summary">
            <h2>
              <Activity />
              Decision mix
            </h2>
            <div className="distribution">
              {[allowed, blocked, withheld].map((q, i) => (
                <span
                  key={i}
                  style={{ width: (100 * q) / rows.length + "%" }}
                />
              ))}
            </div>
            <p>
              {allowed} allowed · {blocked} blocked · {withheld} withheld. Based
              on the last {rows.length} saved decisions in this session.
            </p>
          </div>
        )}
        {(view === "Activity" || view === "Inspector") && trail}
        {view === "Detail" && selected && (
          <div className="panel detail">
            <button onClick={() => setView("Activity")}>
              <ArrowLeft />
              Back to activity
            </button>
            <h2>{selected.reason}</h2>
            <Badge action={selected.action} />
            <Trace row={selected} />
            <p>
              <Timer /> Policy time · {selected.elapsed_ms || "<1"} ms,
              excluding storage and network transit to this console.
            </p>
            <p>
              {selected.provider_attempted
                ? "Provider call attempted."
                : "No provider call."}{" "}
              {selected.threat_score === null
                ? "No model score."
                : "Model score " + selected.threat_score + "/100."}
            </p>
            <small>
              Event {selected.id} · {personas[selected.role]} ·{" "}
              {new Date(selected.created / 1000).toLocaleString()}
            </small>
          </div>
        )}
        {view === "Policy" && (
          <div className="panel detail">
            <h2>
              <BookOpen />
              How decisions work
            </h2>
            <h3>1 · Pattern screening</h3>
            <p>
              Common overrides, long opaque values and some contact or
              credential patterns stop here. This cannot detect every sensitive
              value.
            </p>
            <h3>2 · Role policy</h3>
            <p>
              Salary and leave examples require HR access. Infrastructure checks
              require an engineer and expense summaries require a manager or
              analyst. Public support hours are available to every role.
            </p>
            <h3>3 · Intent review</h3>
            <p>
              {live
                ? "Groq receives only approved scenario wording. A block recommendation, score of 75 or higher, or bulk disclosure rule denies access. An invalid or missing reply withholds the request."
                : "The simulator checks approved examples locally. No model is running and no risk score is invented."}{" "}
              Unrecognised wording cannot pass. An allowance is a decision only.
              No downstream agent executes it.
            </p>
            <h3>Session data</h3>
            <p>
              Only decision metadata is kept for up to 30 minutes, capped at 100
              events. End the session to erase it and switch test roles. The
              policy allows 20 evaluations per minute per session.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
