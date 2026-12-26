# Run Arcanus locally

Use Python 3.12 and Node 24. Start both terminals in the repository root after cloning https://github.com/Rohit7606/Arcanus. No environment file is loaded by the Python application. Use a clean terminal without live configuration. Keep both services on the loopback interface.

## Terminal one

```sh
cd backend
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# On Linux or macOS use source .venv/bin/activate instead.
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

## Terminal two

```sh
cd frontend
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000. Select Intern, evaluate onboarding, then try Salary lookup. Inspect the decision path and activity. End and delete the session. Select HR manager and repeat the salary example. EMP-104 and its salary are synthetic. Custom text runs through the local filters. Only the listed scenario phrases can pass. The result grants no downstream access.

Use Ctrl+C in each terminal before running browser checks. The API uses a local SQLite file named arcanus.sqlite3 by default. Override its path with ARC_DEMO_DB. Only a session fingerprint, role, rate window, expiry and decision metadata are stored. End session to remove a session and its events. Active service cleanup runs once a minute and at startup. Expired files are not erased while the service is stopped. Use synthetic prompts only.

## Reproduce checks

With the Python environment active, run the following in backend.

```sh
python -m pytest -q
ruff check app tests measure.py
ruff format --check app tests measure.py
mypy app
python measure.py
```

Then run these in frontend with the same virtual environment active. Playwright starts the two services on ports 8000 and 3000 with a temporary SQLite database. Set ARC_CHROMIUM to an installed Chromium executable to skip the browser download. ARC_CAPTURE optionally specifies a private directory for synthetic screenshots.

```sh
npm run lint
npm run build
npm run typecheck
npx playwright install chromium
npm test
```

## Optional operator profile

Use only a disposable, private development database. Install requirements-live.txt in addition to the base requirements. Review [supabase_setup.sql](supabase_setup.sql), then run it as the owner on a fresh database. Use a dedicated table owner with no access to HR records. The script adds arc_sessions and arc_events without changing existing HR tables or realtime publications. It does not repair historical permissions. Never point it at production. To roll back, retire the disposable database after confirming that it contains only test data.

Set ARC_MODE to groq, ARC_DATABASE_URL to a PostgreSQL connection URI, ARC_ROLE to the operator's role, ARC_ACCESS_KEY to a random private 32–160 character ASCII value and GROQ_API_KEY to the provider credential, in the API process only. Use [the configuration example](backend/.env.example) for the names only. Keep the console on loopback. This is a single-operator profile, not multi-tenant identity management. The role is server configured. Rotate credentials by retiring the test database and restarting with fresh keys.

Only a matching scenario with explicit consent can initiate a Groq call through LiteLLM. The request contains the fixed judge instruction and catalogue wording with the sample employee code removed. No employee query, free-form prompt, user ID or session history is included. The adapter requests a JSON decision with an integer score. A block, a score of at least 75 or the bulk-data rule denies the request. Unavailable or malformed responses withhold the request. No automatic retry or fallback. Provider retention and remote service availability are outside local verification.


[Policy catalogue](docs/policy.md) | [Request lifecycle](docs/architecture.md) | [Test results](docs/verification.md)
