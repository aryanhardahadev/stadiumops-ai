# API Contract

## Purpose and authority boundary

This contract supports one local-first Next.js application and the protected loop:

`Report -> Normalize -> Correlate -> Escalate -> Approve -> Communicate -> Verify -> Resolve`

There are two kinds of server operations:

- **Intelligence operations** preserve an incoming report and produce schema-valid normalized data, correlation proposals, severity recommendations, or communication drafts. They never approve their own output.
- **Operator commands** accept or reject proposals, choose an approved playbook, assign a team, approve communication, and resolve. Reopen, merge, and split are target-contract operations that have not shipped. Only operator commands may make consequential incident changes.

All browser-facing routes live under `/api`. Implemented Route Handlers validate request bodies and parameters with Zod; repository hydration and intelligence outputs are also validated. An invalid intelligence result cannot mutate incident state.

## Implementation status

This document contains both the implemented local-demo surface and a target contract. Treat routes marked **planned** as design backlog, not current behavior.

| Route | Status |
|---|---|
| `GET /api/bootstrap` | Implemented |
| `POST /api/reports` | Implemented |
| `POST /api/correlation-proposals/:id/decision` | Implemented |
| `POST /api/incidents/:id/actions/approve` | Implemented |
| `POST /api/incidents/:id/communications/draft` | Implemented |
| `POST /api/communication-drafts/:id/decision` | Implemented |
| `POST /api/incidents/:id/resolve` | Implemented |
| `POST /api/demo/reset` and `POST /api/demo/prepare` | Implemented local-demo controls; disabled in production unless explicitly enabled |
| Incident/report/zone read routes beyond bootstrap | Planned |
| Reopen, merge, and split commands | Planned; tests remain explicit TODOs |

The implemented browser UI may use a deterministic historical Safe Mode fixture for its initial presentation. New report, proposal, communication, and resolution commands must retain and act on the actual server IDs and provenance returned by these routes.

## Contract conventions

- IDs are opaque UUID strings. Seed IDs may be stable UUIDs so Playwright selectors and reset are deterministic.
- Timestamps are UTC ISO 8601 strings; the UI formats them in the event timezone.
- Confidence is a finite number from `0` to `1`.
- Every mutation accepts an `idempotencyKey` UUID. Repeating the same command returns the original result.
- No response contains an API key, complete model prompt, hidden reasoning, or raw provider response.
- Explanations contain evidence codes, short operator-facing labels, and report references only.
- `sourceReportIds` always reference immutable evidence.

## Shared Zod vocabulary

The snippets below are the normative shapes to implement in `src/domain/contracts`. They are illustrative TypeScript, not a second runtime implementation.

```ts
import { z } from "zod";

export const Id = z.string().uuid();
export const IsoDateTime = z.string().datetime({ offset: true });
export const Confidence = z.number().finite().min(0).max(1);

export const SourceType = z.enum([
  "fan",
  "volunteer",
  "security",
  "venue_staff",
]);

export const VerificationState = z.enum([
  "unverified",
  "verified",
]);

export const IncidentCategory = z.enum([
  "crowd",
  "security",
  "medical",
  "accessibility",
  "facilities",
  "lost_person",
]);

export const Severity = z.enum(["low", "medium", "high", "critical"]);
export const IncidentStatus = z.enum([
  "awaiting_review",
  "active",
  "monitoring",
  "resolved",
]);
export const ReportLanguage = z.enum(["en", "hi", "hinglish", "unknown"]);

export const SignalCode = z.enum([
  "crowding",
  "slow_movement",
  "pushing",
  "accessibility_route_blocked",
  "queue_spillback",
  "rising_operational_stress",
  "physical_conflict",
  "medical_distress_observed",
  "person_collapsed",
  "facility_hazard",
  "person_reported_missing",
  "conditions_improving",
]);

export const ModeMetadata = z.object({
  requestedMode: z.enum(["live", "safe"]),
  executedMode: z.enum(["live", "safe"]),
  provider: z.literal("openai").optional(),
  model: z.string().min(1).optional(),
  latencyMs: z.number().int().nonnegative(),
  schemaValid: z.literal(true),
  operationId: Id,
  fallbackReason: z.enum([
    "timeout",
    "provider_unavailable",
    "invalid_output",
    "rate_limited",
    "safe_mode_selected",
  ]).optional(),
}).superRefine((value, context) => {
  if (value.requestedMode === "live" && value.executedMode === "safe" && !value.fallbackReason) {
    context.addIssue({ code: "custom", message: "Fallback reason is required" });
  }
});
```

