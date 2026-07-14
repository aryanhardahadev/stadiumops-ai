export type SourceType = "fan" | "volunteer" | "security" | "venue_staff";
export type VerificationState = "unverified" | "verified";
export type IncidentCategory =
  | "crowd"
  | "security"
  | "medical"
  | "accessibility"
  | "facilities"
  | "lost_person";
export type Severity = "low" | "medium" | "high" | "critical";
export type IncidentStatus =
  | "awaiting_review"
  | "active"
  | "monitoring"
  | "resolved";
export type ReportLanguage = "en" | "hi" | "hinglish" | "unknown";
export type SignalCode =
  | "crowding"
  | "slow_movement"
  | "pushing"
  | "accessibility_route_blocked"
  | "queue_spillback"
  | "rising_operational_stress"
  | "physical_conflict"
  | "medical_distress_observed"
  | "person_collapsed"
  | "facility_hazard"
  | "person_reported_missing"
  | "conditions_improving";

export interface ModeMetadataFixture {
  requestedMode: "live" | "safe";
  executedMode: "live" | "safe";
  provider?: "openai";
  model?: string;
  latencyMs: number;
  schemaValid: true;
  operationId: string;
  fallbackReason?:
    | "timeout"
    | "provider_unavailable"
    | "invalid_output"
    | "rate_limited"
    | "safe_mode_selected";
}

export interface CreateReportInputFixture {
  idempotencyKey: string;
  matchdayId: string;
  sourceType: SourceType;
  verificationState: VerificationState;
  message: string;
  reportedZoneId?: string;
  occurredAt?: string;
  requestedMode: "live" | "safe";
}

export interface ReportFixture {
  id: string;
  matchdayId: string;
  sourceType: SourceType;
  verificationState: VerificationState;
  message: string;
  reportedZoneId?: string;
  occurredAt: string;
  receivedAt: string;
  contentFingerprint: string;
  duplicateOfReportId?: string;
}

export interface GoldenReportFixture {
  code: string;
  report: ReportFixture;
  input: CreateReportInputFixture;
  language: ReportLanguage;
  sourceLabel: string;
  expectedCategory: IncidentCategory;
  expectedZoneId: string | null;
  expectedSignals: readonly SignalCode[];
}

export interface EvidenceFactorFixture {
  code:
    | "same_zone"
    | "adjacent_zone"
    | "same_category"
    | "compatible_category"
    | "time_proximity"
    | "shared_signal"
    | "verified_source"
    | "conflicting_zone"
    | "conflicting_observation"
    | "stale_report"
    | "possible_duplicate"
    | "resolved_incident_recurrence";
  label: string;
  reportIds: string[];
}

export interface NormalizedIntakeFixture {
  id: string;
  reportId: string;
  category: IncidentCategory;
  zoneId: string | null;
  language: ReportLanguage;
  summary: string;
  signals: SignalCode[];
  statedUrgency: "unspecified" | "routine" | "urgent" | "immediate";
  normalizationConfidence: number;
  safetyFlags: Array<
    | "high_risk_category"
    | "requires_location_review"
    | "possible_duplicate"
    | "stale"
  >;
  mode: ModeMetadataFixture;
  createdAt: string;
}

export interface CorrelationProposalFixture {
  id: string;
  reportId: string;
  normalizedIntakeId: string;
  decision: "create" | "link" | "needs_review";
  candidateIncidentId: string | null;
  candidateIncidentIdsConsidered: string[];
  confidence: number;
  matchedFactors: EvidenceFactorFixture[];
  contradictions: EvidenceFactorFixture[];
  proposedSeverity: Severity;
  policySeverityFloor: Severity;
  status: "pending" | "approved" | "rejected" | "superseded";
  mode: ModeMetadataFixture;
  createdAt: string;
}

export interface ZoneFixture {
  id: string;
  code: string;
  label: string;
  parentLabel: string;
  adjacentZoneIds: string[];
}

export interface TeamFixture {
  id: string;
  code: string;
  label: string;
  teamType: string;
}

export interface PlaybookFixture {
  id: string;
  code: string;
  title: string;
  allowedCategories: IncidentCategory[];
  minimumSeverity: Severity;
  version: number;
  operationalSteps: Array<{
    id: string;
    sequence: number;
    instruction: string;
    responsibleTeamType: string;
  }>;
  communicationGuidance: string;
  active: boolean;
}

export interface IncidentFixture {
  id: string;
  code: string;
  matchdayId: string;
  title: string;
  category: IncidentCategory;
  zoneId: string;
  severity: Severity;
  policySeverityFloor: Severity;
  status: IncidentStatus;
  linkedReportIds: string[];
  activePlaybookId: string | null;
  assignedTeamIds: string[];
  latestSummary: string;
  requiresHumanConfirmation: boolean;
  version: number;
  openedAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface CommunicationDraftFixture {
  id: string;
  incidentId: string;
  playbookId: string;
  english: string;
  hindi: string;
  sourceReportIds: string[];
  mode: ModeMetadataFixture;
  status: "draft" | "approved" | "rejected" | "superseded";
  createdAt: string;
}

export interface EvaluationScenarioFixture {
  id: `E${number}`;
  title: string;
  kind: "report" | "provider_fault" | "model_output" | "concurrency";
  input: CreateReportInputFixture;
  expected: readonly string[];
  fault?:
    | "timeout"
    | "malformed_json"
    | "unknown_enum"
    | "unknown_playbook"
    | "duplicate_idempotency";
}

