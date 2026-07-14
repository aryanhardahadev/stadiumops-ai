# StadiumOps AI complete audit

Audit date: July 14, 2026  
Workspace: `C:\Users\Acer\Documents\Open AI Codex Build`  
Method: source trace, SQLite inspection, independent domain/UI/security reviews, isolated production-browser runs at desktop/mobile widths, detector/axe checks, focused regressions, build/dependency/secret checks, and one bounded Live application smoke after integration.

## Verdict

StadiumOps AI is a real local MVP with a functioning Safe Mode API loop, deterministic policy, SQLite persistence, and human-gated commands. The pre-audit browser presentation was not trustworthy enough for judging: it rendered a historical local fixture while silently preparing a different server scenario, could approve the wrong proposal, displayed fabricated Live provenance, and announced resolution without reconciling the visible incident.

No P0 was found. The audit fixed the judge-visible P1 binding/provenance/state bugs and the highest-leverage AI/API boundary failures while preserving the two-minute flow. The product remains a local demo, not a production operations system. Authentication/rate limiting, global reset isolation, canonical migrations, full event replay, complete E01–E30 behavioral evaluation, and several planned routes remain explicit debt.

## What the application currently does

### 1. Opening state and demo preparation

`src/app/page.tsx` renders `ControlRoomClient`. The visual opening state is the deterministic historical `controlRoomFixture`, not a projection built from `GET /api/bootstrap`. This is intentional presentation scaffolding and is now documented as such.

On mount, `ControlRoomClient` visibly prepares the disposable server scenario (`src/components/control-room-client.tsx:45-64`) by calling `POST /api/demo/prepare`. The route resets the dedicated demo database, creates a fan report and operator-approved incident, creates/approves a volunteer report, then creates the pending security proposal. Readiness is rendered in the header; consequential controls are disabled until preparation succeeds, and a visible retry exists.

The initial fixture proposal ID is mapped to the actual prepared proposal UUID at command time (`src/components/control-room-client.tsx:87-89`). This preserves the designed historical labels while ensuring the exact server proposal is changed. Mode switching no longer re-prepares or resets the database; the selector is labelled **Next operation**.

Important limitation: the main UI still does not consume `GET /api/bootstrap` or TanStack Query. Refresh intentionally prepares a fresh disposable scenario. A fully authoritative read model is proposed for V2, not disguised as current behavior.

### 2. Report intake: preserve → normalize → correlate

The report simulator gathers source type, verification state, message, reported Gate B context, and requested mode. The UI inserts a temporary processing row without executed provenance (`src/components/control-room.tsx:172-240`). It does not claim a model, schema success, or Safe/Live execution before the server responds.

`ControlRoomClient.onSubmitReport` adds the prepared matchday/zone UUID and a new idempotency key, then calls `POST /api/reports` (`src/components/control-room-client.tsx:76-84`). The route validates the body with Zod and the shared 64 KiB JSON boundary.

`StadiumOpsService.createReport` (`src/server/stadiumops-service.ts:38-83`) then:

1. validates matchday and active reported-zone membership;
2. fingerprints likely duplicates;
3. inserts the original report once as immutable evidence;
4. runs bounded normalization;
5. validates schema and semantic zone references;
6. stores AI operation metadata and normalized intake;
7. deterministically prefilters up to three incident candidates;
8. runs bounded correlation;
9. validates candidate/evidence references;
10. computes the deterministic severity floor;
11. stores a pending proposal and idempotency receipt.

The UI replaces the temporary ID with the actual report UUID, stores the returned proposal UUID/full evidence factors, and displays the artifact's actual provenance. A newly submitted English/Hindi report is therefore reviewable rather than cosmetic.

If Safe Mode itself fails after a Live failure, the service catches only typed `SAFE_MODE_FAILED`, commits the raw report plus a replayable failure receipt, then returns the typed error. The bootstrap contract permits an untriaged report without a normalized intake so the preserved evidence is not hidden.

### 3. Correlation and escalation

The inspector selects the proposal associated with the selected report (`src/components/control-room.tsx:92,140-143`). Approve and reject both call `onDecideCorrelation` with that selected proposal ID. Historical ID mapping occurs only for the initial fixture; new proposals use their returned UUID directly.

