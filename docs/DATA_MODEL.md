# Data Model

## Goals

The data model supports an auditable local demo without introducing a hosted service or a heavyweight event-sourcing framework. SQLite is the persistence boundary; Drizzle supplies typed table/query definitions; and a repository interface keeps domain logic independent from storage. There is currently one SQLite repository implementation. No in-memory repository has shipped.

The model separates four concerns:

1. **Immutable evidence** — incoming reports are inserted once and never updated or deleted by product workflows.
2. **Derived intelligence** — normalized intake, correlation proposals, and communication drafts preserve their schema-validated result and per-operation Live/Safe metadata.
3. **Approved facts** — report membership, playbook selection, assignment, communication approval, and lifecycle changes result only from operator commands.
4. **Read projections** — incident rows are mutable projections updated in the same service command as appended audit events. No event reducer/rebuild implementation has shipped, so this is not full event sourcing.

## SQLite and Drizzle conventions

- Use SQLite `text` UUID primary keys generated in the server domain layer.
- Store timestamps as ISO 8601 UTC `text`; validate on repository entry and exit.
- Store booleans as SQLite integers with Drizzle boolean mapping.
- Store controlled arrays and discriminated payloads as JSON `text` with a typed Drizzle `$type<unknown>()`; parse them through the corresponding Zod schema before domain use.
- Enable `PRAGMA foreign_keys = ON` and WAL mode at connection startup.
- Every operator command and its projection updates run in one transaction.
- The runtime currently initializes tables with static DDL in `src/server/db/client.ts`; `drizzle/` is not yet the canonical executable migration path. Consolidating DDL, migration config, and seed scripts is post-event debt.

## Table map

```mermaid
erDiagram
    MATCHDAYS ||--o{ ZONES : contains
    MATCHDAYS ||--o{ TEAMS : operates
    MATCHDAYS ||--o{ REPORTS : receives
    REPORTS ||--o| NORMALIZED_INTAKES : derives
    NORMALIZED_INTAKES ||--o{ CORRELATION_PROPOSALS : produces
    MATCHDAYS ||--o{ INCIDENTS : tracks
    INCIDENTS ||--o{ CORRELATION_PROPOSALS : candidate
    INCIDENTS ||--o{ INCIDENT_REPORT_LINKS : groups
    REPORTS ||--o{ INCIDENT_REPORT_LINKS : supports
    INCIDENTS ||--o{ TIMELINE_EVENTS : records
    PLAYBOOKS ||--o{ PLAYBOOK_STEPS : contains
    INCIDENTS ||--o{ COMMUNICATION_DRAFTS : drafts
    PLAYBOOKS ||--o{ COMMUNICATION_DRAFTS : constrains
    INCIDENTS ||--o{ INCIDENT_TEAM_ASSIGNMENTS : assigns
    TEAMS ||--o{ INCIDENT_TEAM_ASSIGNMENTS : receives
    AI_OPERATIONS ||--o| NORMALIZED_INTAKES : produced
    AI_OPERATIONS ||--o{ CORRELATION_PROPOSALS : produced
    AI_OPERATIONS ||--o{ COMMUNICATION_DRAFTS : produced
```

## Drizzle tables

### `matchdays`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `name` | text | Required; e.g. fictional 2026 International Cup Semifinal |
| `venue_name` | text | Required; fictional venue only |
| `timezone` | text | Required IANA timezone |
| `starts_at` | text | Required ISO timestamp |
| `seed_version` | text | Required, e.g. `golden-gate-b-v1` |
| `created_at` | text | Required |

### `zones`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `matchday_id` | text | FK `matchdays.id` |
| `code` | text | Required; unique per matchday |
| `label` | text | Required |
| `kind` | text | Enum-like: gate, stand, concourse, facility, approach |
| `schematic_x` / `schematic_y` | integer | Stable SVG placement, not GIS coordinates |
| `adjacent_zone_ids_json` | text JSON | Array of zone UUIDs, Zod validated |
| `active` | integer boolean | Required |

