# Acceptance Criteria

## Protected golden flow

- [x] The seeded semifinal loads with a stadium schematic, background incidents, and no Gate B critical incident.
- [x] Three supplied Gate B reports can be submitted independently.
- [x] Each report is normalized and remains inspectable as immutable evidence.
- [x] The second and third reports receive a correlation proposal to the existing Gate B incident.
- [x] The proposal shows confidence, matched factors, contradictions, and source verification.
- [x] The operator can approve or reject each correlation.
- [x] Pushing plus a blocked accessibility lane activates a deterministic severity floor.
- [x] The operator selects and approves an existing playbook.
- [x] English and Hindi communication drafts are produced and require approval.
- [x] Resolution appends to the incident timeline without deleting evidence.

## Reliability

- [x] Invalid AI output cannot mutate application state.
- [x] API failure switches the affected operation to clearly labelled Safe Mode.
- [x] Reset restores the known seed state.
- [x] No client bundle or repository file contains the OpenAI API key; server logging was not instrumented to echo it.
- [x] One Playwright test covers the complete golden scenario.

## UX quality

- [x] The command center is usable at 1440x900 and compact/mobile widths; 1024px was source-reviewed but not separately screenshot-baselined in the final run.
- [x] Keyboard focus is visible and all critical actions are keyboard reachable.
- [x] Severity never relies on color alone.
- [ ] Reduced-motion behavior exists in CSS but was not manually verified in the final browser run.
- [x] The stadium schematic is labelled `operational stress`, not crowd density.
- [x] The interface contains no official FIFA branding or affiliation claims.

## Demo lock

Feature development stops when the golden flow, Safe Mode, reset, and Playwright test pass. Remaining work is limited to defects, visual polish, documentation, and presentation.
