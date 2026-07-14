# StadiumOps AI UI Blueprint

Status note: this is a design target, not a verification report. Actual desktop/mobile behavior, accessibility evidence, deviations, and fixes are recorded in `docs/UI_UX_AUDIT.md`.

## 1. Physical scene and design stance

**Scene sentence:** A solo stadium operations controller works an evening semifinal from a dim command booth, with the floodlit venue beyond the glass and multiple reports arriving under time pressure; the interface must stay legible at arm's length, feel calm under escalation, and make consequential approvals unmistakable.

This scene requires a dark interface, but not a theatrical “dark mode.” StadiumOps AI should resemble a disciplined operational instrument: matte surfaces, precise dividers, compact typography, and a small amount of signal color reserved for state. The visual system is **Restrained**: neutral architecture carries at least 90% of the surface, while the seed color and semantic severity colors carry interaction and state.

The surface should borrow deliberately from three references:

- **Airport operations control flight strips:** compact evidence ordering, source identity, timestamps, and state that can be scanned without opening every item.
- **Reuters live-event terminals:** a readable chronology with clear provenance and no decorative telemetry.
- **Football broadcast tactical boards:** an immediately understandable venue silhouette and spatial relationships, without imitating a broadcast package or using official tournament branding.

It must not resemble a generic SaaS analytics dashboard, a neon cyberpunk control room, a collection of floating cards, or a football fan app.

## 2. Primary operator task

The primary task is to decide whether fragmented reports describe one evolving incident, understand why severity changed, and approve a bounded operational response without losing the source evidence.

The protected visual flow is:

`Incoming report -> Normalized evidence -> Correlation proposal -> Escalation signal -> Operator approval -> Communication -> Resolution`

The interface must always answer four questions within one view:

1. What changed?
2. What evidence supports it?
3. What is AI proposing, and with what confidence or contradiction?
4. What decision belongs to the operator now?

## 3. Information architecture

### Persistent command bar

The top command bar spans the viewport and establishes context without behaving like a marketing header.

- Product mark: a simple wordmark, `StadiumOps AI`; no crest, trophy, ball, or tournament logo.
- Event context: `2026 International Cup · Semifinal · Northbank Stadium` and match phase/time.
- Runtime state: a clearly labelled `Live AI` or `Safe Mode` status with latency and last successful operation available on focus/expand.
- System health: API/schema validation state, local event store state, and current unresolved count in compact text.
- Utilities: `Build Trace`, keyboard help, and reset in an overflow menu. Reset uses an explicit confirmation dialog because it destroys the current demonstration state.

The command bar is 52–56px high and remains fixed. It should not contain large metrics or decorative branding.

### Left: report rail — “Signals”

This rail owns incoming evidence, not incidents.

- Queue controls: `Incoming`, `Untriaged`, and `Linked` views with counts.
- Compact source filters: fan, volunteer, security, venue staff.
- Chronological report strips showing source type, verification status, reported time, zone, short original excerpt, language, and processing state.
- A selected strip reveals its normalized fields without replacing the original wording.
- Duplicate, stale, contradictory, and low-confidence flags use icon + text, never color alone.
- A fixed-bottom `Submit report` control expands an inline simulator tray within the rail. It must not open a separate app or impersonate a real attendee interface.

Report strips are rows divided by hairlines, not individual elevated cards. The original report remains visually primary; normalized fields appear as a secondary disclosure.

### Center: operational canvas — “Venue state”

The central column owns spatial understanding and the incident's evolving chronology.

Top region:

- Venue schematic labelled **Operational stress — derived from submitted reports, not live crowd density**.
- Zone legend for normal, watch, elevated, and critical operational stress.
- A compact incident overlay list aligned to the schematic rather than floating over arbitrary positions.
- Gate B becomes the visual focus during the golden scenario, while background incidents remain quiet but visible.

Bottom region:

- An incident chronology for the selected incident: creation, proposed links, operator decisions, severity changes, playbook approval, assignment, communication approval, follow-up evidence, and resolution.
- Each timeline entry names the actor (`AI proposal`, `Policy floor`, or operator), time, state change, and linked evidence.
- The deterministic policy intervention must be visually distinct from the AI recommendation. It should read `Policy floor applied` and name the triggering signals, not imply that the model decided the floor.

The center is one continuous working surface split by an internal horizontal divider. Avoid nesting the map and timeline inside matching cards.

### Right: decision inspector — “Review & act”

The inspector is contextual and changes with the selected report, proposal, or incident. It is where human authority remains visible.

For a correlation proposal it contains:

