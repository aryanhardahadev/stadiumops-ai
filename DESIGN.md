---
name: StadiumOps AI
description: A disciplined matchday instrument for evidence-led human coordination.
colors:
  control-black: "#0C0E09"
  booth-surface: "#10130D"
  raised-surface: "#171A12"
  structural-divider: "#35382D"
  primary-ink: "#EFF1E8"
  secondary-ink: "#AAAD9F"
  muted-ink: "#818474"
  operator-signal: "#899B36"
  operator-action: "#5B7125"
  operational-high: "#D59F2A"
  operational-critical: "#D85035"
  provenance-info: "#57A4D4"
  resolved-state: "#66A77B"
typography:
  headline:
    fontFamily: "IBM Plex Sans Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "IBM Plex Sans Variable, Noto Sans Devanagari, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  label:
    fontFamily: "IBM Plex Sans Variable, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 550
    lineHeight: 1.35
    letterSpacing: "normal"
  code:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "normal"
rounded:
  control: "6px"
  panel: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  button-primary:
    backgroundColor: "{colors.operator-action}"
    textColor: "{colors.primary-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 11px"
    height: "34px"
  button-secondary:
    backgroundColor: "{colors.booth-surface}"
    textColor: "{colors.secondary-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 11px"
    height: "34px"
---

# Design System: StadiumOps AI

## Overview

**Creative North Star: "The Matchday Instrument"**

The interface is a trusted operational instrument, not a themed dashboard. It stays alert, disciplined, and assured under pressure. Flat structural partitions, a venue schematic, evidence-led chronology, and one high-consequence review surface make the work legible without pretending certainty.

The system rejects decorative control-room theatre. It is not a chatbot with football colors, an identical-card SaaS grid, a neon cyberpunk cockpit, or an autonomous emergency authority. Responsive layouts protect the decision loop first; on small screens the report queue remains primary and the review inspector becomes a full-width surface.

**Key Characteristics:**

- Flat, dense, traceable, and operationally calm.
- One restrained olive signal; amber and red exist only for real state.
- Every consequential action co-locates its immutable source evidence.
- English and Hindi remain equally readable and authoritative.

## Colors

The palette behaves like booth equipment: near-black tonal layers, warm off-white text, one olive operator signal, and severity colors with strict semantic ownership.

### Primary

- **Operator Signal:** selection, current workflow, and human-approved progression. Its rarity makes it authoritative.
- **Operator Action:** primary confirmation controls only; never a decorative fill.

### Secondary

- **Operational High:** verified elevated conditions, policy warnings, and pending consequential review.
- **Operational Critical:** critical state only; it never decorates neutral information.
- **Provenance Info:** model/runtime provenance and informational AI state.
- **Resolved State:** linked, available, approved, or resolved operational state.

### Neutral

- **Control Black:** page and venue-canvas ground.
- **Booth Surface / Raised Surface:** structural layers separated by tone and one-pixel dividers.
- **Primary / Secondary / Muted Ink:** a three-level reading hierarchy.

**The Semantic Color Rule.** A state color may describe only one operational meaning. Never use amber or red merely to make the screen feel urgent.

**The Ten-Percent Signal Rule.** Olive signal color occupies less than ten percent of the screen. It marks current attention and operator agency.

## Typography

**Display Font:** IBM Plex Sans Variable (system sans fallback)  
**Body Font:** IBM Plex Sans Variable with Noto Sans Devanagari  
**Label/Mono Font:** IBM Plex Mono

**Character:** Technical without becoming sterile. Plex supports dense Latin operational copy; Noto Sans Devanagari gives Hindi communication the same professional weight.

### Hierarchy

- **Headline:** semibold, compact panel and incident titles.
- **Title:** medium-to-semibold action and evidence headings.
- **Body:** regular operational text; decision-supporting text never drops below 12px.
- **Label:** short system status and control labels; decorative microtype is prohibited.
- **Code:** report IDs, incident IDs, and immutable evidence references only.

**The Booth-Distance Rule.** Essential evidence, safety policy, and actions remain readable at arm's length and at 200% zoom. Nine-pixel type is reserved for no consequential content.

## Elevation

The product is flat by default. Depth comes from tonal layering, one-pixel dividers, and state contrast. Shadows appear only when an inspector or Build Trace drawer physically overlays the workspace; cards at rest never float.

**The Structural Depth Rule.** If a surface is not moving above another surface, separate it with tone and a divider—not a shadow.

## Components

### Buttons

- **Shape:** gently squared controls (6px radius) that read as instruments rather than pills.
- **Primary:** olive action fill with warm off-white text; one primary action per decision point.
- **Hover / Focus:** modest tonal lift plus a high-contrast two-pixel focus ring.
- **Secondary:** transparent surface with structural border; destructive or rejecting actions remain visually subordinate.

### Chips

- **Style:** compact severity/provenance labels with semantic text and background; never color alone.
- **State:** selection, severity, and runtime provenance use distinct labels and icons.

### Cards / Containers

- **Corner Style:** 5–8px; large generic rounded cards are forbidden.
- **Background:** booth or raised surface with structural divider.
- **Shadow Strategy:** none at rest.
- **Internal Padding:** 10–16px according to decision importance.

### Inputs / Fields

- **Style:** dark ground, one-pixel divider, 6px radius, 12px or larger text.
- **Focus:** visible olive focus ring; placeholder text never carries required meaning.
- **Error / Disabled:** plain-language inline explanation; disabled state alone is insufficient for recovery.

### Navigation

Queue tabs are flat, text-labeled, keyboard-arrow navigable, and use a two-pixel signal underline. Presenter-only Build Trace stays visually separated from live operator actions.

### Evidence Review

The active immutable source excerpt sits directly beside confidence, matched factors, contradictions, deterministic policy floor, and operator approval. A mismatched report disables the proposal instead of silently reusing another report's evidence.

## Do's and Don'ts

### Do:

- **Do** preserve the loop Report → Correlate → Human approve → Playbook → Communicate → Resolve.
- **Do** encode critical state with text, icon, shape, and color.
- **Do** retain contradictions and provenance beside the operator's decision.
- **Do** keep Safe Mode visually honest and schema-compatible with Live AI.
- **Do** use compact flat partitions and real venue geometry.

### Don't:

- **Don't** build a generic chatbot with a football skin.
- **Don't** turn the interface into a template SaaS dashboard made from identical cards.
- **Don't** present AI suggestions as authoritative emergency commands.
- **Don't** use cyberpunk neon, decorative grids, glass panels, or meaningless telemetry.
- **Don't** use official FIFA branding, logos, or claims of affiliation.
- **Don't** expose presenter evidence, model trivia, or build metadata as if it were an operator task.

