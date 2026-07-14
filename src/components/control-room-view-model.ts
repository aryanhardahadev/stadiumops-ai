export type RuntimeMode = "live" | "safe";
export type SourceType = "fan" | "volunteer" | "security" | "venue_staff";
export type VerificationState = "verified" | "unverified";
export type ReportLanguage = "en" | "hi" | "hinglish" | "unknown";
export type ReportState =
  | "linked"
  | "proposal_ready"
  | "needs_review"
  | "processing"
  | "duplicate"
  | "stale";
export type Severity = "low" | "medium" | "high" | "critical";
export type OperationalStress = "normal" | "elevated" | "high" | "critical";
export type ActorType = "ai" | "policy" | "operator" | "system";

export interface ModeProvenance {
  requestedMode: RuntimeMode;
  executedMode: RuntimeMode;
  model?: string;
  latencyMs: number;
  schemaValid: true;
  fallbackReason?: string;
}

export interface ReportViewModel {
  id: string;
  shortId: string;
  sourceType: SourceType;
  verificationState: VerificationState;
  message: string;
  receivedAt: string;
  zoneLabel: string;
  language: ReportLanguage;
  state: ReportState;
  category: string;
  normalizedSummary: string;
  signals: string[];
  provenance?: ModeProvenance;
}

export interface ZoneViewModel {
  id: string;
  code: string;
  label: string;
  operationalStress: OperationalStress;
  unresolvedCount: number;
}

export interface TimelineEventViewModel {
  id: string;
  sourceEventIds?: string[];
  actorType: ActorType;
  actorLabel: string;
  title: string;
  detail: string;
  occurredAt: string;
  evidenceIds: string[];
  pending?: boolean;
}

export interface CorrelationProposalViewModel {
  id: string;
  incidentId: string;
  incidentShortId: string;
  incidentTitle: string;
  confidence: number;
  proposedSeverity: Severity;
  currentSeverity: Severity;
  policyFloor: Severity;
  matchedFactors: string[];
  contradictions: string[];
  sourceReportIds: string[];
  provenance: ModeProvenance;
}

export interface BuildTraceItem {
  id: string;
  time: string;
  title: string;
  outcome: string;
  status: "complete" | "active";
}

export interface ControlRoomViewModel {
  eventName: string;
  venueName: string;
  phaseLabel: string;
  eventClock: string;
  unresolvedCount: number;
  runtime: ModeProvenance;
  selectedIncident: {
    id: string;
    shortId: string;
    title: string;
    category: string;
    zoneLabel: string;
    severity: Severity;
    status: "awaiting_review" | "active" | "monitoring" | "resolved";
    latestSummary: string;
  };
  reports: ReportViewModel[];
  zones: ZoneViewModel[];
  timeline: TimelineEventViewModel[];
  proposal: CorrelationProposalViewModel;
  buildTrace: BuildTraceItem[];
}

export interface SubmitReportInput {
  sourceType: SourceType;
  verificationState: VerificationState;
  message: string;
  reportedZoneId?: string;
  requestedMode: RuntimeMode;
}

export interface SubmitReportResult {
  report: {
    id: string;
    receivedAt: string;
  };
  normalizedIntake: {
    id: string;
    reportId: string;
    category: string;
    language: ReportLanguage;
    summary: string;
    signals: string[];
    mode: ModeProvenance & { operationId?: string };
  };
  correlationProposal: {
    id: string;
    reportId: string;
    decision: "create" | "link" | "needs_review";
    candidateIncidentId: string | null;
    confidence: number;
    matchedFactors: Array<{ label: string; reportIds: string[] }>;
    contradictions: Array<{ label: string; reportIds: string[] }>;
    proposedSeverity: Severity;
    policySeverityFloor: Severity;
    status: "pending" | "approved" | "rejected" | "superseded";
    mode: ModeProvenance & { operationId?: string };
  };
}

export interface CommunicationDraftViewModel {
  id: string;
  english: string;
  hindi: string;
  sourceReportIds: string[];
  provenance: ModeProvenance & { operationId?: string };
}

