import { z } from "zod";

export const idSchema = z.string().uuid();
export const isoDateTimeSchema = z.string().datetime({ offset: true });
export const confidenceSchema = z.number().finite().min(0).max(1);

export const sourceTypeSchema = z.enum(["fan", "volunteer", "security", "venue_staff"]);
export const verificationStateSchema = z.enum(["unverified", "verified"]);
export const incidentCategorySchema = z.enum([
  "crowd",
  "security",
  "medical",
  "accessibility",
  "facilities",
  "lost_person",
]);
export const severitySchema = z.enum(["low", "medium", "high", "critical"]);
export const incidentStatusSchema = z.enum(["awaiting_review", "active", "monitoring", "resolved"]);
export const reportLanguageSchema = z.enum(["en", "hi", "hinglish", "unknown"]);
export const signalCodeSchema = z.enum([
  "crowding",
  "slow_movement",
  "pushing",
  "accessibility_route_blocked",
  "queue_spillback",
  "rising_operational_stress",
  "physical_conflict",
  "medical_distress_observed",
  "person_collapsed",
  "facility_hazard",
  "person_reported_missing",
  "conditions_improving",
]);

export const modeMetadataSchema = z
  .object({
    requestedMode: z.enum(["live", "safe"]),
    executedMode: z.enum(["live", "safe"]),
    provider: z.literal("openai").optional(),
    model: z.string().min(1).optional(),
    latencyMs: z.number().int().nonnegative(),
    schemaValid: z.literal(true),
    operationId: idSchema,
    fallbackReason: z
      .enum(["timeout", "provider_unavailable", "invalid_output", "rate_limited", "safe_mode_selected"])
      .optional(),
  })
  .superRefine((value, context) => {
    if (value.requestedMode === "live" && value.executedMode === "safe" && !value.fallbackReason) {
      context.addIssue({ code: "custom", message: "Fallback reason is required" });
    }
  });

export const createReportInputSchema = z.object({
  idempotencyKey: idSchema,
  matchdayId: idSchema,
  sourceType: sourceTypeSchema,
  verificationState: verificationStateSchema,
  message: z.string().trim().min(3).max(2_000),
  reportedZoneId: idSchema.optional(),
  occurredAt: isoDateTimeSchema.optional(),
  requestedMode: z.enum(["live", "safe"]),
});

export const reportSchema = z.object({
  id: idSchema,
  matchdayId: idSchema,
  sourceType: sourceTypeSchema,
  verificationState: verificationStateSchema,
  message: z.string().min(1),
  reportedZoneId: idSchema.optional(),
  occurredAt: isoDateTimeSchema,
  receivedAt: isoDateTimeSchema,
  contentFingerprint: z.string().min(1),
  duplicateOfReportId: idSchema.optional(),
});

export const evidenceFactorSchema = z.object({
  code: z.enum([
    "same_zone",
    "adjacent_zone",
    "same_category",
    "compatible_category",
    "time_proximity",
    "shared_signal",
    "verified_source",
    "conflicting_zone",
    "conflicting_observation",
    "stale_report",
    "possible_duplicate",
    "resolved_incident_recurrence",
  ]),
  label: z.string().min(1).max(160),
  reportIds: z.array(idSchema).min(1),
});

export const normalizedIntakeCoreSchema = z.object({
  category: incidentCategorySchema,
  zoneId: idSchema.nullable(),
  language: reportLanguageSchema,
  summary: z.string().min(1).max(280),
  signals: z.array(signalCodeSchema).max(12),
  statedUrgency: z.enum(["unspecified", "routine", "urgent", "immediate"]),
  normalizationConfidence: confidenceSchema,
  safetyFlags: z.array(z.enum(["high_risk_category", "requires_location_review", "possible_duplicate", "stale"])),
});

export const normalizedIntakeSchema = normalizedIntakeCoreSchema.extend({
  id: idSchema,
  reportId: idSchema,
  mode: modeMetadataSchema,
  createdAt: isoDateTimeSchema,
});

export const correlationDecisionSchema = z.enum(["create", "link", "needs_review"]);
export const proposalStatusSchema = z.enum(["pending", "approved", "rejected", "superseded"]);

const correlationOutputObjectSchema = z.object({
  decision: correlationDecisionSchema,
  candidateIncidentId: idSchema.nullable(),
  confidence: confidenceSchema,
  matchedFactors: z.array(evidenceFactorSchema),
  contradictions: z.array(evidenceFactorSchema),
  proposedSeverity: severitySchema,
});

function validateCorrelationTarget(
  value: { decision: z.infer<typeof correlationDecisionSchema>; candidateIncidentId: string | null },
  context: z.RefinementCtx,
) {
  if (value.decision === "link" && !value.candidateIncidentId) {
    context.addIssue({ code: "custom", path: ["candidateIncidentId"], message: "A link proposal requires an incident" });
  }
  if (value.decision !== "link" && value.candidateIncidentId) {
    context.addIssue({ code: "custom", path: ["candidateIncidentId"], message: "Only link proposals select an incident" });
  }
}

