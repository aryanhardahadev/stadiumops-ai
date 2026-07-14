# Architecture

## System shape

StadiumOps AI is one local-first Next.js application. Browser UI calls server-only route handlers. Route handlers use domain services and a repository interface; OpenAI credentials never cross the server boundary.

```mermaid
flowchart LR
    A["Report simulator"] --> B["Intake route"]
    B --> C["Zod input validation"]
    C --> D["Intake intelligence"]
    D --> E["Candidate prefilter"]
    E --> F["Correlation intelligence"]
    F --> G["Deterministic safety policy"]
    G --> H["Operator review"]
    H --> I["Approved playbook and communication"]
    H --> J["SQLite event timeline"]
    D -. API failure .-> K["Safe Mode fixtures"]
    F -. API failure .-> K
```

## Intelligence pipeline

### 1. Intake intelligence

Produces a normalized report containing source type, verification state, zone, category, observed signals, urgency, language, reported time, and safety flags.

### 2. Correlation intelligence

Receives only plausible incident candidates selected by deterministic time, zone, and category filters. It returns `create`, `link`, or `needs_review`, together with confidence, matched factors, contradictions, and a proposed severity delta.

### 3. Communication intelligence

Runs only after the operator has approved a seeded playbook and assigned teams. It drafts English and Hindi public communication from linked evidence and approved playbook guidance. It cannot select a playbook, approve a command, or create a procedure.

## Runtime model

Use `gpt-5.6-terra` through the Responses API. Validate every structured response with Zod and request-scoped semantic allowlists. Live operations use one configurable total deadline (default 8000 ms) with SDK retries disabled, then return a clearly labelled, schema-valid Safe Mode result. Timeout, rate limit, invalid output, and provider-unavailable causes are recorded separately. If Safe Mode also fails, the raw report is retained and the API returns typed `SAFE_MODE_FAILED`.

## Persistence

SQLite stores immutable reports, incidents, report correlations, playbooks, command receipts, and append-only timeline events. Incident rows are mutable read projections updated alongside appended events; there is no event replay/reducer implementation. The runtime uses one SQLite repository with Drizzle queries and serialized `BEGIN IMMEDIATE` transactions. Tests use focused fakes plus the real local API; no in-memory repository implementation exists.

AI calls currently occur inside the write transaction. This preserves atomic derived artifacts but holds the SQLite writer lock for the Live deadline. The V2 proposal moves intelligence work between two short transactions after the corrected browser golden flow is locked.

## Safety invariants

- AI cannot approve its own correlation or operational action.
- Critical or high-risk severity cannot be lowered solely by model output.
- Medical, security, accessibility, and crowd incidents always show human-confirmation requirements.
- Public communication is a draft until explicitly approved.
- Source reports are never deleted when an incident is split or merged.

## Presentation resilience

The application starts locally, includes deterministic scenario preparation/reset behavior, and supports transparent Safe Mode. Reset currently replaces every application row and is safe only with a disposable dedicated demo database. Public deployment is not part of the Build Week deliverable and is blocked on authentication/authorization, rate limits, reset scoping, CSP, and operational controls.
