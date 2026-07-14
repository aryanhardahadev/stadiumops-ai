# StadiumOps AI implementation V2 proposal

Status: targeted evolution, not a rewrite. This proposal is based on the July 14, 2026 code, database, browser, security, and test audit.

## Decision

Keep the current stack and the core safety model:

- Next.js Route Handlers and strict TypeScript
- server-only OpenAI Responses integration
- Zod validation plus deterministic safety policy
- SQLite/Drizzle behind `StadiumOpsRepository`
- mutable incident projections with an append-only audit timeline
- explicit human approval for correlation, playbook, communication, and resolution

Do not replace this with hosted infrastructure, WebSockets, RAG, autonomous dispatch, or a full event-sourcing rewrite for Build Week. Those changes add migration risk without improving the protected two-minute flow.

## Evidence-based comparison

| Concern | Current implementation | Proposed V2 | Cost | Demo impact | Risk |
|---|---|---|---:|---:|---:|
| UI truth | Historical fixture is rendered locally; a separate server scenario is prepared for mutations | Explicitly prepare once, retain returned IDs, render actual artifact provenance, and reconcile command results | Medium | Very high | Medium |
| Server state | Command handlers mutate SQLite projections and append timeline events | Keep this pattern; add lifecycle and resource-scope guards | Low | High | Low |
| AI boundary | Structured outputs are schema-valid, with deterministic fallback | Add request-scoped semantic allowlists, a total Live deadline, typed fallback reasons, and deterministic communication screening | Low–medium | High | Low |
| Evidence failure | Report and derived AI artifacts share one write transaction | Short term: commit a typed failure receipt while preserving the report; later: two-phase processing state | Medium | High | Medium |
| Audit model | Reports and timeline have no normal update/delete API; reset is globally destructive | Keep append-only normal operations; scope demo reset to a dedicated demo database or matchday | Medium | Low | Medium |
| Seed data | Runtime seed and rich fixture catalog are separate universes | Name them honestly now; later create one canonical seed adapter if the richer catalog becomes runtime scope | Medium | Medium | Medium |
| Database setup | Runtime executes handwritten DDL; Drizzle migration scripts are incomplete | Make Drizzle migrations/config/seed canonical after the event | Medium | Low | Medium |
| Deployment controls | Local demo has no authentication or rate limiting | Bind locally for Build Week; require authz, CSRF/origin controls where applicable, and rate limits before shared/public exposure | High | None locally | Low if staged |

## Target architecture

```mermaid
flowchart LR
  UI["Operator UI\nserver IDs + per-artifact provenance"]
  API["Next.js Route Handlers\nbody/param/size validation"]
  SVC["StadiumOpsService\nidempotency + lifecycle policy"]
  AI["Bounded intelligence\nLive deadline -> semantic validation -> Safe fallback"]
  POLICY["Deterministic policy\nseverity floor + approved playbooks"]
  REPO["Repository interface"]
  DB[("SQLite\nimmutable reports + audit timeline + projections")]

  UI --> API --> SVC
  SVC --> AI
  SVC --> POLICY
  SVC --> REPO --> DB
  AI --> SVC
  POLICY --> SVC
  DB --> REPO --> SVC --> API --> UI
```

The diagram is intentionally conventional. The architectural advantage is not novelty; it is that every consequential UI state can be traced to one validated server command and one repository record.

## Phased implementation

### Phase 1 — Build Week truth and resilience

1. Retain the server report/proposal/incident/draft IDs returned to the UI.
2. Make approve and reject commands target the selected proposal.
3. Display actual communication text and per-artifact Safe/Live provenance.
4. Reconcile the resolved state across the header, map, incident panel, queue, and timeline.
5. Add semantic output allowlists, typed fallback causes, one Live deadline, resource-aware idempotency, lifecycle guards, and request-body bounds.
6. Activate a real browser golden flow and rejection path.

Expected migration cost: two to four focused engineering sessions. Demo value: very high. Primary risk: changing the UI state model; mitigate with one serial Playwright scenario and deterministic Safe Mode.

### Phase 2 — Honest read models

1. Add read routes or one incident-detail endpoint only where the UI needs authoritative refresh.
2. Represent `analysis_failed` reports explicitly: raw evidence is visible even when no normalized intake exists.
3. Add immutable generated communication plus an approval record containing the final approved English/Hindi text and decision metadata.
4. Add optimistic version input to correlation linking if multi-operator review becomes real scope.

Expected migration cost: medium. Demo value: medium-high. Risk: contract churn; version response schemas and keep adapters at the UI boundary.

### Phase 3 — Persistence and deployment hardening

1. Run one canonical Drizzle migration path; add the missing config/seed implementation and remove duplicate handwritten DDL.
2. Scope reset to a dedicated demo database or one demo matchday. Never auto-delete unrelated data.
3. Add database constraints for active report links/assignments and check affected-row counts.
4. Move AI network I/O outside SQLite write locks using a processing record and two short transactions.
5. Add authentication, role authorization, rate limits, origin/CSRF controls as applicable, CSP, observability, backup/restore, and multi-process concurrency tests before any public deployment.

Expected migration cost: medium-high. Demo value: low. Production value: high.

## Two-phase AI processing design

This is the only material V2 change that should wait until the corrected browser golden flow is locked.

1. Short transaction: validate matchday/zone, deduplicate, insert immutable report, insert `analysis_processing` command state.
2. No write lock: normalize and correlate through Live/Safe intelligence.
3. Short transaction: revalidate request-scoped references, insert AI operation/intake/proposal, complete the command receipt.
4. On total intelligence failure: retain the report, mark `analysis_failed`, return `SAFE_MODE_FAILED`, and permit an operator-visible retry without duplicating evidence.

This removes network latency from `BEGIN IMMEDIATE` while preserving evidence. It is more valuable than a full event-sourcing rewrite and substantially cheaper.

## Rejected alternatives

- **Full event sourcing now:** the code has append-only timeline events but no reducer/replay implementation. Calling it event sourced would be inaccurate; building it now adds demo risk.
- **Hosted PostgreSQL now:** SQLite is sufficient for a single-process local demonstration. Move only when multi-process/shared deployment is authorized.
- **WebSockets or live sensors:** excluded product scope and unnecessary for a deterministic presentation.
- **Autonomous procedures:** violates the human-authority rule and approved-playbook boundary.
- **RAG/vector database:** no demonstrated retrieval problem; it would add cost, latency, and a new trust boundary.

## Success criteria

- The selected UI evidence ID is the ID sent to every consequential command.
- Every displayed Safe/Live badge comes from the artifact returned by the server.
- Missing key, timeout, malformed output, rate limit, and absent Live adapter all produce schema-valid Safe output with the correct public fallback cause.
- If Safe Mode also fails, the raw report remains visible as immutable evidence with an explicit failed-analysis state.
- The complete browser flow and rejection path run without skipped tests.
- Public deployment remains blocked until authentication/rate limiting and reset scoping are implemented.