`executedMode` is displayed for each intelligence artifact. A user-selected Safe Mode operation uses `fallbackReason: "safe_mode_selected"`; a Live AI failure records the actual failure category.

## Reports and normalized intake

An incoming report is immutable evidence. Reporter names, ticket-holder identity, phone numbers, and other personal identity fields are intentionally absent.

```ts
export const CreateReportInput = z.object({
  idempotencyKey: Id,
  matchdayId: Id,
  sourceType: SourceType,
  verificationState: VerificationState,
  message: z.string().trim().min(3).max(2_000),
  reportedZoneId: Id.optional(),
  occurredAt: IsoDateTime.optional(),
  requestedMode: z.enum(["live", "safe"]),
});

export const Report = z.object({
  id: Id,
  matchdayId: Id,
  sourceType: SourceType,
  verificationState: VerificationState,
  message: z.string().min(1),
  reportedZoneId: Id.optional(),
  occurredAt: IsoDateTime,
  receivedAt: IsoDateTime,
  contentFingerprint: z.string().min(1),
  duplicateOfReportId: Id.optional(),
});

export const EvidenceFactor = z.object({
  code: z.enum([
    "same_zone",
    "adjacent_zone",
    "same_category",
    "compatible_category",
    "time_proximity",
    "shared_signal",
    "verified_source",
    "conflicting_zone",
    "conflicting_observation",
    "stale_report",
    "possible_duplicate",
    "resolved_incident_recurrence",
  ]),
  label: z.string().min(1).max(160),
  reportIds: z.array(Id).min(1),
});

export const NormalizedIntake = z.object({
  id: Id,
  reportId: Id,
  category: IncidentCategory,
  zoneId: Id.nullable(),
  language: ReportLanguage,
  summary: z.string().min(1).max(280),
  signals: z.array(SignalCode).max(12),
  statedUrgency: z.enum(["unspecified", "routine", "urgent", "immediate"]),
  normalizationConfidence: Confidence,
  safetyFlags: z.array(z.enum([
    "high_risk_category",
    "requires_location_review",
    "possible_duplicate",
    "stale",
  ])),
  mode: ModeMetadata,
  createdAt: IsoDateTime,
});
```

Normalization extracts what the report says; it does not decide incident membership or operator action. Unknown location is represented by `zoneId: null`, never a fabricated venue zone.

## Correlation proposals

The deterministic prefilter returns up to three plausible incident candidates. Correlation intelligence may propose creating an incident, linking to one candidate, or placing the report into operator review.

```ts
export const CorrelationDecision = z.enum(["create", "link", "needs_review"]);
export const ProposalStatus = z.enum(["pending", "approved", "rejected", "superseded"]);

export const CorrelationProposal = z.object({
  id: Id,
  reportId: Id,
  normalizedIntakeId: Id,
  decision: CorrelationDecision,
  candidateIncidentId: Id.nullable(),
  candidateIncidentIdsConsidered: z.array(Id).max(3),
  confidence: Confidence,
  matchedFactors: z.array(EvidenceFactor),
  contradictions: z.array(EvidenceFactor),
  proposedSeverity: Severity,
  policySeverityFloor: Severity,
  status: ProposalStatus,
  mode: ModeMetadata,
  createdAt: IsoDateTime,
}).superRefine((value, context) => {
  if (value.decision === "link" && !value.candidateIncidentId) {
    context.addIssue({ code: "custom", message: "A link proposal requires an incident" });
  }
  if (value.decision !== "link" && value.candidateIncidentId) {
    context.addIssue({ code: "custom", message: "Only link proposals select an incident" });
  }
});

export const DecideCorrelationInput = z.object({
  idempotencyKey: Id,
  decision: z.enum(["approve", "reject"]),
  operatorId: z.literal("demo-operator"),
  operatorRationale: z.string().trim().min(3).max(500),
  override: z.object({
    action: z.enum(["create", "link", "leave_untriaged"]),
    incidentId: Id.optional(),
    severity: Severity.optional(),
  }).optional(),
});
```

An override never rewrites the model proposal. The proposal remains immutable, and the resulting operator decision is appended to the timeline. A rejected or low-confidence report stays in the untriaged queue until explicitly handled.

## Incident projection

An incident is a read projection of approved timeline events, not the source of truth for history.

