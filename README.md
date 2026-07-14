# StadiumOps AI

[![CI](https://github.com/aryanhardahadev/stadiumops-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/aryanhardahadev/stadiumops-ai/actions/workflows/ci.yml)

**StadiumOps AI turns matchday signals into coordinated human action.**

This Codex Build Week project is a local-first command center for a fictional 2026 international football semifinal. It correlates reports from fans, volunteers, security, and venue staff into evidence-backed incidents while preserving human approval for consequential actions.

## Protected demo loop

`Report -> Normalize -> Correlate -> Escalate -> Approve -> Communicate -> Verify -> Resolve`

The working MVP includes:

- a responsive matchday control room with immutable source reports, venue stress map, incident chronology, and a human decision inspector;
- a three-stage intelligence pipeline for report normalization, bounded correlation, and bilingual communication;
- the OpenAI Responses API with Zod Structured Outputs and transparent deterministic Safe Mode fallback;
- SQLite/Drizzle persistence, immutable reports in normal workflows, append-only timeline events, resource-scoped idempotent commands, and optimistic incident versions;
- deterministic severity floors, approved playbooks, and mandatory human confirmation;
- a 30-scenario planning/evaluation fixture catalog plus focused Vitest, Playwright, and accessibility regression checks. The complete E01–E30 corpus is not yet executed automatically.

## Run locally

Requirements: Node.js 20.9 or newer.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

Safe Mode works without credentials. To use the API credits, set these values in `.env.local` - never in browser code or a `NEXT_PUBLIC_` variable:

```dotenv
OPENAI_API_KEY=<paste a valid server-only key here>
OPENAI_MODEL=gpt-5.6-terra
OPENAI_LIVE_DEADLINE_MS=8000
STADIUMOPS_AI_MODE=live
STADIUMOPS_DEMO_MODE=true
```

Live requests use the Responses API with strict schemas, request-scoped semantic validation, one configurable total deadline (eight seconds by default), zero SDK retries, `store: false`, and automatic Safe Mode fallback. The header and per-operation provenance distinguish requested mode from executed mode and record timeout, rate-limit, invalid-output, or provider fallback causes.

The July 14 audit successfully exercised one bounded Live normalization/correlation operation with `gpt-5.6-terra`. Keep the credential only in ignored local `.env.local`; never paste it into chat, commit it, or expose it through a `NEXT_PUBLIC_` variable.

The command center intentionally starts in Safe Mode for the protected demo. `STADIUMOPS_AI_MODE` controls the server bootstrap default summary; the operator's **Next operation** selector controls each new analysis artifact.

`STADIUMOPS_DEMO_MODE=true` enables destructive prepare/reset routes and is appropriate only with a disposable local demo database. Keep it false or absent on any shared/public deployment.

## Verify

```powershell
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

## Two-minute golden scenario

1. Start on the verified Gate B security report and review the proposed correlation.
2. Approve it; deterministic policy raises the existing incident from high to critical.
3. Approve the seeded crowd/accessibility playbook and response teams.
4. Review and approve the English and Hindi public message.
5. Run the explicitly labelled verified-improvement fixture, link it as evidence, and resolve without erasing the critical history.
6. Open **Build Trace** to show how Codex split product, UI, domain/API, fixtures, testing, review, and presentation work.

The event, venue, teams, and data are entirely fictional and have no official tournament or venue affiliation. This prototype assists human operators; it does not autonomously dispatch teams, diagnose emergencies, or claim safety guarantees.

This hackathon build is intentionally local-first and omits authentication and rate limiting. It also uses a globally destructive reset inside its dedicated demo database. Add authentication/authorization, rate limits, reset isolation, and the production controls in [the security audit](docs/SECURITY_AND_API_AUDIT.md) before exposing any operator or demo route to a public/shared network.

Audited behavior, remaining debt, and the presenter path are documented in [the complete audit](docs/COMPLETE_AUDIT.md), [UI/UX audit](docs/UI_UX_AUDIT.md), [V2 proposal](docs/IMPLEMENTATION_V2_PROPOSAL.md), and [two-minute demo script](docs/DEMO_SCRIPT.md).
