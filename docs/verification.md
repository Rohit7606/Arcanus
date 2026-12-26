# Verification and performance

Run the [local checks](../LOCAL.md#reproduce-checks) with the demo profile. The [CI workflow](../.github/workflows/verify.yml) uses synthetic data and needs no provider key or remote database.

## Reproduction

The 26 December 2026 clean install used Windows 11 x64, Python 3.12.2, Node.js 24.22.3 and Chromium. The production console connected to a local FastAPI process and temporary SQLite database.

| Suite | Evidence |
| --- | --- |
| [Gateway](../backend/tests/test_gateway.py) and [operator](../backend/tests/test_operator.py) | 39 passing tests cover session isolation, validation, retention, quotas, audit failures and mocked provider responses. |
| Policy cases | 18 of those 39 tests check the expected action and deciding stage. Run `python -m pytest -q tests/test_gateway.py -k test_scenarios` inside backend. |
| [Browser](../frontend/tests/console.spec.ts) | Six passing journeys cover two complete flows at 1440 and 390 px, an interrupted evaluation, origin checks, a 320 px keyboard flow and a stale tab. |
| Static checks | Ruff lint and formatting, mypy, pip dependency checks, ESLint, TypeScript and the production Next.js build passed. |

The policy cases use known examples. They establish expected decisions on those inputs only. The provider tests use simulated responses. No networked PostgreSQL connection, live model quality or external retention policy was tested.

## Timing the local rules

Run `python measure.py` in backend. The [measurement script](../backend/measure.py) warms up with six requests, then runs 100 passes over those cases in a fixed order. It times input validation and offline evaluation with a monotonic performance counter.

The cases include an override, the same salary lookup from two roles, a server health question, a bulk request and a 1,200-character input. Across 600 observations the median was **50.4 µs** and the inclusive 95th percentile was **371.7 µs**. Hardware and background activity affect these values.

The timer excludes browser work, network transport, storage and model inference. The dashboard reports individual policy times rounded to milliseconds, so an offline decision can display zero.
