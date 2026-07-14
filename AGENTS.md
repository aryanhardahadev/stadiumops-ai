# StadiumOps AI Agent Instructions

## Mission

Build a reliable two-minute Codex Build Week demo for a solo presenter. The protected product loop is:

`Report -> Normalize -> Correlate -> Escalate -> Approve -> Communicate -> Resolve`

Read `PRODUCT.md` and the relevant files under `docs/` before changing product behavior or UI.

## Approved stack

- Next.js with TypeScript
- OpenAI Responses API, server-side only
- Zod validation for all model output
- SQLite with Drizzle behind a repository interface
- TanStack Query for server state
- Tailwind CSS with accessible Radix primitives
- Vitest for domain tests and Playwright for the golden flow

## Non-negotiable product rules

- Preserve every incoming report as immutable evidence.
- AI proposes correlations and actions; a human operator confirms consequential changes.
- High-risk categories may select only approved playbooks. Never invent medical, security, or crowd procedures.
- Show confidence and evidence factors, never hidden chain-of-thought.
- Label incident-derived map status as `operational stress`, not live crowd density.
- Live AI must have a transparent, schema-valid Safe Mode fallback.
- Never expose API keys in client code, logs, screenshots, fixtures, or commits.

## Scope exclusions

Do not add authentication, hosted databases, WebSockets, real sensors, CCTV analysis, GIS, live FIFA data, attendee chat, navigation, prediction, voice, RAG, payments, or autonomous dispatch.

## Parallel ownership

- UI track owns `src/app/`, `src/components/`, and visual styles.
- Domain/API track owns `src/domain/`, `src/server/`, `src/ai/`, and `drizzle/`.
- Fixtures/test track owns `src/fixtures/`, `tests/`, and test utilities.
- The root orchestrator owns shared contracts, dependencies, integration, and final review.

Do not edit another track's owned files without coordinating through the root orchestrator.

## Quality gates

- Keep TypeScript strict and avoid `any`.
- Validate input and output at every API boundary.
- Run the narrowest relevant tests after each coherent change.
- Protect the golden Gate B scenario before adding secondary features.
- Once Live AI, Safe Mode, reset, and the golden Playwright test pass, stop feature work.

## Codex evidence

Record material tasks, prompts, outcomes, tests, and corrections in `docs/CODEX_BUILD_LOG.md`. The log should demonstrate judgment and iteration, not token consumption.