```ts
export const Incident = z.object({
  id: Id,
  matchdayId: Id,
  title: z.string().min(1).max(120),
  category: IncidentCategory,
  zoneId: Id,
  severity: Severity,
  policySeverityFloor: Severity,
  status: IncidentStatus,
  linkedReportIds: z.array(Id),
  activePlaybookId: Id.nullable(),
  assignedTeamIds: z.array(Id),
  latestSummary: z.string().min(1).max(500),
  requiresHumanConfirmation: z.boolean(),
  version: z.number().int().nonnegative(),
  openedAt: IsoDateTime,
  updatedAt: IsoDateTime,
  resolvedAt: IsoDateTime.nullable(),
});

export const IncidentDetail = z.object({
  incident: Incident,
  reports: z.array(Report),
  normalizedIntakes: z.array(NormalizedIntake),
  pendingProposals: z.array(CorrelationProposal),
  timeline: z.array(z.lazy(() => TimelineEvent)),
  availablePlaybooks: z.array(z.lazy(() => Playbook)),
});
```

The API must not describe zone state as live density. UI summaries use `operationalStress`, derived only from approved incident severity:

```ts
export const OperationalStress = z.enum(["normal", "elevated", "high", "critical"]);
export const ZoneProjection = z.object({
  zoneId: Id,
  label: z.string().min(1),
  operationalStress: OperationalStress,
  activeIncidentIds: z.array(Id),
});
```

## Approved playbooks, assignments, and communication

Playbooks are seeded operational content. Intelligence may choose from the supplied IDs and adapt communication wording, but it cannot add or alter operational steps.

```ts
export const Playbook = z.object({
  id: Id,
  code: z.string().regex(/^[A-Z0-9_]+$/),
  title: z.string().min(1).max(120),
  allowedCategories: z.array(IncidentCategory).min(1),
  minimumSeverity: Severity,
  version: z.number().int().positive(),
  operationalSteps: z.array(z.object({
    id: Id,
    sequence: z.number().int().positive(),
    instruction: z.string().min(1).max(500),
    responsibleTeamType: z.string().min(1).max(80),
  })).min(1),
  communicationGuidance: z.string().min(1).max(1_000),
  active: z.boolean(),
});

export const ApproveActionInput = z.object({
  idempotencyKey: Id,
  operatorId: z.literal("demo-operator"),
  expectedIncidentVersion: z.number().int().nonnegative(),
  playbookId: Id,
  teamIds: z.array(Id).min(1),
  operatorRationale: z.string().trim().min(3).max(500),
});

export const CommunicationDraft = z.object({
  id: Id,
  incidentId: Id,
  playbookId: Id,
  english: z.string().min(1).max(700),
  hindi: z.string().min(1).max(700),
  sourceReportIds: z.array(Id).min(1),
  mode: ModeMetadata,
  status: z.enum(["draft", "approved", "rejected", "superseded"]),
  createdAt: IsoDateTime,
});

export const DecideCommunicationInput = z.object({
  idempotencyKey: Id,
  operatorId: z.literal("demo-operator"),
  decision: z.enum(["approve", "reject"]),
  operatorRationale: z.string().trim().min(3).max(500),
  editedEnglish: z.string().min(1).max(700).optional(),
  editedHindi: z.string().min(1).max(700).optional(),
});
```

## Timeline events

Timeline events are append-only, schema-versioned facts. Each event has a common envelope and a discriminated payload. `actorType: "ai"` can create only proposal/draft events; it cannot create approval, assignment, severity override, resolve, or reopen events.

```ts
const TimelineEnvelope = z.object({
  id: Id,
  incidentId: Id,
  sequence: z.number().int().positive(),
  schemaVersion: z.literal(1),
  actorType: z.enum(["system", "ai", "operator"]),
  actorId: z.string().min(1),
  occurredAt: IsoDateTime,
  idempotencyKey: Id,
});

export const TimelineEvent = z.discriminatedUnion("type", [
  TimelineEnvelope.extend({
    type: z.literal("incident_created"),
    payload: z.object({ reportId: Id, category: IncidentCategory, zoneId: Id, severity: Severity }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("correlation_approved"),
    payload: z.object({ proposalId: Id, reportId: Id, confidence: Confidence }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("correlation_rejected"),
    payload: z.object({ proposalId: Id, reportId: Id, rationale: z.string().min(1) }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("report_unlinked"),
    payload: z.object({ reportId: Id, rationale: z.string().min(1) }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("severity_changed"),
    payload: z.object({ from: Severity, to: Severity, policyFloor: Severity, rationale: z.string().min(1) }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("playbook_approved"),
    payload: z.object({ playbookId: Id, version: z.number().int().positive() }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("teams_assigned"),
    payload: z.object({ teamIds: z.array(Id).min(1) }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("communication_drafted"),
    payload: z.object({ communicationDraftId: Id, mode: ModeMetadata }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("communication_decided"),
    payload: z.object({ communicationDraftId: Id, decision: z.enum(["approved", "rejected"]) }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("incident_resolved"),
    payload: z.object({ rationale: z.string().min(1), supportingReportIds: z.array(Id).min(1) }),
  }),
  TimelineEnvelope.extend({
    type: z.literal("incident_reopened"),
    payload: z.object({ rationale: z.string().min(1), triggeringReportId: Id }),
  }),
]);
```

