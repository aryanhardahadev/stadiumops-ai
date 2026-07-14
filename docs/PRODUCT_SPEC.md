# StadiumOps AI Product Specification

Status note: this is the target product specification. The audited Build Week MVP implements the Gate B report/correlate/approve/communicate/verify/resolve loop; merge, split, reopen, rich background fixtures, and several read routes remain planned. See `docs/COMPLETE_AUDIT.md` and `docs/API_CONTRACT.md` for proven implementation status.

## Objective

Ship a convincing Codex Build Week product, not a chatbot or a generic incident dashboard. StadiumOps AI helps a stadium operations controller convert fragmented human reports into evidence-backed, human-approved operational action.

## Signature capability

Multiple reports about the same developing situation are proposed as one evolving incident. The operator sees the source evidence, confidence, matching factors, contradictions, and severity change before accepting the correlation.

## Golden scenario

1. A fan reports a slow, crowded entrance at Gate B.
2. A verified volunteer reports pushing and a blocked accessibility lane.
3. Security reports rising operational stress in the adjacent approach.
4. Intake intelligence normalizes each report.
5. Correlation intelligence proposes that all three support one Gate B incident.
6. Deterministic safety policy raises the severity floor when pushing and an obstructed accessibility route are both present.
7. The operator approves the correlations, selects an approved crowd-management playbook, assigns teams, and approves English and Hindi announcements.
8. Follow-up evidence indicates improvement; the operator resolves the incident with a complete timeline.

## Incident categories

- crowd
- security
- medical
- accessibility
- facilities
- lost_person

## Required operator capabilities

- Inspect live and untriaged reports.
- Review proposed report-to-incident correlations.
- Merge, split, reject, or override AI proposals.
- Inspect severity signals, confidence, contradictions, and source verification.
- Select and approve a seeded operational playbook.
- Assign an internal response team.
- Review English and Hindi public communication.
- Resolve or reopen an incident.
- Reset the fictional matchday to the golden seed state.
- Switch visibly between Live AI and Safe Mode.

## Required edge cases

- Duplicate reports from the same source.
- Similar but unrelated incidents in the same zone.
- Conflicting locations or observations.
- Stale reports.
- Low-confidence correlation.
- Hindi, Hinglish, misspellings, and incomplete language.
- A new report about a resolved incident.
- Invalid model output, timeout, or unavailable API.
- Attempts to downgrade a high-risk incident without adequate evidence.

## Explicitly out of scope

Authentication, real ticketing or attendee identities, sensors, camera/video processing, crowd-density claims, real maps, live tournament feeds, prediction, attendee chat, autonomous response, and production emergency deployment.