export const correlationOutputSchema = correlationOutputObjectSchema.superRefine(validateCorrelationTarget);

export const correlationProposalSchema = correlationOutputObjectSchema
  .extend({
    id: idSchema,
    reportId: idSchema,
    normalizedIntakeId: idSchema,
    candidateIncidentIdsConsidered: z.array(idSchema).max(3),
    policySeverityFloor: severitySchema,
    status: proposalStatusSchema,
    mode: modeMetadataSchema,
    createdAt: isoDateTimeSchema,
  })
  .superRefine(validateCorrelationTarget);

export const decideCorrelationInputSchema = z.object({
  idempotencyKey: idSchema,
  decision: z.enum(["approve", "reject"]),
  operatorId: z.literal("demo-operator"),
  operatorRationale: z.string().trim().min(3).max(500),
  override: z
    .object({
      action: z.enum(["create", "link", "leave_untriaged"]),
      incidentId: idSchema.optional(),
      severity: severitySchema.optional(),
    })
    .optional(),
});

export const incidentSchema = z.object({
  id: idSchema,
  matchdayId: idSchema,
  title: z.string().min(1).max(120),
  category: incidentCategorySchema,
  zoneId: idSchema,
  severity: severitySchema,
  policySeverityFloor: severitySchema,
  status: incidentStatusSchema,
  linkedReportIds: z.array(idSchema),
  activePlaybookId: idSchema.nullable(),
  assignedTeamIds: z.array(idSchema),
  latestSummary: z.string().min(1).max(500),
  requiresHumanConfirmation: z.boolean(),
  version: z.number().int().nonnegative(),
  openedAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  resolvedAt: isoDateTimeSchema.nullable(),
});

export const operationalStressSchema = z.enum(["normal", "elevated", "high", "critical"]);
export const zoneProjectionSchema = z.object({
  zoneId: idSchema,
  label: z.string().min(1),
  operationalStress: operationalStressSchema,
  activeIncidentIds: z.array(idSchema),
});

export const playbookStepSchema = z.object({
  id: idSchema,
  sequence: z.number().int().positive(),
  instruction: z.string().min(1).max(500),
  responsibleTeamType: z.string().min(1).max(80),
});

export const playbookSchema = z.object({
  id: idSchema,
  code: z.string().regex(/^[A-Z0-9_]+$/),
  title: z.string().min(1).max(120),
  allowedCategories: z.array(incidentCategorySchema).min(1),
  minimumSeverity: severitySchema,
  version: z.number().int().positive(),
  operationalSteps: z.array(playbookStepSchema).min(1),
  communicationGuidance: z.string().min(1).max(1_000),
  active: z.boolean(),
});

export const approveActionInputSchema = z.object({
  idempotencyKey: idSchema,
  operatorId: z.literal("demo-operator"),
  expectedIncidentVersion: z.number().int().nonnegative(),
  playbookId: idSchema,
  teamIds: z.array(idSchema).min(1),
  operatorRationale: z.string().trim().min(3).max(500),
});

export const communicationOutputSchema = z.object({
  english: z.string().min(1).max(700),
  hindi: z.string().min(1).max(700),
});

export const communicationDraftSchema = communicationOutputSchema.extend({
  id: idSchema,
  incidentId: idSchema,
  playbookId: idSchema,
  sourceReportIds: z.array(idSchema).min(1),
  mode: modeMetadataSchema,
  status: z.enum(["draft", "approved", "rejected", "superseded"]),
  createdAt: isoDateTimeSchema,
});

export const decideCommunicationInputSchema = z.object({
  idempotencyKey: idSchema,
  operatorId: z.literal("demo-operator"),
  decision: z.enum(["approve", "reject"]),
  operatorRationale: z.string().trim().min(3).max(500),
  editedEnglish: z.string().min(1).max(700).optional(),
  editedHindi: z.string().min(1).max(700).optional(),
});

const timelineBase = {
  id: idSchema,
  incidentId: idSchema,
  sequence: z.number().int().positive(),
  schemaVersion: z.literal(1),
  actorType: z.enum(["system", "ai", "operator"]),
  actorId: z.string().min(1),
  occurredAt: isoDateTimeSchema,
  idempotencyKey: idSchema,
};