`StadiumOpsService.decideCorrelation` (`src/server/stadiumops-service.ts:86-142`) validates idempotency with the proposal ID included in the request fingerprint. Rejection marks the proposal rejected and leaves evidence untriaged. Approval either creates a human-approved incident or links evidence to an existing active incident. Linking:

- blocks cross-matchday and resolved targets;
- recomputes the policy floor over linked evidence;
- appends correlation and any severity-change events;
- inserts the report link;
- updates the incident projection/version;
- stores the operator decision and command receipt.

The model never performs that command. `operatorId` is constrained to the literal demo operator at the route schema boundary.

### 4. Playbook and team approval

The UI presents one seeded Gate B crowd/accessibility playbook and two teams. After a second explicit confirmation it calls `POST /api/incidents/:id/actions/approve` with the current incident version.

`StadiumOpsService.approveAction` (`src/server/stadiumops-service.ts:145-170`) rejects resolved/stale incidents, enforces category/severity playbook policy, and validates distinct active team IDs from the incident matchday. It appends playbook/team events, stores assignments, and increments the mutable incident projection version.

No AI-generated operational step is accepted. The model is not a dispatch system.

### 5. Communication draft and approval

After response approval the client separately calls `POST /api/incidents/:id/communications/draft` (`src/components/control-room-client.tsx:111-128`). The server requires an active approved playbook and linked evidence, then asks the bounded intelligence layer for English/Hindi text.

Before persistence, the draft must satisfy Zod plus a conservative deterministic guard against obvious contact details, diagnosis/blame, and consequential verbs not supported by the approved playbook (`src/ai/fallback-intelligence.ts:92-114`). Invalid Live output falls back transparently to Safe Mode. The Safe adapter returns actual Devanagari Hindi.

The UI renders the server-returned English, Hindi, draft UUID, and per-artifact provenance. The fields remain editable. A separate human command approves that exact draft UUID and sends the edited text.

Remaining limitation: the database stores approved edits, but the current domain/API read model returns the original generated text plus approval status, not an immutable approval record containing final public text. This is post-event auditability debt.

### 6. Verify and resolve

The demo's final action is explicitly labelled **Run verified improvement scenario**. It is not presented as a passive monitoring command. The client:

1. creates a new verified improvement report through `POST /api/reports`;
2. approves that report's returned proposal;
3. updates the incident version;
4. calls `POST /api/incidents/:id/resolve` with the linked report ID.

`StadiumOpsService.resolveIncident` (`src/server/stadiumops-service.ts:210-228`) requires an unresolved current version, linked supporting IDs, and at least one normalized `conditions_improving` signal. It appends `incident_resolved`, updates status/version/timestamps, and preserves prior evidence.

The UI now reconciles the complete terminal projection: **Resolved** status, a resolution chronology event, Gate B normal/zero active unresolved, the header count decremented, and no repeat resolution action (`src/components/control-room.tsx:347-360,1104`).

### 7. Live AI, Safe Mode, and provenance

`src/ai/openai-live.ts:38-96` uses server-only `responses.parse`, Zod `text.format`, and `store: false` for normalize, correlate, and communication. Reports are serialized as untrusted observations and the system instructions prohibit autonomous commands, diagnosis, invented sensor data, and novel procedure.

`FallbackIntelligence` enforces one Live deadline (`src/ai/fallback-intelligence.ts:117-129,202`), with SDK retries disabled in `src/server/composition.ts`. It classifies SDK/message timeouts, 429/rate limit, Zod/refusal/empty/semantic invalid output, and provider unavailability (`fallback-intelligence.ts:43-57`). The Safe result passes the same schema. Each artifact stores requested mode, executed mode, latency, operation UUID, optional model/provider, and fallback reason.

The valid API key is stored only in ignored `.env.local`; `.env.example` is blank. The bounded application smoke successfully executed Live normalization and correlation with `gpt-5.6-terra`. No credential value or provider message was printed or stored.

### 8. Persistence and concurrency

The runtime uses one `SQLiteStadiumOpsRepository` with Drizzle queries. The connection enables foreign keys and WAL. Writes are serialized through a process-global queue and `BEGIN IMMEDIATE` (`src/server/sqlite-repository.ts:98-117`).