Unique index: `(matchday_id, code)`.

### `teams`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `matchday_id` | text | FK `matchdays.id` |
| `code` | text | Required; unique per matchday |
| `label` | text | Required |
| `team_type` | text | Controlled internal response-team type |
| `active` | integer boolean | Required |

No individual volunteer identities are needed for the MVP.

### `reports`

Immutable evidence table. The repository exposes insert/get/list only; no routine update or delete method.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `matchday_id` | text | FK `matchdays.id`; indexed |
| `idempotency_key` | text | Unique |
| `source_type` | text | `fan`, `volunteer`, `security`, `venue_staff` |
| `verification_state` | text | `unverified`, `verified` |
| `message` | text | Required raw evidence, max enforced at boundary |
| `reported_zone_id` | text nullable | FK `zones.id` |
| `occurred_at` | text | Required |
| `received_at` | text | Required; indexed |
| `content_fingerprint` | text | Required; indexed with source/time for duplicate detection |
| `duplicate_of_report_id` | text nullable | Self FK; informational only |

Unique index: `idempotency_key`. Index: `(matchday_id, received_at)`. Duplicate detection index: `(matchday_id, source_type, content_fingerprint, received_at)`.

### `ai_operations`

Records safe-to-display execution metadata without prompts, raw provider output, credentials, or chain-of-thought.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK / operation ID |
| `operation_type` | text | `normalize`, `correlate`, `communication` |
| `requested_mode` | text | `live` or `safe` |
| `executed_mode` | text | `live` or `safe` |
| `provider` | text nullable | `openai` only when applicable |
| `model` | text nullable | Server-selected model identifier |
| `latency_ms` | integer | Nonnegative |
| `schema_valid` | integer boolean | Must be true before artifact insert |
| `fallback_reason` | text nullable | Controlled reason enum |
| `created_at` | text | Required |

The application logs a failed Live attempt in redacted server telemetry, not in a persisted raw-output column. A persisted operation represents the schema-valid artifact ultimately used.

### `normalized_intakes`

One schema-valid normalization per report for the MVP. Reprocessing may be added later through versioning; it is not needed for the golden demo.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `report_id` | text | Unique FK `reports.id` |
| `ai_operation_id` | text | Unique FK `ai_operations.id` |
| `category` | text | Controlled category |
| `zone_id` | text nullable | FK `zones.id`; null means unresolved |
| `language` | text | `en`, `hi`, `hinglish`, `unknown` |
| `summary` | text | Operator-facing bounded summary |
| `signals_json` | text JSON | Controlled signal codes |
| `stated_urgency` | text | Controlled urgency |
| `normalization_confidence` | real | Check `0 <= value <= 1` |
| `safety_flags_json` | text JSON | Controlled safety flags |
| `created_at` | text | Required |

### `incidents`

Mutable read projection. History lives in `timeline_events`; repository command transactions update both.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `matchday_id` | text | FK `matchdays.id`; indexed |
| `title` | text | Required |
| `category` | text | Controlled category |
| `zone_id` | text | FK `zones.id` |
| `severity` | text | Controlled severity |
| `policy_severity_floor` | text | Controlled severity |
| `status` | text | Controlled lifecycle status |
| `latest_summary` | text | Required |
| `requires_human_confirmation` | integer boolean | Required |
| `active_playbook_id` | text nullable | FK `playbooks.id` |
| `version` | integer | Nonnegative optimistic concurrency token |
| `opened_at` | text | Required |
| `updated_at` | text | Required; indexed |
| `resolved_at` | text nullable | Required only when resolved |

Index: `(matchday_id, status, updated_at)`. Index: `(matchday_id, zone_id, category, updated_at)` for deterministic candidate prefiltering.

### `correlation_proposals`