- Proposed action: `Link to INC-014 · Gate B approach` or `Create new incident`.
- Confidence as a labelled value and scale, not a circular gauge.
- Matched factors, contradictions, source verification, and recency.
- Side-by-side links to immutable source reports.
- Operator actions: approve link, reject proposal, choose another incident, or create a separate incident.

For an active incident it contains:

- Current severity and the previous severity, with the cause of change.
- Approved playbook selector limited to seeded options.
- Team assignment.
- Internal action summary labelled `Suggested action — operator confirmation required`.
- English and Hindi communication drafts, editable before approval.
- Resolve/reopen controls and the conditions that justify the state change.

Consequential actions use an inline confirmation band that summarizes the exact mutation before the final confirmation. Do not default to modal dialogs. Use an alert dialog only for destructive global reset.

## 4. Desktop layout

### 1440 × 900 target

Use a full-height application shell below the command bar:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Command bar · event · Live AI/Safe Mode · health · Build Trace             │
├──────────────────┬───────────────────────────────────┬───────────────────────┤
│ Signals          │ Venue state                       │ Review & act          │
│ 304 px           │ minmax(560 px, 1fr)               │ 380 px                │
│                  │                                   │                       │
│ report queue     │ stadium schematic                 │ evidence/proposal     │
│                  │                                   │                       │
│                  ├───────────────────────────────────┤ approval controls     │
│ submit tray      │ selected incident chronology      │ communication         │
└──────────────────┴───────────────────────────────────┴───────────────────────┘
```

- Columns meet at crisp 1px dividers; there are no large gutters or floating panel shadows.
- The center column owns remaining width and never shrinks below the schematic's readable minimum.
- Each column has its own controlled scroll region. The command bar and contextual action footer remain fixed.
- Dense content uses 8, 12, 16, 24, and 32px spacing steps. Large empty “breathing room” is inappropriate during active operations.

### 1180–1439px

- Left rail contracts to 272px; right inspector contracts to 344px.
- Report excerpts truncate to two lines while source and state remain visible.
- English/Hindi communication switches from two columns to tabs within the inspector.
- The schematic removes secondary labels before reducing primary gate labels.

### 1024–1179px

- Preserve Signals + Venue state as the base two-column workspace: 248px and `minmax(0, 1fr)`.
- The decision inspector becomes a persistent edge sheet opened from the selected proposal/incident. It is a non-modal Radix `Sheet`/`Dialog` presentation with a 380px maximum width, focus management, and an explicit close control; the venue remains visible behind it.
- A pinned `Review` action in the center chronology opens the sheet and shows the count of pending operator decisions.
- The venue schematic hides decorative/secondary geometry and retains gates, stands, medical/accessibility points, incident markers, and the operational-stress legend.
- No horizontal page scrolling is permitted at 1024px.

### Below 1024px

This is not the presentation target, but the app must fail gracefully. Use three task tabs—`Signals`, `Venue`, `Review`—with preserved selection and a persistent runtime-state header. Do not attempt to compress all three columns into unusable slivers. Mobile attendee UI is out of scope.

## 5. Stadium SVG concept

The stadium schematic is a semantic operational diagram, not a map, sensor visualization, or illustration.

### Geometry

- A simplified elliptical bowl with four named stands around a restrained pitch rectangle.
- Four gate approaches extend beyond the bowl. Gate B includes a clearly drawn accessibility lane and adjacent security approach because those relationships drive the golden scenario.
- Operational landmarks use concise geometry: medical desk, accessibility desk, security checkpoint, food court, and fan-zone plaza.
- Dashed route lines are permitted only where they encode a real access or response route.
- Incident markers sit at meaningful zone anchors and show severity using symbol, label, and color.

### State encoding

- Normal: neutral boundary and no fill emphasis.
- Watch: dotted center marker plus `Watch` label.
- Elevated: solid diamond marker plus amber label.
- Critical: octagonal marker with `Critical` label and a heavier zone outline.
- Selected: seed-color focus ring around the active zone, separate from severity color.
- Accessibility obstruction: accessibility icon plus `Lane obstructed`; never infer it from a generic red fill.

The map title and accessible description must state that stress is **incident-derived**. Never use heat-map language, density percentages, flowing people particles, or sensor-like animation.

### SVG accessibility

- Give the SVG a visible title and programmatic `<title>`/`<desc>`.
- Each interactive zone is keyboard focusable and exposes zone name, operational-stress state, and unresolved incident count.
- Mirror zone state in an adjacent semantic list so essential information does not depend on SVG interpretation.
- Use icons and text in addition to color.
- Keep a minimum 44×44 CSS-pixel interaction target for gate/zone selection.

## 6. Interaction and state model

### Report submission

1. `Submit report` expands the simulator tray in the Signals rail.
2. Operator chooses source type/verification, report language, optional zone hint, and enters the original message.
3. On submit, the new immutable report strip appears immediately with `Normalizing…` and a compact skeleton for derived fields.
4. Intake completion reveals normalized zone/category/signals and clearly labels whether the result came from Live AI or Safe Mode.
5. Correlation processing changes the strip to `Proposal ready` or `Needs review`; it never silently links a report.

### Correlation review

- Selecting `Proposal ready` synchronizes all three columns: source report in Signals, relevant zone and incident in Venue state, and evidence comparison in Review & act.
- Approve/reject/choose another incident are presented together as the operator's decision set.
- Approval appends a timeline event, updates the incident projection, and briefly highlights the new evidence connection.
- Rejection keeps the report immutable and moves it to Untriaged or a new-incident path.
- Contradictory evidence stays visible after approval.

### Escalation

- A severity change uses a compact before→after label and names its source: model proposal, deterministic policy floor, or operator override.
- When pushing and an obstructed accessibility lane are both present, the policy-floor event enters the timeline and the right inspector explains why downgrade is unavailable.
- Severity changes do not trigger a flashing screen or continuous pulsing.

### Approval and communication

- Selecting a playbook previews the approved procedure identity and bounded steps.
- `Prepare response` reveals internal assignment plus English/Hindi drafts inline.
- `Approve communication` first shows an inline confirmation band containing the audience, channels, and exact current drafts.
- Approved communication becomes an immutable timeline event; subsequent edits create a new draft rather than rewriting history.

### Resolution and recurrence

- Resolve is available only with operator rationale or follow-up evidence.
- Resolution appends to the timeline and quiets, but does not erase, the map marker.
- A later report can propose `Reopen INC-014` or `Create linked incident`; the operator sees the distinction before confirming.

### Runtime states

- **Live AI:** neutral seed-color label, model name, latency, and schema-valid indicator.
- **Safe Mode:** persistent amber label with plain-language reason; affected results carry `Safe Mode fixture` provenance.
- **Timeout/invalid output:** report remains unmutated, one retry is represented as processing, then the affected step moves transparently to Safe Mode.
- **Offline/local store error:** block mutations, preserve visible evidence, and show a specific recovery action.
- **Empty queue:** explain how to inject the first report and retain the venue schematic.
- **Loading:** use row or panel skeletons shaped like final content; no centered spinner.
- **Reset complete:** return focus to the command bar and announce seed restoration through a polite live region.

## 7. Accessible component inventory

Use accessible Radix primitives where they preserve conventional behavior; keep custom rendering for dense evidence rows and the SVG.

| Component | Primitive/semantics | Required states and behavior |
|---|---|---|
| Command bar | `<header>` + `<nav>` | fixed, skip-link target, logical tab order |
| Runtime status | status text + disclosure/popover | Live/Safe text always visible; details on focus/click |
| Queue views | Radix Tabs | selected state, arrow-key movement, counts in accessible names |
| Report strip | semantic button within list item | default, hover, focus, selected, processing, proposal, error, stale, duplicate |
| Source/verification marks | icon + text | never icon-only or color-only |
| Report simulator | inline region + native form controls | labelled fields, validation summary, submit loading, preserve draft on failure |
| Stadium zones | focusable SVG groups + mirrored list | selected, watch/elevated/critical, keyboard activation, 44px targets |
| Incident chronology | ordered list | actor, timestamp, event, evidence links; newest/oldest order explicitly stated |
| Confidence display | labelled meter or text scale | numeric value plus plain-language band; no gauge-only encoding |
| Evidence factors | description list | matched and contradictory groups announced distinctly |
| Playbook selector | Radix Select | only approved seeded options; selected playbook summary follows control |
| Assignment control | Combobox or Select | team name and availability; loading/error/empty states |
| Communication editor | labelled textareas + language tabs at narrow widths | English/Hindi labels, draft status, character count, approval state |
| Inline confirmation band | `role="region"`, labelled | mutation summary, confirm/cancel, focus moves to summary then returns to trigger |
| Edge inspector | Radix Dialog/Sheet at 1024px | focus trap only while open, Escape closes, background remains visually legible |
| Reset confirmation | Radix AlertDialog | explicit destructive copy; safe default receives initial focus |
| Build Trace | Radix Drawer/Sheet | secondary utility; never interrupts golden flow |
| Notifications | restrained toast + live region | durable state also appears in timeline; toast is never sole evidence |

Global requirements:

- WCAG 2.2 AA contrast and visible `:focus-visible` treatment.
- Keyboard access to every protected-flow action.
- Severity conveyed with label, icon/shape, and color.
- Hindi text renders without clipping or a reduced font size.
- Status updates use `aria-live="polite"`; urgent-looking visuals must not create an assertive screen-reader flood.
- Tooltips supplement labels; they never contain essential instructions.

## 8. Typography direction

Use one disciplined UI family rather than a display/body pairing:

- **Primary:** IBM Plex Sans Variable.
- **Hindi:** IBM Plex Sans Devanagari or Noto Sans Devanagari as a script-specific fallback.
- **System fallback:** `system-ui, sans-serif`.

Use fixed product sizes, not fluid hero typography:

- 12px / 16px: timestamps, source metadata, compact status.
- 13px / 18px: dense labels and report metadata.
- 14px / 20px: default UI and evidence copy.
- 16px / 22px: panel titles and primary incident labels.
- 20px / 26px: selected incident title.
- 24px / 30px: rare command-center heading or empty-state title.

Weights should stay between 400 and 650. Use tabular numerals for time, confidence, incident IDs, and counts. Uppercase is limited to short state tokens where it materially improves scan speed; do not place tracked uppercase eyebrows above every section. Avoid monospaced body copy and oversized metrics.

## 9. Color system

### Strategy

The palette is composed around the approved seed `oklch(0.650 0.100 110.0)`. The seed reads as a controlled chartreuse-olive signal against dark neutral architecture. It is an interaction/focus color, not a “football green” wash.

```css
:root {
  /* Architecture */
  --bg: oklch(0.115 0.006 110.0);
  --surface-1: oklch(0.150 0.008 110.0);
  --surface-2: oklch(0.185 0.010 110.0);
  --surface-raised: oklch(0.225 0.012 110.0);
  --divider: oklch(0.300 0.012 110.0);

  /* Type */
  --ink: oklch(0.940 0.012 110.0);
  --ink-secondary: oklch(0.745 0.016 110.0);
  --ink-muted: oklch(0.625 0.015 110.0);
  --ink-disabled: oklch(0.475 0.012 110.0);

  /* Brand/action */
  --signal: oklch(0.650 0.100 110.0);
  --signal-soft: oklch(0.270 0.045 110.0);
  --action-fill: oklch(0.440 0.085 110.0);
  --on-action: oklch(0.970 0.008 110.0);
  --focus-ring: oklch(0.760 0.120 110.0);

  /* Semantic states */
  --critical: oklch(0.620 0.180 28.0);
  --critical-soft: oklch(0.245 0.055 28.0);
  --high: oklch(0.750 0.135 78.0);
  --high-soft: oklch(0.270 0.048 78.0);
  --info: oklch(0.700 0.105 235.0);
  --info-soft: oklch(0.245 0.042 235.0);
  --resolved: oklch(0.690 0.090 155.0);
  --resolved-soft: oklch(0.245 0.040 155.0);
}
```

Usage rules:

- `--signal` marks selection, current focus, Live AI provenance, and primary map selection. It must not fill large panels.
- Filled primary actions use the darker `--action-fill` with `--on-action`; the mid-lightness seed is not used behind small text.
- Critical and high colors appear only where operational state requires them. Inactive content remains neutral.
- Safe Mode uses amber (`--high`) with the explicit text `Safe Mode`; critical red is reserved for incident severity and blocking failures.
- Do not use gradients, glow, glass blur, wide shadows, decorative grid backgrounds, or color side-stripes.
- Panels are separated by surface changes and dividers. If elevation is necessary for the inspector sheet, use one compact shadow with no simultaneous decorative border.
- Verify all final text/background combinations in-browser; the token values are a direction, not a substitute for contrast testing.

## 10. Motion

Motion communicates state change and stays within 150–220ms using an ease-out-quart/expo curve.

- New report: a short background-color settle and 4px positional transition within the list; content is visible by default.
- Processing stage: a restrained progress track or skeleton shimmer. No rotating AI icon.
- Approved correlation: the source-to-incident connector draws once, then becomes static.
- Severity change: before→after label crossfades once; the map outline transitions once. No continuous pulse.
- Inspector: 180–220ms edge transition at narrow desktop widths.
- Timeline append: one 160ms reveal for the new event only, without replaying the full list.
- Toasts: 180ms enter/exit; durable results remain in the timeline.

Under `prefers-reduced-motion: reduce`, remove translation, connector drawing, shimmer, and map transitions. Use instant state changes or a brief opacity crossfade. No essential meaning may depend on animation.

## 11. Distinctive details that earn their place

- **Evidence threads:** thin, semantic connectors in the center chronology show which immutable reports support each incident event. They appear only for the selected incident.
- **Authority stamp:** every consequential timeline event carries one of three compact actor marks—`AI proposed`, `Policy enforced`, or `Operator approved`—so responsibility is unambiguous.
- **Operational stress key:** the legend explicitly explains that states derive from submitted reports. This small piece of copy is part of the product's trust model.
- **Bilingual comparison:** at wide desktop widths, English and Hindi drafts align line-by-line in one inspector section, making communication review feel operational rather than generative.
- **Build Trace:** a secondary drawer reports Codex planning, implementation, tests, and corrections. It uses the same chronology vocabulary as the product without competing with the operator workflow.

These details are functional. Do not add decorative field lines, football textures, fan imagery, animated scoreboards, trophies, flags, or pseudo-live telemetry.

## 12. Implementation acceptance criteria

### Structure and responsiveness

- [ ] At 1440×900, Signals, Venue state, and Review & act are simultaneously visible with approximate widths of 304px, flexible center, and 380px.
- [ ] At 1024px, Signals and Venue state remain usable and Review & act opens as an accessible edge sheet without horizontal page scrolling.
- [ ] Each column has predictable internal scrolling; the command bar and current decision actions do not scroll out of reach.
- [ ] The layout is a continuous instrument panel separated by dividers, not a grid of identical floating cards.

### Golden-flow comprehension

- [ ] Selecting a report synchronizes the evidence row, relevant stadium zone, incident chronology, and inspector.
- [ ] The second and third Gate B reports show a correlation proposal without silently linking themselves.
- [ ] Confidence, matched factors, contradictions, source verification, and immutable original reports are visible before approval.
- [ ] The pushing + blocked-accessibility-lane policy floor is labelled as deterministic policy, not AI authority.
- [ ] Playbook, assignment, bilingual communication, and resolution each require an explicit operator action and append a visible timeline event.
- [ ] Live AI and Safe Mode provenance remain visible during every affected result.

### Stadium schematic

- [ ] The SVG labels itself `Operational stress` and states that it is derived from reports, not sensor-measured crowd density.
- [ ] Gate B, its accessibility lane, and its adjacent approach are spatially understandable without a legend lookup.
- [ ] Severity uses shape/icon, label, and color; selected zone uses a separate seed-color focus treatment.
- [ ] Every interactive zone is keyboard reachable, has a 44×44px target, and exposes a meaningful accessible name.
- [ ] Equivalent zone state is available in a semantic list outside the SVG.

### Components and states

- [ ] Interactive components implement default, hover, focus-visible, active, disabled, loading, and error states where applicable.
- [ ] Report intake covers normalizing, correlation processing, proposal-ready, needs-review, duplicate, stale, invalid-output, timeout, and Safe Mode states.
- [ ] Loading uses content-shaped skeletons; empty states teach the next operator action.
- [ ] Reset is the only default alert-dialog flow; ordinary approvals use inline confirmation.

### Visual quality

- [ ] All authored colors use OKLCH tokens and are composed around `oklch(0.650 0.100 110.0)`.
- [ ] The seed color occupies less than 10% of the interface and is reserved for focus, selection, action, and provenance.
- [ ] The implementation contains no gradient text, decorative gradients, neon glow, glass cards, decorative grids, wide ghost-card shadows, colored side-stripes, or official FIFA marks.
- [ ] Typography uses fixed product sizes, tabular numerals for operational data, and a Devanagari-capable fallback without clipping.

### Accessibility and motion

- [ ] Body text meets WCAG 2.2 AA contrast; focus indicators and status labels remain legible on every surface.
- [ ] Every critical action and every Gate B golden-flow decision is possible by keyboard.
- [ ] Dynamic changes announce concise status through appropriate live regions without duplicating the entire timeline.
- [ ] Motion remains between 150–220ms, communicates state only, and has a complete reduced-motion alternative.

### Demo readiness

- [ ] A first-time viewer can identify the incoming reports, selected stadium zone, AI proposal, evidence, and next operator decision within five seconds.
- [ ] The protected two-minute demo can run without changing routes or opening unrelated configuration screens.
- [ ] Background incidents add realism without competing visually with the evolving Gate B incident.
- [ ] Build Trace remains discoverable but visually secondary to the operational workflow.
