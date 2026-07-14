Method: dual-agent (A: `/root/domain_api_data` · B: `/root/ui_ux_browser`)

# StadiumOps AI UI/UX and accessibility audit

Target: `src/components/control-room.tsx` and `src/components/stadium-schematic.tsx`  
Browser target: isolated production server, dedicated SQLite database, Chromium at 1440×900 and 390×844.

## Design health score — pre-fix evidence

| # | Nielsen heuristic | Score | Key issue |
|---:|---|---:|---|
| 1 | Visibility of system status | 3 | Async feedback existed, but the terminal projection contradicted the success announcement. |
| 2 | Match system / real world | 3 | Operational language was strong; synthetic evidence creation was ambiguously labelled. |
| 3 | User control and freedom | 2 | Reject was local-only; compact review lacked a reliable escape/focus model. |
| 4 | Consistency and standards | 3 | Visual system cohered; selected UI evidence and mutated server resource could differ. |
| 5 | Error prevention | 3 | Human confirmations were strong; mode switching could reset hidden state. |
| 6 | Recognition rather than recall | 3 | Evidence was co-located, but dense metadata competed with the next decision. |
| 7 | Flexibility and efficiency | 2 | Only report entry had a shortcut; queue tab keyboard behavior was incomplete. |
| 8 | Aesthetic and minimalist design | 3 | Distinctive and disciplined, but persistently micro-dense. |
| 9 | Error recovery | 2 | Errors were announced without reliable retry/rollback/reconciliation. |
| 10 | Help and documentation | 2 | Operational stress was explained; presenter/build mechanics leaked into operator chrome. |
| **Total** |  | **26/40** | **Acceptable — trust and mobile interaction required release fixes.** |

The prior snapshot scored 34/40 and zero P1s. The stronger audit lowered the score to 26/40 because it exercised real actions and compact keyboard behavior rather than grading the initial frame. Trend before remediation: **34 → 26**. The audited snapshot is `.impeccable/critique/2026-07-14T09-16-05Z__src-components-control-room-tsx.md`.

## Anti-pattern verdict

This is not generic AI SaaS. The stadium schematic, immutable evidence chronology, contradiction retention, operational-stress wording, olive/amber palette, and human authority boundary are specific enough to feel designed for the product.

The residue is familiar “AI mission control”: a dark three-column shell, many chips/micro-labels, confidence as a visually dominant number, and a developer-facing Build Trace in operator chrome. Two thin colored side stripes also violated the selected Impeccable visual rules. The audit removed the stripes and kept Build Trace as presenter proof, but production operator scope should move build mechanics behind a debug/presenter mode.

## Independent detector evidence

- Source CLI detector: 0 findings across the two target TSX files. This was not treated as proof of quality.
- Mutable browser preflight and detector injection: successful.
- Browser detector: 47 overlay nodes and 26 mobile findings.
- Valid signal: 21 tiny-text findings at 10–11px across essential provenance, timeline, policy, and evidence copy.
- Lower-value signals: two cramped-padding findings and one flat-type-hierarchy warning.
- False positives: two viewport-edge findings belonged to the transformed, hidden off-canvas inspector rather than visible page overflow.
- Overlay screenshot: [mobile detector overlay](../output/playwright/ui-audit-mobile-detector-overlay-390x844-20260714.png).
- Detector server was stopped and injection temp files were removed.

## Browser evidence before fixes

| State | Evidence |
|---|---|
| Desktop initial proposal | [initial command center](../output/playwright/ui-audit-desktop-initial-20260714.png) |
| Safe flow showing false Live communication label | [communication/Hindi state](../output/playwright/ui-audit-desktop-hindi-20260714.png) |
| Resolved API with visibly unresolved/critical UI | [post-resolution inconsistency](../output/playwright/ui-audit-desktop-post-resolve-inconsistent-20260714.png) |
| Mobile signals-only shell | [390×844 initial](../output/playwright/ui-audit-mobile-initial-390x844-20260714.png) |
| Mobile report simulator | [390×844 simulator](../output/playwright/ui-audit-mobile-simulator-390x844-20260714.png) |

The shared development server on port 3000 showed HMR websocket/reset instability and was excluded from authoritative findings. The audit used a separate production server/database on port 3100.