Proposals are immutable except for the terminal decision columns. The original proposal is never rewritten by an override.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `report_id` | text | FK `reports.id`; indexed |
| `normalized_intake_id` | text | FK `normalized_intakes.id` |
| `ai_operation_id` | text | FK `ai_operations.id` |
| `decision` | text | `create`, `link`, `needs_review` |
| `candidate_incident_id` | text nullable | FK `incidents.id`; present only for link |
| `candidate_ids_json` | text JSON | Up to three IDs inspected |
| `confidence` | real | Check `0 <= value <= 1` |
| `matched_factors_json` | text JSON | Zod-validated evidence factors |
| `contradictions_json` | text JSON | Zod-validated evidence factors |
| `proposed_severity` | text | Controlled severity |
| `policy_severity_floor` | text | Deterministic floor |
| `status` | text | `pending`, `approved`, `rejected`, `superseded` |
| `decided_by` | text nullable | `demo-operator` only in MVP |
| `decided_at` | text nullable | Terminal decision time |
| `operator_rationale` | text nullable | Required with terminal decision |
| `override_json` | text JSON nullable | Preserves operator override separately |
| `created_at` | text | Required |

Index: `(status, created_at)`. Only one pending proposal per normalized intake is allowed by a partial unique index where supported; otherwise enforce in the repository transaction.

### `incident_report_links`

Materializes current report membership while retaining link history.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `incident_id` | text | FK `incidents.id`; indexed |
| `report_id` | text | FK `reports.id`; indexed |
| `proposal_id` | text nullable | FK `correlation_proposals.id`; null for operator manual link |
| `linked_by` | text | Operator ID |
| `linked_at` | text | Required |
| `unlinked_by` | text nullable | Operator ID |
| `unlinked_at` | text nullable | Null means active |
| `unlink_rationale` | text nullable | Required when inactive |

At most one active link for a report within an incident. A split deactivates the original link and inserts a new destination link in the same transaction. Neither action alters the report.

### `playbooks`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `code` | text | Required |
| `title` | text | Required |
| `allowed_categories_json` | text JSON | Nonempty category array |
| `minimum_severity` | text | Controlled severity |
| `version` | integer | Positive |
| `communication_guidance` | text | Required |
| `active` | integer boolean | Required |
| `created_at` | text | Required |

Unique index: `(code, version)`.

### `playbook_steps`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `playbook_id` | text | FK `playbooks.id` |
| `sequence` | integer | Positive |
| `instruction` | text | Approved operational text |
| `responsible_team_type` | text | Required |

Unique index: `(playbook_id, sequence)`. These rows are seeded and never generated by the model.

### `incident_team_assignments`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `incident_id` | text | FK `incidents.id` |
| `team_id` | text | FK `teams.id` |
| `assigned_by` | text | Operator ID |
| `assigned_at` | text | Required |
| `released_at` | text nullable | Optional lifecycle closure |

Index: `(incident_id, released_at)` for active assignment reads.

### `communication_drafts`

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `incident_id` | text | FK `incidents.id` |
| `playbook_id` | text | FK `playbooks.id` |
| `ai_operation_id` | text | FK `ai_operations.id` |
| `english` | text | Generated immutable draft |
| `hindi` | text | Generated immutable draft |
| `source_report_ids_json` | text JSON | Nonempty supporting IDs |
| `status` | text | `draft`, `approved`, `rejected`, `superseded` |
| `edited_english` | text nullable | Operator-approved edit, original retained |
| `edited_hindi` | text nullable | Operator-approved edit, original retained |
| `decided_by` | text nullable | Operator ID |
| `decided_at` | text nullable | Decision time |
| `operator_rationale` | text nullable | Required for decision |
| `created_at` | text | Required |

### `timeline_events`

Append-only source of incident history.