Normal product APIs expose insert-only reports and append-only timeline events. Incidents are mutable projections updated in the same service command; there is no reducer that rebuilds them from timeline events. Command receipts provide idempotency; resource IDs are now included in path-command fingerprints (`src/server/stadiumops-service.ts:86,145,194,210`).

AI network calls still occur inside the write transaction. This is acceptable at solo-demo scale but can hold the writer lock for the Live deadline. Reset deletes all application rows and is safe only in a dedicated disposable database.

## Route inventory

| Route | Proven behavior |
|---|---|
| `GET /api/bootstrap` | Matchday-scoped zones, teams, incidents, untriaged evidence, pending proposals, and runtime availability |
| `POST /api/reports` | Validate, preserve, normalize, prefilter, propose correlation, record provenance/idempotency |
| `POST /api/correlation-proposals/:id/decision` | Human approve/reject; create/link or leave untriaged |
| `POST /api/incidents/:id/actions/approve` | Human-approved seeded playbook and active teams with optimistic version |
| `POST /api/incidents/:id/communications/draft` | Generate schema/semantic-valid server draft with Safe/Live provenance |
| `POST /api/communication-drafts/:id/decision` | Human approve/reject draft and optional edits |
| `POST /api/incidents/:id/resolve` | Require linked improving evidence and human command |
| `POST /api/demo/reset` | Local-only global replacement of the disposable demo database |
| `POST /api/demo/prepare` | Local-only construction of the Gate B scenario through normal services |

Planned but absent: incident/report/zone read routes beyond bootstrap, reopen, merge, split, and projection replay.

## Findings and disposition

### Hackathon/demo findings

| Priority | Finding and reproduction | Impact | Disposition |
|---|---|---|---|
| P1 | Load the old page, submit/select a new report, approve: the client ignored the selected proposal and mutated the hidden prepared proposal. | Evidence shown and server record changed could differ. | Fixed: server UUIDs/full proposals retained; selected proposal approve/reject; browser regression added. |
| P1 | Approve correlation, switch mode, approve response: mode switching cleared prepared context and the next action reset a different server scenario. | False severity/mode and wrong-resource action. | Fixed: prepare once; mode applies only to the next artifact. |
| P1 | Submit a Live report: the optimistic processing row claimed Live/model/schema-valid before any response. | False provenance during the highest-risk state. | Fixed: no executed provenance until the server artifact arrives. |
| P1 | Complete Safe response: communication displayed hardcoded `Live AI · valid` and static text while a different server draft was approved. | Safe/Live provenance lie and unaudited wording. | Fixed: actual draft/provenance rendered; draft and approval are separate commands. |
| P1 | Complete resolution: live region said resolved while header/map/incident/action remained critical/monitoring. | Directly contradictory terminal state. | Fixed and browser-verified; pre-fix screenshot retained as evidence. |
| P1 | Both Live and Safe normalization throw. | Raw evidence rolled back despite immutability claim. | Fixed with typed failure receipt; regression proves one report/replay/no duplicate. |
| P1 | Live returns wrong zone, noncandidate incident, or unknown evidence UUID. | Fabricated/cross-scope references or FK 500. | Fixed with request-scoped allowlists and Safe fallback. |
| P1 | SDK timeout/refusal/malformed output. | Fallback cause incorrectly recorded as provider unavailable; retry duration exceeded target. | Fixed: typed classification, one total deadline, no SDK retry. |
| P1 | E11 ticket scanner outage in Safe Mode. | Generic crowd classification could correlate unrelated same-zone evidence. | Fixed facilities hazard classification; targeted test added. |
| P1 | Safe communication fallback. | Latin transliteration contradicted the bilingual/Devanagari fixture claim. | Fixed native Devanagari; runtime test added. |
| P1 | Compact/mobile review. | Venue/chronology hidden; no modal focus, Escape, or focus return. | Fixed with mobile Signals/Venue/Review tasks and Radix modal sheet; keyboard regression added. |
| P1 | UI golden/reject/keyboard tests were skipped. | Highest-risk client wiring could regress while CI stayed green. | Activated real browser interaction tests; final counts below. |
| P2 | Malformed/oversized JSON. | 500 telemetry and no app-visible body limit. | Fixed typed 400/413 and 64 KiB limit. |
| P2 | Runtime seed and rich fixture catalog were described as one dataset. | Passing tests did not validate actual runtime counts/data. | Claims corrected; catalogs remain intentionally separate for the event. |
| P2 | “30-case corpus” sounded automated. | Demo overstated evaluation depth. | README/eval docs now say structural catalog; full behavioral corpus remains backlog. |
| P2 | `npm run test:e2e` reused any server already listening on port 3000. | A stale application instance produced five false failures and could also have produced false passes against the wrong build/database. | Fixed: Playwright now owns an isolated configurable port/database and never reuses an existing server; final production run passed 7/7. |