export interface ControlRoomMutationResult {
  timelineEventIds: string[];
  evidenceIds: string[];
}

export interface ControlRoomActions {
  onSubmitReport?: (input: SubmitReportInput) => Promise<SubmitReportResult | void> | SubmitReportResult | void;
  onModeChange?: (mode: RuntimeMode) => Promise<void> | void;
  onDecideCorrelation?: (
    proposalId: string,
    decision: "approve" | "reject",
    rationale: string,
  ) => Promise<ControlRoomMutationResult | void> | ControlRoomMutationResult | void;
  onApproveResponse?: (incidentId: string) => Promise<ControlRoomMutationResult | void> | ControlRoomMutationResult | void;
  onDraftCommunication?: (incidentId: string) => Promise<CommunicationDraftViewModel>;
  onApproveCommunication?: (draftId: string, english: string, hindi: string) => Promise<ControlRoomMutationResult | void> | ControlRoomMutationResult | void;
  onResolveIncident?: (incidentId: string, rationale: string) => Promise<ControlRoomMutationResult> | ControlRoomMutationResult;
}

export const controlRoomFixture: ControlRoomViewModel = {
  eventName: "2026 International Cup · Semifinal",
  venueName: "Northbank Stadium",
  phaseLabel: "Doors open · T−01:18",
  eventClock: "18:42:16",
  unresolvedCount: 7,
  runtime: {
    requestedMode: "safe",
    executedMode: "safe",
    latencyMs: 28,
    schemaValid: true,
    fallbackReason: "safe_mode_selected",
  },
  selectedIncident: {
    id: "incident-gate-b",
    shortId: "INC-014",
    title: "Gate B approach congestion",
    category: "Crowd · Accessibility",
    zoneLabel: "Gate B approach",
    severity: "high",
    status: "awaiting_review",
    latestSummary: "Pushing reported beside an obstructed accessibility lane; security corroboration awaits operator review.",
  },
  reports: [
    {
      id: "report-security-03",
      shortId: "R-108",
      sourceType: "security",
      verificationState: "verified",
      message: "Approach B stress is rising. Movement has slowed from the outer checkpoint to the accessibility lane.",
      receivedAt: "18:41:52",
      zoneLabel: "Gate B approach",
      language: "en",
      state: "proposal_ready",
      category: "crowd",
      normalizedSummary: "Verified security report indicates rising operational stress and slow movement adjacent to Gate B.",
      signals: ["rising operational stress", "slow movement"],
      provenance: {
        requestedMode: "safe",
        executedMode: "safe",
        latencyMs: 25,
        schemaValid: true,
        fallbackReason: "safe_mode_selected",
      },
    },
    {
      id: "report-volunteer-02",
      shortId: "R-107",
      sourceType: "volunteer",
      verificationState: "verified",
      message: "People are pushing near Gate B and the wheelchair lane is blocked by the queue.",
      receivedAt: "18:40:31",
      zoneLabel: "Gate B",
      language: "en",
      state: "linked",
      category: "accessibility",
      normalizedSummary: "Verified volunteer observes pushing and an obstructed accessibility route at Gate B.",
      signals: ["pushing", "accessibility route blocked"],
      provenance: {
        requestedMode: "safe",
        executedMode: "safe",
        latencyMs: 24,
        schemaValid: true,
        fallbackReason: "safe_mode_selected",
      },
    },
    {
      id: "report-fan-01",
      shortId: "R-106",
      sourceType: "fan",
      verificationState: "unverified",
      message: "Gate B entry is barely moving and the crowd is getting tight near the turnstiles.",
      receivedAt: "18:38:04",
      zoneLabel: "Gate B",
      language: "en",
      state: "linked",
      category: "crowd",
      normalizedSummary: "Fan reports slow movement and increasing crowding at the Gate B entrance.",
      signals: ["crowding", "slow movement"],
      provenance: {
        requestedMode: "live",
        executedMode: "safe",
        latencyMs: 31,
        schemaValid: true,
        fallbackReason: "timeout",
      },
    },
    {
      id: "report-medical-04",
      shortId: "R-105",
      sourceType: "venue_staff",
      verificationState: "verified",
      message: "Medical desk requests a route check at North Stand concourse.",
      receivedAt: "18:35:18",
      zoneLabel: "North Stand",
      language: "en",
      state: "needs_review",
      category: "medical",
      normalizedSummary: "Venue staff requests route review for medical access at the North Stand.",
      signals: ["facility access"],
      provenance: {
        requestedMode: "safe",
        executedMode: "safe",
        latencyMs: 27,
        schemaValid: true,
        fallbackReason: "safe_mode_selected",
      },
    },
  ],
  zones: [
    { id: "zone-gate-a", code: "A", label: "Gate A", operationalStress: "normal", unresolvedCount: 0 },
    { id: "zone-gate-b", code: "B", label: "Gate B", operationalStress: "high", unresolvedCount: 1 },
    { id: "zone-gate-c", code: "C", label: "Gate C", operationalStress: "elevated", unresolvedCount: 1 },
    { id: "zone-gate-d", code: "D", label: "Gate D", operationalStress: "normal", unresolvedCount: 0 },
    { id: "zone-north", code: "N", label: "North Stand", operationalStress: "elevated", unresolvedCount: 1 },
    { id: "zone-fan-plaza", code: "FP", label: "Fan Zone Plaza", operationalStress: "normal", unresolvedCount: 0 },
  ],
  timeline: [
    {
      id: "event-04",
      actorType: "ai",
      actorLabel: "AI proposed",
      title: "Security report likely supports INC-014",
      detail: "Same approach, compatible category, 88% confidence. Awaiting operator decision.",
      occurredAt: "18:41:53",
      evidenceIds: ["R-108", "R-107", "R-106"],
      pending: true,
    },
    {
      id: "event-03",
      actorType: "policy",
      actorLabel: "Policy enforced",
      title: "Severity floor raised to high",
      detail: "Pushing and an obstructed accessibility route were observed by a verified volunteer.",
      occurredAt: "18:40:34",
      evidenceIds: ["R-107", "R-106"],
    },
    {
      id: "event-02",
      actorType: "operator",
      actorLabel: "Operator approved",
      title: "Volunteer report linked",
      detail: "Evidence retained as an immutable source report.",
      occurredAt: "18:40:33",
      evidenceIds: ["R-107"],
    },
    {
      id: "event-01",
      actorType: "system",
      actorLabel: "Incident opened",
      title: "Gate B approach congestion",
      detail: "Created from the initial fan report; severity medium.",
      occurredAt: "18:38:09",
      evidenceIds: ["R-106"],
    },
  ],
  proposal: {
    id: "proposal-security-03",
    incidentId: "incident-gate-b",
    incidentShortId: "INC-014",
    incidentTitle: "Gate B approach congestion",
    confidence: 0.88,
    proposedSeverity: "critical",
    currentSeverity: "high",
    policyFloor: "critical",
    matchedFactors: [
      "Exact zone and adjacent approach",
      "Compatible crowd and security categories",
      "Three-minute evidence window",
      "Verified operational source",
      "Shared slow-movement signal",
    ],
    contradictions: ["Security report names the outer approach, not the turnstile line"],
    sourceReportIds: ["R-108", "R-107", "R-106"],
    provenance: {
      requestedMode: "safe",
      executedMode: "safe",
      latencyMs: 25,
      schemaValid: true,
      fallbackReason: "safe_mode_selected",
    },
  },
  buildTrace: [
    { id: "trace-1", time: "09:58", title: "Product grilled", outcome: "Locked controller-first incident correlation scope.", status: "complete" },
    { id: "trace-2", time: "10:14", title: "Architecture split", outcome: "UI, domain/API, and fixtures tracks assigned in parallel.", status: "complete" },
    { id: "trace-3", time: "10:36", title: "Control room shaped", outcome: "Impeccable blueprint established layout, palette, and interaction rules.", status: "complete" },
    { id: "trace-4", time: "Now", title: "Golden flow audited", outcome: "Safe Mode, human approvals, responsive behavior, and persistence verified in a real browser.", status: "complete" },
  ],
};
