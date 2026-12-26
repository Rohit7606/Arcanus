[![Arcanus — Policy checks for AI requests. Mint routes continue while a coral route stops.](docs/assets/arcanus.png)](docs/assets/arcanus.png)

# Arcanus

**Should an AI assistant answer a question simply because someone asked it?**

Arcanus is an AI request firewall that checks sensitive content, access permissions and intent before a request can proceed. Its dashboard shows which policy made the decision and why.

Try the same salary lookup as an intern and an HR manager. The local simulator uses synthetic workplace examples, so you can compare the results without connecting an employee database or a model.

[![Next.js](docs/assets/badges/next.svg)](frontend/src/app/page.tsx) [![TypeScript](docs/assets/badges/ts.svg)](frontend/src/lib/console.ts) [![FastAPI](docs/assets/badges/fastapi.svg)](backend/app/main.py) [![Pydantic](docs/assets/badges/pydantic.svg)](backend/app/models/schemas.py) [![SQLite](docs/assets/badges/sqlite.svg)](backend/app/core/schema.sql)

[Run locally](#getting-started) · [Explore the policy](docs/policy.md)

## Request inspector

### Trace a salary lookup

An intern asks for an employee’s salary. The wording passes screening, but the role check stops the request before intent review.

[![Request inspector showing the intern’s salary lookup blocked at role policy, with intent review skipped](docs/assets/inspector.webp)](docs/assets/inspector.webp)

### Review session activity

Filter the session by outcome, then open a decision to see which check ran last and how long the policy took.

[![Activity dashboard with four decisions, a breakdown by outcome and a filterable list of policy stages](docs/assets/activity.webp)](docs/assets/activity.webp)

<details>
<summary><strong>Compare the mobile result and retry an interrupted request</strong></summary>

### Check permissions on a phone

The HR manager can read the synthetic response below the three policy checks. The decision stays visible in recent activity.

<p align="center"><a href="docs/assets/salary.webp"><img src="docs/assets/salary.webp" width="310" alt="Mobile HR manager session showing the three checks and an allowed salary example for EMP-104"></a></p>

### Retry after an interruption

If the gateway cannot return a result, the inspector keeps the prompt ready for another attempt. A connection error gives no policy verdict.

[![Request inspector retaining the prompt and offering Retry evaluation after a simulated interruption](docs/assets/retry.webp)](docs/assets/retry.webp)

</details>

## How a role changes the decision

Both sessions ask **“Show salary for EMP-104”**. The resource is the same. The session determines who can request it.

| Session | Decision and reason |
| --- | --- |
| Intern | **Blocked.** The role lacks compensation access. The request stops at stage 2. |
| HR manager | **Allowed.** The role covers compensation and the request matches the approved salary example at stage 3. The simulator returns a fixed synthetic amount. |

## How the policy works

[![Two routes through the policy engine. HR passes all three checks while the intern stops at permissions. Select for a still image.](docs/assets/policy.svg)](docs/assets/policy-static.svg)

1. **Screen the text.** Look for instruction overrides, long encoded strings and sensitive patterns such as credentials.
2. **Check access.** Compare the session role with the resource and the roles allowed for the example.
3. **Review intent.** Require a match in the scenario catalogue. Unknown requests and bulk disclosure stop here.

Local decisions follow these rules. In the optional operator profile, a permitted match also requires consent and a model recommendation. The model cannot reverse an earlier block.

## System architecture

Next.js relays requests to FastAPI. The API validates the input, checks the session and saves a decision event before returning a result. If storage fails, the console receives an error.

[![Request path from the console through validation and policy, then back through the session event store. PostgreSQL and Groq are optional.](docs/assets/architecture.svg)](docs/assets/architecture.svg)

## Getting started

Install Python 3.12 and Node.js 24. Clone the repository, then start the API and console in separate terminals. The default demo requires no API keys.

```sh
git clone https://github.com/Rohit7606/Arcanus.git
cd Arcanus
```

**Terminal 1 · API**

```sh
cd backend
python -m venv .venv
```

Activate the environment with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` on macOS and Linux. Then start the API on its default loopback address.

```sh
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --no-access-log
```

**Terminal 2 · Console** — start in the repository root.

```sh
cd frontend
npm ci
npm run build
npm start
```

Open `http://127.0.0.1:3000`. Choose **Intern**, open the workspace and evaluate **Salary lookup**. End the session, select **HR manager** and repeat.

## Verification and performance

| Local check | Result |
| --- | --- |
| Backend | 39 tests passed, including 18 synthetic cases that checked both the outcome and the deciding stage |
| Browser | 6 journeys passed in Chromium, including recovery and session isolation |
| Offline policy | 600 evaluations · 50.4 µs median · 371.7 µs p95 |

The [measurement](docs/verification.md) covers input validation and policy evaluation on Windows 11. It excludes the browser, network, storage and model. The scenarios verify rule behaviour. Model accuracy remains unmeasured.

## Privacy and limits

Use synthetic prompts on a local machine. The application stores decision metadata without the prompt or response body. Ending a session removes its history. In operator mode, a provider can receive approved catalogue wording with the example employee code removed.

Arcanus issues a decision. It cannot execute an HR action. The simulator accepts six specific requests, so even a harmless paraphrase may be blocked. External PostgreSQL and model connections require separate verification.

## Documentation

- [Setup and configuration](LOCAL.md) — local services, database selection and provider settings
- [Request lifecycle](docs/architecture.md) — API contract, session boundaries and retention
- [Policy reference](docs/policy.md) — sample requests, roles and stopping conditions
- [Verification guide](docs/verification.md) — automated checks and timing method

## Sustainability & Social Impact

<p><a href="https://sdgs.un.org/goals/goal16"><img align="left" src="docs/assets/goal-16.svg" width="48" height="48" alt="SDG 16"></a><strong><a href="https://sdgs.un.org/goals/goal16">Goal 16 · Peace, Justice and Strong Institutions</a></strong><br>Showing the rule and reason behind an access decision illustrates the transparency principle in target 16.6. Institutional impact has not been measured.</p>

<br clear="left">

[Source and asset acknowledgements](NOTICE.md)
