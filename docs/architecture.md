# Request lifecycle

[Start the local services](../LOCAL.md) before trying a request. The simulator runs over loopback HTTP. Keep both ports off shared networks.

## From the browser to a decision

1. The [console](../frontend/src/app/page.tsx) sends a persona to the same-origin Next.js relay. The optional operator profile accepts an access key instead and assigns the role on the server.
2. The [relay](../frontend/src/lib/gateway.ts) checks the host and the origin of requests that change state. It keeps the session token in an HTTP-only cookie and sends it to FastAPI in a private header. A tab binding stops an old page from submitting as a newly selected role.
3. The [API](../backend/app/main.py) limits JSON bodies to 8 KiB. [Pydantic](../backend/app/models/schemas.py) rejects unknown fields, validates the prompt and normalises text. The evaluation payload accepts only `prompt` and optional `consent`. An expired session cannot authorise a request.
4. The [policy](policy.md) checks the session role and request. The API commits an event before returning the verdict. A failed write returns an error. A lost response can still leave a saved event, so check activity before retrying.
5. The inspector displays the deciding stage and reason. A local allowance includes a fixed reply. The operator profile returns a decision without generating an answer. No downstream agent executes the request.

## Endpoints

| Console | API | Purpose |
| --- | --- | --- |
| GET /api/ready | GET /ready | Check storage and mode without contacting a model |
| POST /api/session | POST /api/v1/session | Start a session and replace the current one |
| GET /api/session | GET /api/v1/session | Read the role, expiry and decision history |
| DELETE /api/session | DELETE /api/v1/session | Delete the session and its events |
| POST /api/evaluate | POST /api/v1/firewall/evaluate | Evaluate one request |

The API also exposes `GET /health` for liveness. The console refreshes activity after submissions, on reload or when you refresh it manually.

## Storage and privacy

The [store](../backend/app/core/db.py) keeps a token digest, role, mode, expiry and rate window. The latest 100 events per session contain an event ID, time, role, outcome, stage, reason, elapsed milliseconds, provider-attempt flag and optional score. They omit the raw prompt and reply. A transport error or invalid payload produces no policy event.

Sessions expire after 30 minutes. The service removes expired sessions at startup and during cleanup while running. Stopping the process can leave expired rows on disk until the next start. Deletion does not guarantee secure erasure. Browser tools, process memory and independent infrastructure logs may still contain input.

The service allows up to 20 evaluations per session per minute, 200 stored sessions and eight simultaneous evaluations per process. A selectable demo role or a single operator key cannot establish enterprise identity. Use synthetic examples only.

[Database and provider configuration](../LOCAL.md#optional-operator-profile) · [Verification](verification.md)