Merge and split are represented without deleting history: approved links are appended to the destination incident and `report_unlinked` events deactivate links in the source incident. A higher-level merge/split command performs both sides atomically.

## Route shapes

### Read routes

| Route | Response | Notes |
|---|---|---|
| `GET /api/bootstrap?matchdayId=:id` | `{ matchday, zones, teams, incidents, untriagedReports, pendingProposals, runtime }` | Initial TanStack Query payload. `runtime` exposes configured availability, never credentials. |
| `GET /api/incidents?matchdayId=:id&status=:status&severity=:severity` | `{ items: Incident[] }` | Filters are optional and Zod validated. |
| `GET /api/incidents/:incidentId` | `IncidentDetail` | Evidence, proposals, playbooks, and timeline for the inspector. |
| `GET /api/reports?matchdayId=:id&queue=untriaged` | `{ items: Array<{ report, normalizedIntake, proposal? }> }` | Preserves low-confidence reports. |
| `GET /api/zones?matchdayId=:id` | `{ items: ZoneProjection[], label: "Operational stress" }` | Never returns or implies sensor density. |

### Intelligence routes

| Route | Request | Success response | State allowed |
|---|---|---|---|
| `POST /api/reports` | `CreateReportInput` | `201 { report, normalizedIntake, correlationProposal }` | Insert immutable report, normalized artifact, and pending proposal only. |
| `POST /api/incidents/:id/communications/draft` | `{ idempotencyKey, requestedMode }` | `201 { draft: CommunicationDraft }` | Insert a draft only; requires an approved playbook first. |

`POST /api/reports` always returns schema-valid artifacts. If Live AI fails, the response is still `201` with `executedMode: "safe"` and a visible fallback reason. Provider failures become route errors only if Safe Mode itself fails schema validation or persistence fails.

### Operator command routes

| Route | Request | Success response | Preconditions |
|---|---|---|---|
| `POST /api/correlation-proposals/:id/decision` | `DecideCorrelationInput` | `200 { proposal, affectedIncident?, timelineEvents }` | Proposal pending; optimistic version checked when linking. |
| `POST /api/incidents/:id/actions/approve` | `ApproveActionInput` | `200 { incident, timelineEvents }` | Playbook active and allowed for category/severity. |
| `POST /api/communication-drafts/:id/decision` | `DecideCommunicationInput` | `200 { draft, timelineEvent }` | Draft pending; edited text revalidated. |
| `POST /api/incidents/:id/resolve` | `{ idempotencyKey, operatorId, expectedIncidentVersion, rationale, supportingReportIds }` | `200 { incident, timelineEvent }` | Supporting evidence belongs to incident; operator only. |
| `POST /api/incidents/:id/reopen` | `{ idempotencyKey, operatorId, expectedIncidentVersion, rationale, triggeringReportId }` | `200 { incident, timelineEvent }` | Incident resolved; trigger is preserved evidence. |
| `POST /api/incidents/merge` | `{ idempotencyKey, operatorId, sourceIncidentId, destinationIncidentId, reportIds, rationale }` | `200 { source, destination, timelineEvents }` | Atomic; cannot merge different matchdays. |
| `POST /api/incidents/:id/split` | `{ idempotencyKey, operatorId, reportIds, target: { kind: "new" } | { kind: "existing", incidentId }, rationale }` | `200 { incidents, timelineEvents }` | Atomic; source evidence remains queryable. |
| `POST /api/demo/reset` | `{ idempotencyKey, seed: "golden-gate-b-v1" }` | `200 { matchdayId, seedVersion }` | Local demo administrative operation only. |

All operator commands append timeline events and update projections in one repository transaction. `expectedIncidentVersion` yields a conflict instead of silently overwriting concurrent state.

## Error envelope

```ts
export const ApiError = z.object({
  error: z.object({
    code: z.enum([
      "VALIDATION_ERROR",
      "NOT_FOUND",
      "CONFLICT",
      "POLICY_BLOCKED",
      "INVALID_STATE_TRANSITION",
      "SAFE_MODE_FAILED",
      "PERSISTENCE_ERROR",
      "INTERNAL_ERROR",
    ]),
    message: z.string().min(1).max(300),
    requestId: Id,
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    retryable: z.boolean(),
  }),
});
```

