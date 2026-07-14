# Security and OpenAI API audit

Audit date: July 14, 2026  
Scope: JavaScript/TypeScript production code, Next.js Route Handlers, SQLite/Drizzle persistence, OpenAI integration, configuration, tests, build output, and local-demo deployment assumptions.

## Executive verdict

The repository is suitable for a local, single-presenter hackathon demonstration after the fixes recorded below. It is not approved for a shared or public deployment.

No P0 issue was found. The strongest security properties are server-only secret handling, React escaping by default, Zod validation at route and model-output boundaries, parameterized Drizzle queries, generic public 5xx responses, deterministic Safe fallback, and human-only consequential actions. The largest remaining production blockers are intentionally missing authentication/authorization and rate limiting, globally destructive demo reset behavior, and the absence of an enforced Content Security Policy.

## Threat boundary

The implemented system assumes:

- one trusted presenter/operator;
- localhost or an equivalently isolated machine;
- fictional, non-sensitive fixture data;
- no cookie session or public user identity;
- no untrusted third-party scripts, uploads, sensors, or cross-origin clients.

If any of those assumptions changes, authentication, per-action authorization, rate limiting, origin/CSRF strategy, reset isolation, logging/monitoring, and data-retention controls become launch blockers.

## API-key handling

- `OPENAI_API_KEY` is stored in ignored local `.env.local`; `.env.example` contains a blank value.
- No key value was printed, logged, copied into documentation, committed, or requested through chat.
- Only `src/server/composition.ts` reads the key. The Live adapter and composition root import `server-only`.
- No `NEXT_PUBLIC_` secret variable exists.
- `.env` and `.env.local` are ignored; the example file contains an empty placeholder only.
- Final secret-pattern scan: 218 repository files, zero literal-looking key matches.
- Neither a key literal nor the `OPENAI_API_KEY` name was present in `.next/static` after the final production build.

## OpenAI implementation

The integration uses the official JavaScript SDK, `responses.parse`, `zodTextFormat`, and `store: false` in `src/ai/openai-live.ts`. The default configured model is `gpt-5.6-terra`. Current official documentation confirms that Terra supports the Responses API and Structured Outputs, and that structured output definitions for Responses use `text.format`.

Official sources:

- [GPT-5.6 Terra model](https://developers.openai.com/api/docs/models/gpt-5.6-terra)
- [Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Latest model guide](https://developers.openai.com/api/docs/guides/latest-model.md)

The SDK timeout is now one server-configured deadline (`OPENAI_LIVE_DEADLINE_MS`, default 8000 ms) with SDK retries disabled. `FallbackIntelligence` also enforces the deadline, classifies timeout/429/invalid structured output separately, bounds model-produced zone/incident/evidence references to the current request context, and falls back to the deterministic adapter.

Live smoke status: **PASS**. One bounded application operation requested Live normalization and correlation with configured model `gpt-5.6-terra`; both executed Live, schema-valid, without fallback. Overall latency was 6763 ms (normalize 3410 ms; correlate 3199 ms). The adapter does not retain response usage, so token usage/cost remain unavailable. No key value or provider message was printed, logged, documented, or placed in the repository.

## Findings

### P1 — Public/shared deployment has no authentication, authorization, or rate limiting

- **Rules:** `NEXT-AUTH-001`, `NEXT-DOS-001`
- **Location:** every state-changing route; representative files are `src/app/api/reports/route.ts` and `src/app/api/demo/prepare/route.ts`.
- **Evidence/reproduction:** any caller that can reach the server can create reports, spend Live API capacity, approve actions/communications, resolve incidents, or—when demo mode is enabled—reset/prepare the database.
- **Impact:** unauthorized state changes, arbitrary OpenAI spend, audit-log pollution, and destructive reset.
- **Current mitigation:** accepted local-demo scope; demo routes are disabled in production unless `STADIUMOPS_DEMO_MODE=true`.
- **Required fix before exposure:** bind the demo locally; add server-side identity and role checks to every command, rate limits by operator/IP/action, and an Origin/CSRF strategy if cookie authentication is introduced. Keep demo routes disabled outside an isolated demo database.
- **Classification:** hackathon accepted debt; production blocker.

### P1 — Immutable report could be rolled back when both Live and Safe processing failed

- **Rule:** product evidence-integrity boundary; related to `NEXT-ERROR-001` because the public error previously hid a destructive rollback.
- **Original location:** `src/server/stadiumops-service.ts` report insert and AI calls inside one idempotent transaction.
- **Reproduction:** use a Live adapter and Safe adapter that both throw during normalization.
- **Impact:** the API returned `INTERNAL_ERROR` and the supposedly immutable incoming evidence disappeared.
- **Fix:** `FallbackIntelligence` now throws typed `SAFE_MODE_FAILED` only for Safe failure; report creation commits a failure receipt containing the preserved report and replays the typed failure without duplicating evidence.
- **Remaining limitation:** a preserved failed-analysis report may have no normalized intake; the bootstrap contract now models that intake as optional. AI network I/O still occurs inside the SQLite writer transaction and should move to two-phase processing after the event.
- **Classification:** hackathon blocker fixed; transaction duration remains P2 production debt.

### P1 — Schema-valid model output could fabricate domain references

- **Rules:** `NEXT-INPUT-001` applied to the model-output trust boundary.
- **Original locations:** `src/domain/contracts.ts`, `src/ai/fallback-intelligence.ts`, `src/server/stadiumops-service.ts`.
- **Evidence:** UUID syntax alone allowed a zone outside the report, an incident outside supplied candidates, or evidence IDs outside the current report/candidate set.
- **Impact:** foreign-key failures, cross-incident/cross-matchday contamination, or misleading evidence factors.
- **Fix:** Live normalized zone must be null or the reported zone; correlation target must be a supplied candidate; factor report IDs must be from current evidence. Invalid semantics are labeled `invalid_output` and fall back to Safe Mode. The service also validates matchday/reported-zone and active-team scope.
- **Classification:** hackathon blocker fixed.

### P1 — Communication safety was prompt-only

- **Rule:** output trust boundary; related to `NEXT-INPUT-001`.
- **Original locations:** `src/domain/contracts.ts` accepted any bounded strings; `src/ai/openai-live.ts` relied on instructions; `src/server/stadiumops-service.ts` persisted the result.
- **Impact:** schema-valid contact details, diagnosis/blame, or novel consequential instructions could enter a draft.
- **Fix:** a conservative deterministic guard rejects obvious email/phone details, diagnosis/blame phrases, and consequential verbs not present in the approved playbook, causing transparent Safe fallback. Human approval remains mandatory.
- **Remaining limitation:** the guard is deliberately narrow and is not a general content-safety system. The final approved edited text is stored but not exposed in the current domain read model; add an immutable approval record before production audit requirements apply.
- **Classification:** hackathon blocker substantially fixed; approval read-model debt remains.

### P1 — Cross-resource idempotency keys could return the wrong command receipt

- **Rule:** API integrity boundary.
- **Original location:** `src/server/stadiumops-service.ts`; path IDs were omitted from fingerprints for correlation, action, communication decision, and resolution.
- **Reproduction:** reuse one idempotency key and identical body against resource A and resource B.
- **Impact:** resource B could receive resource A's stored success without being changed.
- **Fix:** fingerprints now include the proposal, incident, or draft resource ID. A regression test expects `409 CONFLICT` on cross-resource reuse.
- **Classification:** hackathon blocker fixed.

### P2 — Malformed and oversized request bodies lacked an application boundary

- **Rules:** `NEXT-INPUT-001`, `NEXT-DOS-001`
- **Original location:** `src/server/http.ts` called `request.json()` without a repository-visible size limit; malformed JSON became a generic 500.
- **Impact:** poor telemetry and avoidable resource use on exposed endpoints.
- **Fix:** bounded 64 KiB text parsing checks declared and actual UTF-8 byte length, returns typed `PAYLOAD_TOO_LARGE`/413, and maps malformed JSON to typed validation/400 without calling the service.
- **Remaining mitigation:** a self-hosted deployment still needs reverse-proxy limits for slow-body and connection-level attacks.
- **Classification:** high-leverage P2 fixed.

### P2 — Content Security Policy is absent

- **Rules:** `NEXT-CSP-001`, `NEXT-HEADERS-001`, `REACT-CSP-001`
- **Location:** `next.config.ts`.
- **Evidence:** the app sets `nosniff`, `DENY` framing, referrer, and permissions headers but no CSP.
- **Impact:** reduced defense in depth if an XSS sink is introduced later.
- **Current evidence:** no `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, untrusted navigation, `postMessage`, Web Storage secret, or remote third-party script sink was found.
- **Fix:** introduce report-only CSP, observe Next.js requirements, then enforce a nonce/hash policy. Do not add broad `unsafe-inline` or `unsafe-eval` as a shortcut.
- **Classification:** post-event production debt, not a local-demo blocker.

### P2 — Demo reset is global inside the repository

- **Rule:** destructive-operation scope; related to `NEXT-AUTH-001`.
- **Location:** `src/server/sqlite-repository.ts` reset implementation and auto-initialization.
- **Evidence:** reset deletes every table row before seeding one demo matchday.
- **Impact:** unrelated data loss if the repository is reused beyond its dedicated local database.
- **Mitigation:** local-only demo database and route guard.
- **Fix:** scope deletes by demo matchday with dependent rows, or use a disposable dedicated database. Never auto-reset a shared database.
- **Classification:** production blocker; accepted local-demo debt.

### P2 — OpenAI response usage and actual returned model are not retained

- **Location:** `src/ai/openai-live.ts` returns only parsed output; the mode record uses the configured adapter model.
- **Impact:** application telemetry cannot independently prove response model, token usage, or cost.
- **Fix:** return privacy-preserving provider metadata out of band: response model and usage counters only, never raw prompt/response. Compute cost only from cited current pricing or omit it.
- **Classification:** auditability debt; does not affect bounded behavior.

### P3 — No stable `safety_identifier`

- **Location:** OpenAI Responses calls in `src/ai/openai-live.ts`.
- **Impact:** reduced abuse-correlation signal in a future multi-user deployment.
- **Mitigation:** one local demo operator and no end-user identity.
- **Fix:** if identity is later added, send a one-way hashed stable operator identifier following current OpenAI guidance.

## Proven positive controls

- `server-only` protects the OpenAI adapter and composition root.
- Only the server composition reads `OPENAI_API_KEY`.
- Zod validates route bodies, route parameters, repository hydration, and model output.
- React renders report/model text through normal escaped text nodes; no HTML injection sink was found.
- Drizzle parameterizes runtime database values; raw SQL is static DDL/transaction control.
- Unknown server errors return a generic body with a request ID and do not echo secrets or request bodies.
- Human identity is a literal demo operator at the command schema boundary; AI cannot call the normal API as an operator.
- Deterministic policy enforces severity floors and approved playbook category/severity.
- Resolution requires linked normalized evidence containing `conditions_improving`.
- Security headers already cover MIME sniffing, framing, referrer leakage, camera, microphone, and geolocation.
- Final `npm audit --audit-level=moderate` found zero vulnerabilities.

## Deployment gate

Do not expose StadiumOps AI to a shared network or public URL until all of these are true:

1. Authentication and per-command role authorization are enforced server-side.
2. Rate limits and reverse-proxy resource limits protect report, Live AI, prepare, and reset routes.
3. Demo reset is isolated/scoped and disabled outside a dedicated demo environment.
4. Origin/CSRF strategy matches the chosen authentication mechanism.
5. CSP is tested report-only and then enforced without unsafe shortcuts.
6. Approved communication has an immutable final-text audit record.
7. AI I/O no longer holds the SQLite write lock and multi-process concurrency is tested.
8. Centralized monitoring, backup/restore, retention, and incident response are defined.
