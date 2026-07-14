import { sql } from "drizzle-orm";
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const matchdays = sqliteTable("matchdays", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  venueName: text("venue_name").notNull(),
  timezone: text("timezone").notNull(),
  startsAt: text("starts_at").notNull(),
  seedVersion: text("seed_version").notNull(),
  createdAt: text("created_at").notNull(),
});

export const zones = sqliteTable("zones", {
  id: text("id").primaryKey(),
  matchdayId: text("matchday_id").notNull().references(() => matchdays.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  label: text("label").notNull(),
  kind: text("kind").notNull(),
  schematicX: integer("schematic_x").notNull(),
  schematicY: integer("schematic_y").notNull(),
  adjacentZoneIdsJson: text("adjacent_zone_ids_json", { mode: "json" }).$type<string[]>().notNull(),
  active: integer("active", { mode: "boolean" }).notNull(),
}, (table) => [uniqueIndex("zones_matchday_code_uq").on(table.matchdayId, table.code)]);

export const teams = sqliteTable("teams", {
  id: text("id").primaryKey(),
  matchdayId: text("matchday_id").notNull().references(() => matchdays.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  label: text("label").notNull(),
  teamType: text("team_type").notNull(),
  active: integer("active", { mode: "boolean" }).notNull(),
}, (table) => [uniqueIndex("teams_matchday_code_uq").on(table.matchdayId, table.code)]);

export const reports = sqliteTable("reports", {
  id: text("id").primaryKey(),
  matchdayId: text("matchday_id").notNull().references(() => matchdays.id, { onDelete: "cascade" }),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  sourceType: text("source_type").notNull(),
  verificationState: text("verification_state").notNull(),
  message: text("message").notNull(),
  reportedZoneId: text("reported_zone_id").references(() => zones.id),
  occurredAt: text("occurred_at").notNull(),
  receivedAt: text("received_at").notNull(),
  contentFingerprint: text("content_fingerprint").notNull(),
  duplicateOfReportId: text("duplicate_of_report_id"),
}, (table) => [
  index("reports_matchday_received_idx").on(table.matchdayId, table.receivedAt),
  index("reports_duplicate_idx").on(table.matchdayId, table.sourceType, table.contentFingerprint, table.receivedAt),
]);

export const aiOperations = sqliteTable("ai_operations", {
  id: text("id").primaryKey(),
  operationType: text("operation_type").notNull(),
  requestedMode: text("requested_mode").notNull(),
  executedMode: text("executed_mode").notNull(),
  provider: text("provider"),
  model: text("model"),
  latencyMs: integer("latency_ms").notNull(),
  schemaValid: integer("schema_valid", { mode: "boolean" }).notNull(),
  fallbackReason: text("fallback_reason"),
  createdAt: text("created_at").notNull(),
});

export const normalizedIntakes = sqliteTable("normalized_intakes", {
  id: text("id").primaryKey(),
  reportId: text("report_id").notNull().unique().references(() => reports.id, { onDelete: "cascade" }),
  aiOperationId: text("ai_operation_id").notNull().unique().references(() => aiOperations.id),
  category: text("category").notNull(),
  zoneId: text("zone_id").references(() => zones.id),
  language: text("language").notNull(),
  summary: text("summary").notNull(),
  signalsJson: text("signals_json", { mode: "json" }).$type<string[]>().notNull(),
  statedUrgency: text("stated_urgency").notNull(),
  normalizationConfidence: real("normalization_confidence").notNull(),
  safetyFlagsJson: text("safety_flags_json", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [check("normalized_confidence_ck", sql`${table.normalizationConfidence} between 0 and 1`)]);

export const playbooks = sqliteTable("playbooks", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  title: text("title").notNull(),
  allowedCategoriesJson: text("allowed_categories_json", { mode: "json" }).$type<string[]>().notNull(),
  minimumSeverity: text("minimum_severity").notNull(),
  version: integer("version").notNull(),
  communicationGuidance: text("communication_guidance").notNull(),
  active: integer("active", { mode: "boolean" }).notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [uniqueIndex("playbooks_code_version_uq").on(table.code, table.version)]);

export const playbookSteps = sqliteTable("playbook_steps", {
  id: text("id").primaryKey(),
  playbookId: text("playbook_id").notNull().references(() => playbooks.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(),
  instruction: text("instruction").notNull(),
  responsibleTeamType: text("responsible_team_type").notNull(),
}, (table) => [uniqueIndex("playbook_steps_sequence_uq").on(table.playbookId, table.sequence)]);

export const incidents = sqliteTable("incidents", {
  id: text("id").primaryKey(),
  matchdayId: text("matchday_id").notNull().references(() => matchdays.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  category: text("category").notNull(),
  zoneId: text("zone_id").notNull().references(() => zones.id),
  severity: text("severity").notNull(),
  policySeverityFloor: text("policy_severity_floor").notNull(),
  status: text("status").notNull(),
  latestSummary: text("latest_summary").notNull(),
  requiresHumanConfirmation: integer("requires_human_confirmation", { mode: "boolean" }).notNull(),
  activePlaybookId: text("active_playbook_id").references(() => playbooks.id),
  version: integer("version").notNull(),
  openedAt: text("opened_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  resolvedAt: text("resolved_at"),
}, (table) => [
  index("incidents_status_idx").on(table.matchdayId, table.status, table.updatedAt),
  index("incidents_candidate_idx").on(table.matchdayId, table.zoneId, table.category, table.updatedAt),
]);

export const correlationProposals = sqliteTable("correlation_proposals", {
  id: text("id").primaryKey(),
  reportId: text("report_id").notNull().references(() => reports.id),
  normalizedIntakeId: text("normalized_intake_id").notNull().references(() => normalizedIntakes.id),
  aiOperationId: text("ai_operation_id").notNull().references(() => aiOperations.id),
  decision: text("decision").notNull(),
  candidateIncidentId: text("candidate_incident_id").references(() => incidents.id),
  candidateIdsJson: text("candidate_ids_json", { mode: "json" }).$type<string[]>().notNull(),
  confidence: real("confidence").notNull(),
  matchedFactorsJson: text("matched_factors_json", { mode: "json" }).$type<unknown[]>().notNull(),
  contradictionsJson: text("contradictions_json", { mode: "json" }).$type<unknown[]>().notNull(),
  proposedSeverity: text("proposed_severity").notNull(),
  policySeverityFloor: text("policy_severity_floor").notNull(),
  status: text("status").notNull(),
  decidedBy: text("decided_by"),
  decidedAt: text("decided_at"),
  operatorRationale: text("operator_rationale"),
  overrideJson: text("override_json", { mode: "json" }).$type<unknown>(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("proposals_status_idx").on(table.status, table.createdAt)]);

export const incidentReportLinks = sqliteTable("incident_report_links", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  reportId: text("report_id").notNull().references(() => reports.id),
  proposalId: text("proposal_id").references(() => correlationProposals.id),
  linkedBy: text("linked_by").notNull(),
  linkedAt: text("linked_at").notNull(),
  unlinkedBy: text("unlinked_by"),
  unlinkedAt: text("unlinked_at"),
  unlinkRationale: text("unlink_rationale"),
}, (table) => [index("links_incident_idx").on(table.incidentId), index("links_report_idx").on(table.reportId)]);

export const incidentTeamAssignments = sqliteTable("incident_team_assignments", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull().references(() => teams.id),
  assignedBy: text("assigned_by").notNull(),
  assignedAt: text("assigned_at").notNull(),
  releasedAt: text("released_at"),
});

export const communicationDrafts = sqliteTable("communication_drafts", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  playbookId: text("playbook_id").notNull().references(() => playbooks.id),
  aiOperationId: text("ai_operation_id").notNull().references(() => aiOperations.id),
  english: text("english").notNull(),
  hindi: text("hindi").notNull(),
  sourceReportIdsJson: text("source_report_ids_json", { mode: "json" }).$type<string[]>().notNull(),
  status: text("status").notNull(),
  editedEnglish: text("edited_english"),
  editedHindi: text("edited_hindi"),
  decidedBy: text("decided_by"),
  decidedAt: text("decided_at"),
  operatorRationale: text("operator_rationale"),
  createdAt: text("created_at").notNull(),
});

export const timelineEvents = sqliteTable("timeline_events", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  sequence: integer("sequence").notNull(),
  schemaVersion: integer("schema_version").notNull(),
  type: text("type").notNull(),
  actorType: text("actor_type").notNull(),
  actorId: text("actor_id").notNull(),
  payloadJson: text("payload_json", { mode: "json" }).$type<unknown>().notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  occurredAt: text("occurred_at").notNull(),
}, (table) => [
  uniqueIndex("timeline_sequence_uq").on(table.incidentId, table.sequence),
  uniqueIndex("timeline_idempotency_uq").on(table.incidentId, table.idempotencyKey),
]);

export const commandReceipts = sqliteTable("command_receipts", {
  idempotencyKey: text("idempotency_key").primaryKey(),
  commandType: text("command_type").notNull(),
  requestFingerprint: text("request_fingerprint").notNull(),
  responseJson: text("response_json", { mode: "json" }).$type<unknown>().notNull(),
  createdAt: text("created_at").notNull(),
});