| HTTP status | Codes |
|---:|---|
| `400` | `VALIDATION_ERROR`, `INVALID_STATE_TRANSITION` |
| `404` | `NOT_FOUND` |
| `409` | `CONFLICT` |
| `422` | `POLICY_BLOCKED` |
| `500` | `SAFE_MODE_FAILED`, `PERSISTENCE_ERROR`, `INTERNAL_ERROR` |

Provider names, raw outputs, prompts, stack traces, and secrets are logged server-side only after redaction and are never placed in this envelope.

## Deterministic candidate prefilter

The prefilter is deliberately recall-oriented. It never links evidence; it only limits what correlation intelligence may inspect.

1. Select incidents from the same matchday with status `awaiting_review`, `active`, or `monitoring` whose latest evidence is no more than 30 minutes before the report.
2. Also select resolved incidents from the same matchday and previous 60 minutes as recurrence candidates; mark them `resolved_incident_recurrence`.
3. Require an exact zone match or a configured adjacent-zone relationship. A missing report zone may produce `needs_review` but may not be inferred solely from text after normalization confidence below `0.70`.
4. Require the same category or an explicit compatibility pair: `crowd <-> accessibility`, `crowd <-> security`, or `facilities <-> accessibility`.
5. Score candidates deterministically:
   - exact zone `+0.40`; adjacent zone `+0.20`
   - same category `+0.25`; compatible category `+0.12`
   - within 5 minutes `+0.20`; 15 minutes `+0.12`; 30 minutes `+0.05`
   - at least one shared controlled signal `+0.10`
   - resolved recurrence candidate `-0.10`
6. Return at most three candidates scoring at least `0.35`, ordered by score and then incident ID for deterministic ties.
7. Candidate absence permits `create`; conflicting candidates, location uncertainty, stale evidence, or correlation confidence below `0.65` forces `needs_review`.

Exact retries with the same `idempotencyKey` return the existing report. Reports with a new key but the same source, content fingerprint, and 90-second window are still preserved and marked as possible duplicates.

## Deterministic safety-policy invariants

These rules run after schema validation and before any proposal is shown or applied:

- AI output is advisory. It cannot create an approval, assignment, public message approval, resolution, reopen, merge, or split.
- Severity order is `low < medium < high < critical`. Effective severity is never lower than the deterministic floor.
- `pushing` sets a minimum floor of `high`.
- `crowding + accessibility_route_blocked` sets a minimum floor of `high`.
- Corroborated `pushing + accessibility_route_blocked` across at least two reports, with at least one verified volunteer/security/venue-staff source, sets a minimum floor of `critical`. This is the golden Gate B escalation.
- `person_collapsed` sets a minimum floor of `critical` and restricts playbooks to approved medical routing content; no diagnosis is allowed.
- Crowd, security, medical, and accessibility incidents always set `requiresHumanConfirmation: true`. In this MVP all consequential actions require confirmation regardless of category.
- A severity decrease requires an explicit operator command, rationale, and at least one newer linked report containing `conditions_improving`. It may not go below the current policy floor while the triggering evidence remains active.
- Resolution does not erase or retroactively downgrade severity. It changes lifecycle state and cites supporting evidence.
- High-risk incidents may select only active, versioned playbooks whose allowed category and minimum severity match. Model-generated operational steps are rejected.
- Communication remains `draft` until approved. Operator edits are stored alongside, not over, the generated draft.
- A report is never deleted, rewritten, or moved destructively during correlation, merge, or split.

## Live AI and Safe Mode boundary

- The selected demo mode is supplied per intelligence request and remains visible in the returned artifact.
- Live mode calls the server-only OpenAI Responses API with schema-constrained output. The configured runtime model is server configuration, not a client-controlled value.
- Each intelligence stage has a strict timeout and at most one retry for a transient provider failure. A failed or invalid Live result is discarded before persistence.
- Safe Mode is a deterministic adapter implementing the same intake, correlation, and communication interfaces with versioned golden fixtures and rules. It returns the same Zod contracts as Live AI.
- Fallback is operation-scoped. A timeout during correlation does not relabel a previously successful Live normalization; each artifact shows its own mode metadata.
- Switching to Safe Mode never bypasses policy validation, operator approval, event append, or optimistic concurrency.
- Safe Mode output is never presented as Live AI. `requestedMode`, `executedMode`, and `fallbackReason` are always returned to the UI and persisted with the derived artifact.
- If both Live AI and Safe Mode fail validation, the report remains preserved, no incident is mutated, and the route returns `SAFE_MODE_FAILED` with an operator-retry affordance.