## Priority findings

### P1 — selected evidence and server action could diverge

- **Audit evidence:** `control-room-client.tsx` accepted a proposal ID but ignored it; `control-room.tsx` stored only status for newly returned proposals and always inspected the static proposal.
- **Reproduction:** submit a new Gate B Hindi report, select it, then review correlation. The old UI said the new report had no proposal and directed the operator to R-108; approval mutated the hidden prepared proposal.
- **Impact:** consequential action against evidence other than the evidence shown—the clearest form of demo theater.
- **Fix:** retain returned report/proposal UUIDs and full proposal/provenance, select the proposal by report, map only the opening historical ID, and make both approve/reject server-backed (`control-room-client.tsx:76-99`; `control-room.tsx:92,140-143,172-240,373-386`).

### P1 — Safe/Live provenance was false

- **Audit evidence:** the Safe Mode proposal/header remained visible while the communication stage hardcoded `Live AI · valid` (pre-fix `control-room.tsx:791`). Processing reports also fabricated executed mode/model/schema success.
- **Reproduction:** complete correlation and response in Safe Mode.
- **Impact:** violates the product's transparent fallback promise and undermines every AI claim.
- **Fix:** processing has no executed provenance; the communication stage renders the server draft and its actual artifact provenance (`control-room.tsx:1047-1064`; `control-room-client.tsx:111-128`). Mode copy is **Next operation**.

### P1 — resolution success contradicted the entire visible projection

- **Audit evidence:** [pre-fix screenshot](../output/playwright/ui-audit-desktop-post-resolve-inconsistent-20260714.png); the old resolve branch appended one local event/announcement but left the header, Gate B stress, severity, and action stage unchanged.
- **Reproduction:** complete the Safe flow through the final confirmation.
- **Impact:** a stadium operator could believe an incident was both resolved and actively critical.
- **Fix:** resolved stage/status, corrected chronology, header decrement, Gate B normal/zero, resolved chip, and no repeat action (`control-room.tsx:347-360,428-429,783-785,1090-1104`).

### P1 — mobile removed essential context and failed modal keyboard behavior

- **Audit evidence:** at 390×844 the operational canvas was `display:none`; Review left focus on its trigger, Tab wrapped to body/background, and Escape did not close.
- **Reproduction:** open the old page at 390×844, keyboard-activate Review, then press Tab/Escape.
- **Impact:** mobile and keyboard users could not reliably inspect venue/chronology or complete the primary decision.
- **Fix:** persistent Signals/Venue/Review task navigation and a Radix modal review sheet with initial focus, focus trap, Escape, inert background, and focus return (`control-room.tsx:407-410,475-508`; `globals.css:358-367`).

### P1 — queue tab state moved without keyboard focus

- **Audit evidence:** ArrowRight changed `aria-selected` to Untriaged while focus remained on Incoming; all tabs stayed tabbable and no tabpanel relationship existed.
- **Impact:** screen-reader/keyboard state diverged from visual state.
- **Fix:** roving `tabIndex`, focused selected tab, stable IDs/`aria-controls`, and named tabpanel (`control-room.tsx:621-650`).

### P1/P2 — ambiguous fixture-based resolution affordance

- **Audit evidence:** **Record monitoring** silently created, linked, and resolved a new improvement report; only the final confirmation disclosed the action.
- **Impact:** a judge or operator could mistake scripted evidence for a passive observation.
- **Fix:** the primary action now says **Run verified improvement scenario** and confirmation says **Create verified fixture evidence & resolve** (`control-room.tsx:1085-1096`).

### P2 — compact touch targets and microtype

- **Audit evidence:** 32–38px controls and 10–11px essential copy; detector counted 21 tiny-text nodes.
- **Impact:** poor one-handed/mobile use and weak booth-distance legibility.
- **Fix:** 48px mobile task controls, at least 44px coarse-pointer targets, and 14px essential compact copy in `globals.css` mobile/coarse-pointer rules.

### P2 — visual side-stripe anti-patterns

- **Audit evidence:** pre-fix `.report-context--inactive` and `.source-excerpt` used 2–3px colored left borders.
- **Impact:** small visual-quality issue; not an accessibility failure.
- **Fix:** full-surface/border treatment consistent with the instrument design.