### Post-event production debt

| Priority | Finding | Impact / required action |
|---|---|---|
| P1 production | No authentication/authorization/rate limiting on command, paid-AI, prepare, or reset routes. | Public deployment blocker. Add identity, roles, throttles, reverse-proxy limits, and an auth-appropriate origin/CSRF design. |
| P1 production | Reset deletes all application rows; repository initialization can seed/reset the database. | Data loss in shared storage. Use a dedicated disposable DB now; scope reset before any shared use. |
| P2 | AI calls hold the SQLite writer transaction. | Up to the Live deadline blocks other writers. Move to explicit processing state and two short transactions. |
| P2 | No final approved-communication read record. | Cannot read back the exact edited public text through the domain API. Add immutable approval entity/read model. |
| P2 | Resolved recurrence is prefiltered, but link is blocked and reopen is absent. | Operator must override create; lifecycle is incomplete. Implement reopen before claiming recurrence support. |
| P2 | Runtime DDL and Drizzle migration folder are not one executable path; configured seed script is missing. | Deployment drift. Make migrations/config/seed canonical. |
| P2 | No CSP. | Reduced XSS defense in depth. Add report-only then enforced nonce/hash policy without unsafe shortcuts. |
| P2 | OpenAI response usage/actual response model are discarded. | App cannot report token cost or independently prove returned model. Add metadata-only telemetry. |
| P2 | UI starts from a historical fixture and does not fetch bootstrap/incident detail. | Refresh resets the demo; multi-operator consistency is unsupported. Move to TanStack Query/read models only when post-demo scope justifies it. |
| P3 | No stable OpenAI `safety_identifier`. | Add a one-way hashed operator ID if multi-user identity ships. |

## Claims corrected by this audit

- This is a transactional projection plus append-only audit log, not full event sourcing.
- No in-memory repository implementation exists.
- The runtime seed is 1 matchday / 3 zones / 3 teams / 1 playbook; the richer Meridian catalog is planning/evaluation data.
- Report/proposal/incident/event UUIDs are regenerated; only catalog IDs/seed version are stable.
- The SDK performs zero retries and uses one total deadline.
- The 30 scenarios are not a fully executed Live/Safe corpus.
- The complete browser flow was previously skipped; only the API path was complete.
- Merge, split, reopen, projection replay, several read routes, authentication, rate limiting, and public deployment controls are absent.

## Verification

Integrated verification completed on July 14, 2026. All local hackathon release gates passed, including one bounded Live application smoke and independent Safe fallback regressions.

| Gate | Result |
|---|---|
| TypeScript strict typecheck | PASS |
| ESLint | PASS |
| Vitest | **61 passed, 4 explicit TODO** |
| Playwright | **7/7 passed, 0 skipped** against an isolated production server; one API golden case plus six operator/browser cases covering full correlate-to-resolve, reject/evidence preservation, native controls, axe, and mobile keyboard/dialog behavior |
| Axe | PASS: 0 critical and 0 serious violations |
| Production build | PASS: Next.js 16.2.10 optimized build; 8 static/generated pages and 9 dynamic API routes |
| Dependency audit | PASS: `npm audit --audit-level=moderate` found 0 vulnerabilities |
| Secret scan | PASS: 0 literal-looking keys across 218 repository files; 0 key literals or `OPENAI_API_KEY` names in `.next/static` |
| Live smoke | PASS: configured/executed model `gpt-5.6-terra`; overall 6763 ms; normalize Live 3410 ms, correlate Live 3199 ms; both schema-valid with no fallback; usage/cost unavailable because the adapter does not retain response usage |

The four Vitest TODOs are not hidden: merge/split repository behavior, event projection replay, merge/split routes, and reopen route.