export const timelineEventSchema = z.discriminatedUnion("type", [
  z.object({ ...timelineBase, type: z.literal("incident_created"), payload: z.object({ reportId: idSchema, category: incidentCategorySchema, zoneId: idSchema, severity: severitySchema }) }),
  z.object({ ...timelineBase, type: z.literal("correlation_approved"), payload: z.object({ proposalId: idSchema, reportId: idSchema, confidence: confidenceSchema }) }),
  z.object({ ...timelineBase, type: z.literal("correlation_rejected"), payload: z.object({ proposalId: idSchema, reportId: idSchema, rationale: z.string().min(1) }) }),
  z.object({ ...timelineBase, type: z.literal("report_unlinked"), payload: z.object({ reportId: idSchema, rationale: z.string().min(1) }) }),
  z.object({ ...timelineBase, type: z.literal("severity_changed"), payload: z.object({ from: severitySchema, to: severitySchema, policyFloor: severitySchema, rationale: z.string().min(1) }) }),
  z.object({ ...timelineBase, type: z.literal("playbook_approved"), payload: z.object({ playbookId: idSchema, version: z.number().int().positive() }) }),
  z.object({ ...timelineBase, type: z.literal("teams_assigned"), payload: z.object({ teamIds: z.array(idSchema).min(1) }) }),
  z.object({ ...timelineBase, type: z.literal("communication_drafted"), payload: z.object({ communicationDraftId: idSchema, mode: modeMetadataSchema }) }),
  z.object({ ...timelineBase, type: z.literal("communication_decided"), payload: z.object({ communicationDraftId: idSchema, decision: z.enum(["approved", "rejected"]) }) }),
  z.object({ ...timelineBase, type: z.literal("incident_resolved"), payload: z.object({ rationale: z.string().min(1), supportingReportIds: z.array(idSchema).min(1) }) }),
  z.object({ ...timelineBase, type: z.literal("incident_reopened"), payload: z.object({ rationale: z.string().min(1), triggeringReportId: idSchema }) }),
]);

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum([
      "VALIDATION_ERROR",
      "PAYLOAD_TOO_LARGE",
      "NOT_FOUND",
      "CONFLICT",
      "POLICY_BLOCKED",
      "INVALID_STATE_TRANSITION",
      "SAFE_MODE_FAILED",
      "PERSISTENCE_ERROR",
      "INTERNAL_ERROR",
    ]),
    message: z.string().min(1).max(300),
    requestId: idSchema,
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    retryable: z.boolean(),
  }),
});

export type SourceType = z.infer<typeof sourceTypeSchema>;
export type VerificationState = z.infer<typeof verificationStateSchema>;
export type IncidentCategory = z.infer<typeof incidentCategorySchema>;
export type Severity = z.infer<typeof severitySchema>;
export type IncidentStatus = z.infer<typeof incidentStatusSchema>;
export type SignalCode = z.infer<typeof signalCodeSchema>;
export type ModeMetadata = z.infer<typeof modeMetadataSchema>;
export type CreateReportInput = z.infer<typeof createReportInputSchema>;
export type Report = z.infer<typeof reportSchema>;
export type EvidenceFactor = z.infer<typeof evidenceFactorSchema>;
export type NormalizedIntakeCore = z.infer<typeof normalizedIntakeCoreSchema>;
export type NormalizedIntake = z.infer<typeof normalizedIntakeSchema>;
export type CorrelationOutput = z.infer<typeof correlationOutputSchema>;
export type CorrelationProposal = z.infer<typeof correlationProposalSchema>;
export type DecideCorrelationInput = z.infer<typeof decideCorrelationInputSchema>;
export type Incident = z.infer<typeof incidentSchema>;
export type ZoneProjection = z.infer<typeof zoneProjectionSchema>;
export type Playbook = z.infer<typeof playbookSchema>;
export type ApproveActionInput = z.infer<typeof approveActionInputSchema>;
export type CommunicationDraft = z.infer<typeof communicationDraftSchema>;
export type DecideCommunicationInput = z.infer<typeof decideCommunicationInputSchema>;
export type TimelineEvent = z.infer<typeof timelineEventSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

export interface Matchday {
  id: string;
  name: string;
  venueName: string;
  timezone: string;
  startsAt: string;
  seedVersion: string;
}

export interface Zone {
  id: string;
  matchdayId: string;
  code: string;
  label: string;
  kind: "gate" | "stand" | "concourse" | "facility" | "approach";
  schematicX: number;
  schematicY: number;
  adjacentZoneIds: string[];
  active: boolean;
}

export interface Team {
  id: string;
  matchdayId: string;
  code: string;
  label: string;
  teamType: string;
  active: boolean;
}

export interface IncidentDetail {
  incident: Incident;
  reports: Report[];
  normalizedIntakes: NormalizedIntake[];
  pendingProposals: CorrelationProposal[];
  timeline: TimelineEvent[];
  availablePlaybooks: Playbook[];
}

export interface RuntimeSummary {
  defaultMode: "live" | "safe";
  liveAvailable: boolean;
}

export interface BootstrapSnapshot {
  matchday: Matchday;
  zones: Zone[];
  teams: Team[];
  incidents: Incident[];
  untriagedReports: Array<{
    report: Report;
    normalizedIntake?: NormalizedIntake;
    proposal?: CorrelationProposal;
  }>;
  pendingProposals: CorrelationProposal[];
  runtime: RuntimeSummary;
}