### P2 — favicon console noise

- **Audit evidence:** the only stable production-console error was a favicon 404.
- **Fix:** added `src/app/icon.svg`.

## Roast by reviewer persona

### Skeptical hackathon judge

Before fixes, the initial frame was polished enough to win a screenshot contest but not a trust contest. The moment a judge submitted a new report, switched modes, or followed resolution, the visible story separated from the database. That was demo theater. The corrected flow now acts on returned IDs and shows actual provenance; the remaining historical opening fixture must still be introduced honestly.

### Stadium-operations expert

The product gets the authority boundary right: evidence stays distinct, contradictions survive, policy floors are deterministic, and seeded procedures require human approval. The weaknesses are operational realism: one fixture incident, no authentication/roles, no reopen path, synthetic improvement evidence, no real final-communication readback, and a confidence number that can attract more attention than contradiction quality. This is a credible simulator, not deployable venue software.

### Staff engineer

The chosen stack is sensible; the state model was not. Local historical fixture state, hidden prepared SQLite state, and optimistic stage state formed three truth sources. The audit reduced the dangerous divergence without forcing a fashionable rewrite. V2 should use authoritative read models and TanStack Query only when the demo is locked, not during visual polish.

### Security reviewer

Server-only keys, Zod, escaped React text, deterministic policy, and generic errors are positives. The product must stay local: unauthenticated paid/destructive routes and global reset are public-deployment blockers. Build Trace should never expose prompts, secrets, or operator-sensitive metadata; it currently does not.

### Accessibility reviewer

The desktop semantic structure, live region, native controls, visible focus, and Radix Build Trace were a reasonable base. Mobile initially erased the venue and used an imitation drawer without dialog behavior. The corrected modal and task navigation address the core keyboard failure; final axe/zoom evidence belongs in the verification section rather than inferred from source.

## Cognitive load and emotional journey

Pre-fix cognitive-load checklist: two failures, moderate load. Four simultaneous regions diluted a single focus, and the inspector presented source, confidence, five matched factors, contradiction, policy floor, and two actions before prioritizing the decision. Grouping and staged confirmation were strengths.

The emotional peak is the inline human confirmation: it clearly states who acts and what changes. The pre-fix emotional valley was terminal contradiction—success announced while the incident stayed critical. The resolved summary now supplies a trustworthy ending.

## What remains

- Move Build Trace to explicit presenter/debug scope for any real operator release.
- Reduce inspector density further: show the top three factors with progressive disclosure and keep contradictions above confidence.
- Add a server-backed initial/bootstrap read model if refresh persistence or multiple operators enter scope.
- Test 200% zoom and at least one real iOS and Android device; emulation is evidence, not a device lab.
- Add visual regression baselines only after the functional golden path is stable.

## Post-fix browser verification

The final checked-in isolated production suite passed **7/7 with 0 skips** in Chromium: one API golden case and six operator/browser cases. The browser cases cover the static human-decision boundary, complete correlation-to-resolution flow, rejected-evidence preservation, native controls, axe, and mobile keyboard/dialog focus return. Axe reported **0 critical and 0 serious violations**. The final Impeccable static detector returned `[]`.

Fresh visual evidence, inspected at original resolution:

| State | Screenshot |
|---|---|
| Desktop control room, 1440 x 900 | [final desktop](../output/playwright/ui-audit-final-desktop-1440x900-20260714.png) |
| Mobile Venue task, 390 x 844 | [final mobile Venue](../output/playwright/ui-audit-final-mobile-venue-390x844-20260714.png) |
| Mobile Review modal, 390 x 844 | [final mobile Review](../output/playwright/ui-audit-final-mobile-review-390x844-20260714.png) |

The Review screenshot shows the close control receiving initial focus; the automated case additionally proves Escape dismissal and focus return. Remaining unproven accessibility work is manual screen-reader use, forced-colors, greater-than-200% zoom/reflow, reduced-motion verification, and physical iOS/Android devices. Desktop inspector/chronology density and mobile Venue overview hierarchy remain P2/P3 polish debt.

Questions skipped: the user explicitly authorized all safe P0/P1 and high-leverage P2 fixes and protected the two-minute golden demo, so the priority/scope questions were already answered.