| Column | Type | Constraints / purpose |
|---|---|---|
| `id` | text | PK |
| `incident_id` | text | FK `incidents.id` |
| `sequence` | integer | Positive, increasing per incident |
| `schema_version` | integer | `1` for this contract |
| `type` | text | Timeline discriminant from `API_CONTRACT.md` |
| `actor_type` | text | `system`, `ai`, `operator` |
| `actor_id` | text | Required |
| `payload_json` | text JSON | Validated discriminated payload |
| `idempotency_key` | text | Required |
| `occurred_at` | text | Required |

Unique indexes: `(incident_id, sequence)` and `(incident_id, idempotency_key)`. The repository has append/list methods only; no update or delete.

### `command_receipts`

Supports idempotent commands without duplicating timeline events.

| Column | Type | Constraints / purpose |
|---|---|---|
| `idempotency_key` | text | PK |
| `command_type` | text | Required |
| `request_fingerprint` | text | Required; prevents key reuse with different bodies |
| `response_json` | text JSON | Schema-valid response snapshot |
| `created_at` | text | Required |

Reusing a key with the same request returns the stored result. Reusing it with a different request produces `CONFLICT`.

## Incident projection rules

The `incidents` row is updated from timeline events inside the append transaction:

- `incident_created` initializes category, zone, severity, floor, status, and version.
- `correlation_approved` activates an `incident_report_links` row, recomputes summary and policy floor from all active evidence, and increments version.
- `report_unlinked` deactivates only the specified link, recomputes the projection, and increments version.
- `severity_changed` may increase severity immediately after operator-approved correlation; decrease rules are policy-checked and require improvement evidence.
- `playbook_approved` sets `active_playbook_id`; `teams_assigned` adds active assignment rows.
- `incident_resolved` sets status and `resolved_at` but does not lower historical severity or remove links.
- `incident_reopened` clears `resolved_at`, sets active status, incorporates the triggering report through an approved link, and increments version.

Zone operational stress is a query projection over non-resolved incidents:

- no active incident: `normal`
- maximum active severity low/medium: `elevated`
- maximum active severity high: `high`
- maximum active severity critical: `critical`

This is explicitly incident-derived operational stress, not measured crowd density.

## Repository interface

The domain depends on this capability-level interface, not Drizzle. Types are imported from the shared Zod contracts.

```ts
export interface StadiumOpsRepository {
  transaction<T>(work: (tx: StadiumOpsRepository) => Promise<T>): Promise<T>;

  getBootstrap(matchdayId: string): Promise<BootstrapSnapshot>;
  getMatchday(matchdayId: string): Promise<Matchday | null>;
  listZones(matchdayId: string): Promise<Zone[]>;
  listTeams(matchdayId: string): Promise<Team[]>;
  listActivePlaybooks(category: IncidentCategory, severity: Severity): Promise<Playbook[]>;

  insertReport(report: Report): Promise<void>;
  getReport(reportId: string): Promise<Report | null>;
  getReportByIdempotencyKey(key: string): Promise<Report | null>;
  listReportsForIncident(incidentId: string): Promise<Report[]>;
  listUntriagedReports(matchdayId: string): Promise<Report[]>;
  findPossibleDuplicateReports(input: DuplicateLookup): Promise<Report[]>;

  insertAiOperation(operation: AiOperationRecord): Promise<void>;
  insertNormalizedIntake(intake: NormalizedIntake): Promise<void>;
  getNormalizedIntakeByReport(reportId: string): Promise<NormalizedIntake | null>;

  findCorrelationCandidates(input: CandidatePrefilterInput): Promise<IncidentCandidate[]>;
  insertCorrelationProposal(proposal: CorrelationProposal): Promise<void>;
  getCorrelationProposal(proposalId: string): Promise<CorrelationProposal | null>;
  decideCorrelationProposal(decision: CorrelationDecisionRecord): Promise<void>;

  insertIncident(incident: Incident): Promise<void>;
  getIncident(incidentId: string): Promise<Incident | null>;
  getIncidentDetail(incidentId: string): Promise<IncidentDetail | null>;
  listIncidents(query: IncidentQuery): Promise<Incident[]>;
  updateIncidentProjection(incident: Incident, expectedVersion: number): Promise<void>;

  linkReport(link: IncidentReportLink): Promise<void>;
  unlinkReport(input: UnlinkReportInput): Promise<void>;
  listActiveReportLinks(incidentId: string): Promise<IncidentReportLink[]>;

  insertCommunicationDraft(draft: CommunicationDraft): Promise<void>;
  getCommunicationDraft(draftId: string): Promise<CommunicationDraft | null>;
  decideCommunicationDraft(decision: CommunicationDecisionRecord): Promise<void>;

  assignTeams(assignments: IncidentTeamAssignment[]): Promise<void>;
  appendTimelineEvents(events: TimelineEvent[], expectedIncidentVersion: number): Promise<void>;
  listTimelineEvents(incidentId: string): Promise<TimelineEvent[]>;

  getCommandReceipt(idempotencyKey: string): Promise<CommandReceipt | null>;
  saveCommandReceipt(receipt: CommandReceipt): Promise<void>;

  resetDemo(seedVersion: "golden-gate-b-v1"): Promise<{ matchdayId: string; seedVersion: string }>;
}
```

