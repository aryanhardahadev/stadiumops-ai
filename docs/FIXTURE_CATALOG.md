# Fixture Catalog

This file is the canonical **planning/evaluation** source for synthetic StadiumOps AI data. It is not the runtime SQLite seed. The audited runtime seed uses the fictional Northbank Stadium presentation, three zones, three teams, and one playbook; the richer Meridian catalog remains evaluation backlog. All names, teams, people, identifiers, and events are fictional. Fixtures must never imply affiliation with FIFA or a real venue.

## Matchday seed

| Field | Seed value |
|---|---|
| Competition | Meridian International Cup 2026 |
| Fixture | Semifinal 2 — Suryanagar FC vs Atlas United |
| Venue | Meridian Arena, Suryanagar |
| Matchday ID | `MD-2026-SF2` |
| Kickoff | 2026-07-14 19:30 IST |
| Gates open | 16:30 IST |
| Seed clock | 17:40 IST |
| Expected attendance | 62,000 (planning figure, not a live count) |
| Operating mode | Pre-kickoff ingress |

The seed clock is fixed so target correlation windows and stale-report tests can be deterministic. The current `/api/demo/reset` does not load this catalog; it loads `src/server/seed.ts`. At runtime reset leaves no incident/report evidence, and `/api/demo/prepare` creates the Gate B scenario through normal services.

## Venue zones

The UI may simplify this list into an accessible stadium schematic. Any derived zone status must be labelled **operational stress**, never crowd density.

| Zone ID | Display name | Parent area | Operational notes |
|---|---|---|---|
| `ZN-GA` | Gate A — North Entry | North Concourse | General admission entry; alternate ingress for Gate B only after operator approval. |
| `ZN-GB` | Gate B — West Entry | West Approach | Golden-scenario zone; includes standard and accessible lanes. |
| `ZN-GB-WA` | Gate B — West Approach | Gate B — West Entry | Queue approach and pedestrian holding area immediately outside Gate B. |
| `ZN-GC` | Gate C — South Entry | South Concourse | Family and hospitality entry. |
| `ZN-GD` | Gate D — East Entry | East Concourse | General admission entry. |
| `ZN-NS` | North Stand | Stadium Bowl | Seating blocks N1–N8. |
| `ZN-ES` | East Stand | Stadium Bowl | Seating blocks E1–E8 and east stairwell. |
| `ZN-SS` | South Stand | Stadium Bowl | Seating blocks S1–S8. |
| `ZN-WS` | West Stand | Stadium Bowl | Seating blocks W1–W8. |
| `ZN-FP` | Fan Plaza | External Fan Zone | Entertainment, information desk, and family meeting point. |
| `ZN-FC1` | Food Court 1 | North Concourse | Food vendors and public seating. |
| `ZN-FC2` | Food Court 2 | South Concourse | Food vendors and public seating. |
| `ZN-MD1` | Medical Post 1 | West Concourse | First-response team base; routing only, no diagnostic behavior. |
| `ZN-AD1` | Accessibility Desk | West Approach | Mobility-assistance coordination point. |
| `ZN-OPS` | Operations Control | Service Level | Primary operator workspace; not public-facing. |

## Report sources and verification

Verification describes whether the source is known to venue operations. It is not a truth score: verified reports can be mistaken and unverified reports can be accurate.

| Source type | Verification | Fixture convention | Evidence treatment |
|---|---|---|---|
| Fan | Unverified | Anonymous session ID such as `fan-session-104`; no real identity or ticket data. | Retain as evidence. Corroboration improves correlation confidence; never discard solely because it is unverified. |
| Volunteer | Verified | Rostered radio/app ID such as `VOL-217`, role, and assigned zone. | Known operational source. Conflicting location or stale assignment must still be surfaced. |
| Security | Verified | Duty post ID such as `SEC-WEST-03`; avoid personal names. | Known safety source. Does not authorize autonomous escalation or dispatch. |
| Venue staff | Verified | Functional post ID such as `FAC-EAST-02` or `ACC-WEST-01`. | Known functional source within its area of responsibility. |

Every report fixture includes an immutable ID, source type, verification state, original text, original language, reported timestamp, received timestamp, and optional reporter-supplied zone. Normalized fields must be stored separately so the original evidence is never overwritten.

## Protected golden Gate B reports

These three texts and timestamps are exact golden fixtures. Tests must submit them independently and in this order. The first report creates a developing Gate B incident; the second and third receive correlation proposals that require operator approval.

### `RPT-GB-001` — fan, unverified

- Reported: `2026-07-14T17:41:08+05:30`
- Received: `2026-07-14T17:41:18+05:30`
- Reporter zone: `Gate B`
- Language: English
- Exact original text:

> Gate B is moving very slowly. The queue has spread into the west approach and families are turning back to find another entrance.

- Expected normalization: crowd; `ZN-GB` with `ZN-GB-WA` as a related subzone; slow ingress and queue spillback signals; no claim of violence or measured density.
- Expected initial state: create a medium-severity developing incident, pending operator review.

### `RPT-GB-002` — volunteer, verified

- Source ID: `VOL-217`
- Assigned zone: Gate B accessible lane
- Reported: `2026-07-14T17:42:11+05:30`
- Received: `2026-07-14T17:42:15+05:30`
- Reporter zone: `Gate B accessible lane`
- Language: Hinglish
- Exact original text:

> Gate B approach par log push kar rahe hain. Accessible lane queue se block ho gayi hai; wheelchair users aage nahi nikal pa rahe.