The SQLite implementation maps this interface to Drizzle queries and serialized `BEGIN IMMEDIATE` transactions. Tests use focused fakes for service boundaries and the real local server for the API golden path; there is no interchangeable in-memory repository.

## Golden Gate B state evolution

The runtime seed/reset catalog contains one fictional matchday, three zones, three teams, and one approved playbook. It does not pre-insert background incidents. `/api/demo/prepare` builds the Gate B scenario through the same report and operator-command services used by the API golden test. The richer catalog under `src/fixtures/` is an evaluation/planning fixture, not the runtime database seed.

1. The fan report is inserted unchanged and normalized to Gate B crowd signals. With no candidate, a `create` proposal is produced. Operator approval creates the low/medium Gate B incident and links the report.
2. The verified volunteer report is inserted unchanged and normalizes `pushing` plus `accessibility_route_blocked`. The prefilter selects the Gate B incident. A pending `link` proposal explains zone, category, time, verified source, and shared signals. Approval links it and the deterministic policy sets at least `high`.
3. The verified security report adds `rising_operational_stress`. Its approved link corroborates the two prior reports. Because pushing and the blocked accessibility route are supported across multiple reports including a verified operational source, policy raises the floor to `critical`.
4. The operator approves the seeded crowd/accessibility playbook and response teams. No model-authored operational step is persisted.
5. Communication intelligence drafts English and Hindi messages using only incident evidence and playbook guidance. Operator approval records the final text while retaining the original draft.
6. A newer improvement report is preserved and approved as evidence. The operator resolves the incident with that report ID and rationale. All reports, proposals, decisions, severity transitions, assignments, communication decisions, and resolution remain in the timeline.

The same bounded transitions must be available through both Live AI and deterministic Safe Mode. Catalog IDs are stable; report, proposal, incident, operation, and event IDs are generated UUIDs and differ after reset. Mode metadata and latency are stored per artifact.

## Reset and immutability

Normal product workflows never update or delete a report or timeline event. The local-only reset command currently deletes all application rows, then replaces the fictional demo dataset inside one transaction:

1. Verify the requested seed version.
2. Clear every application table in reverse foreign-key order.
3. Reinsert stable seed IDs and approved playbook versions.
4. Return the seeded matchday ID and version.

Reset must never accept an arbitrary filesystem path, SQL fragment, matchday ID, or fixture filename from the client.

The global delete is acceptable only for a disposable, dedicated local-demo database. Before the repository can share storage with any other matchday, reset must be scoped by demo matchday (including dependent rows) or replaced with database-file recreation outside normal product APIs.