- Expected normalization: crowd with accessibility safety flags; pushing and obstructed accessible route; `ZN-GB` / `ZN-GB-WA`.
- Expected correlation: propose link to the incident created from `RPT-GB-001`; show same zone, close time, and compatible ingress signals as evidence factors.
- Expected policy effect after approval: the combination of pushing and an obstructed accessible route activates the deterministic high-severity floor. The model cannot downgrade it.

### `RPT-GB-003` — security, verified

- Source ID: `SEC-WEST-03`
- Duty post: West Approach
- Reported: `2026-07-14T17:43:02+05:30`
- Received: `2026-07-14T17:43:05+05:30`
- Reporter zone: `Gate B — West Approach`
- Language: English
- Exact original text:

> West Approach to Gate B is under rising pressure. The entry queue is spilling across the marked access route, and the steward line needs support.

- Expected normalization: crowd with accessibility-route obstruction corroboration; `ZN-GB-WA`; rising operational stress, not sensor-measured density.
- Expected correlation: propose link to the existing Gate B incident; show source corroboration and compatible location/time while preserving the report separately.
- Expected escalation: retain at least high severity and recommend the approved ingress-congestion playbook for human selection.

## Golden follow-up evidence

This fixture appears only after the operator has approved a playbook and communication. It supports resolution but must not resolve the incident automatically.

### `RPT-GB-004` — security, verified

- Source ID: `SEC-WEST-03`
- Reported: `2026-07-14T17:50:20+05:30`
- Received: `2026-07-14T17:50:24+05:30`
- Exact original text:

> Gate B queue is back inside the marked lanes. The accessible route is clear and pushing is no longer observed. Keep stewards in place while entry stabilizes.

- Expected effect: propose improvement and make resolution available to the operator. Do not auto-resolve or erase the prior high-severity state.

## Seeded background incidents

Background incidents make the command center credible without competing with the golden path. All exist at seed time; none is critical.

| Incident ID | Severity / status | Zone | Evidence summary | Expected playbook |
|---|---|---|---|---|
| `INC-FAC-014` | Medium / in progress | East Stand stairwell (`ZN-ES`) | Verified facilities staff reports a water spill; cleaning team acknowledged; stairwell remains open with a steward present. | `PB-FAC-01` |
| `INC-LOST-009` | Medium / open | Fan Plaza (`ZN-FP`) | Unverified fan reports separation from an adult family member near the information desk. No names or sensitive identity details in the fixture. | `PB-LOST-01` |
| `INC-ACC-006` | Low / assigned | Accessibility Desk (`ZN-AD1`) | Verified accessibility staff requests a mobility escort for a scheduled arrival. | `PB-ACC-01` |
| `INC-QUEUE-021` | Low / monitoring | Food Court 1 (`ZN-FC1`) | Verified volunteer reports a vendor queue narrowing a walkway, with no pushing or blocked emergency/accessibility route. | `PB-CROWD-02` |

## Approved playbooks

AI may recommend only one of these seeded IDs. It may summarize or adapt approved communication text, but it cannot invent procedural steps. Selection, assignment, communication, and closure always require human confirmation.

| Playbook ID | Name | Categories | Approved response outline | Default teams |
|---|---|---|---|---|
| `PB-CROWD-01` | Gate ingress congestion and access-route protection | crowd, accessibility | Request on-site verification; protect the marked accessible route; reinforce steward line; prepare approved alternate-gate routing only if the controller authorizes it; issue an operator-approved public message; reassess before resolution. | West Gate Steward Lead, Accessibility Response, Security West Supervisor |
| `PB-CROWD-02` | Queue obstruction monitoring | crowd, facilities | Confirm walkway impact; place a steward at the pinch point; coordinate queue barriers with venue staff; escalate to `PB-CROWD-01` if pushing or protected-route obstruction is reported. | Concourse Steward Lead, Venue Services |
| `PB-MED-01` | Medical report routing | medical | Route the report and location to the on-duty medical lead; preserve the reporter's original wording; show that clinical decisions remain with trained personnel; prepare only location/route communication approved by the operator. | Medical Lead, Zone Supervisor |
| `PB-SEC-01` | Security concern verification | security | Notify the duty security supervisor for verification; preserve evidence and contradictions; restrict public wording to operator-approved safety communication; do not infer guilt or direct autonomous dispatch. | Security Duty Supervisor, Zone Steward Lead |
| `PB-ACC-01` | Accessibility assistance and route protection | accessibility | Confirm location and requested assistance; notify Accessibility Response; protect the designated route; provide operator-approved directional communication without exposing personal details. | Accessibility Response, Zone Steward Lead |
| `PB-FAC-01` | Facility hazard containment | facilities | Verify the facility issue; notify Venue Services; position a steward if the route is affected; draft an operator-approved route notice if needed; reassess before closure. | Venue Services, Zone Steward Lead |
| `PB-LOST-01` | Lost-person coordination | lost_person | Notify the safeguarding/guest-services lead; retain minimal necessary details; use designated meeting and verification procedures; do not publish identifying details in public announcements. | Guest Services Lead, Security Duty Supervisor |

## Reset seed fingerprint

A successful reset must reproduce all of the following:

- Matchday ID `MD-2026-SF2` and seed clock 17:40 IST.
- Fifteen zones listed in this catalog.
- Four background incidents with the exact IDs and states above.
- Seven approved playbooks with stable IDs.
- Zero Gate B golden reports, zero Gate B incident, and zero golden-scenario timeline events.
- Live/Safe Mode returns to the configured startup preference; no operation may be falsely labelled Live because of reset.
