import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  communicationDraftSchema,
  correlationProposalSchema,
  incidentSchema,
  normalizedIntakeSchema,
  reportSchema,
  timelineEventSchema,
  type ApproveActionInput,
  type CreateReportInput,
  type DecideCommunicationInput,
  type DecideCorrelationInput,
  type Incident,
  type ModeMetadata,
  type TimelineEvent,
} from "@/domain/contracts";
import { DomainError, conflict, invalidTransition, notFound, policyBlocked, safeModeFailed } from "@/domain/errors";
import { assertPlaybookAllowed, computeSafetyFloor, maxSeverity, requiresHumanConfirmation } from "@/domain/policies";
import type { AiOperationRecord, StadiumOpsRepository } from "@/domain/repository";
import type { StadiumIntelligence } from "@/ai/intelligence";

function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function aiRecord(operationType: AiOperationRecord["operationType"], mode: ModeMetadata): AiOperationRecord {
  return { id: mode.operationId, operationType, requestedMode: mode.requestedMode, executedMode: mode.executedMode, provider: mode.provider, model: mode.model, latencyMs: mode.latencyMs, schemaValid: true, fallbackReason: mode.fallbackReason, createdAt: new Date().toISOString() };
}

export class StadiumOpsService {
  constructor(private readonly repository: StadiumOpsRepository, private readonly intelligence: StadiumIntelligence) {}

  getBootstrap(matchdayId: string) {
    return this.repository.getBootstrap(matchdayId);
  }

  async createReport(input: CreateReportInput) {
    const result = await this.idempotent("create-report", input.idempotencyKey, input, async (tx) => {
      if (!(await tx.getMatchday(input.matchdayId))) throw notFound("Matchday not found.");
      if (input.reportedZoneId) {
        const reportedZone = (await tx.listZones(input.matchdayId)).find((zone) => zone.id === input.reportedZoneId);
        if (!reportedZone?.active) throw policyBlocked("Reported zone is not active for this matchday.");
      }
      const now = new Date().toISOString();
      const possibleDuplicates = await tx.findPossibleDuplicateReports({ matchdayId: input.matchdayId, sourceType: input.sourceType, contentFingerprint: fingerprint(input.message.trim().toLocaleLowerCase()), receivedAt: now, windowSeconds: 90 });
      const report = reportSchema.parse({
        id: randomUUID(), matchdayId: input.matchdayId, sourceType: input.sourceType,
        verificationState: input.verificationState, message: input.message,
        reportedZoneId: input.reportedZoneId, occurredAt: input.occurredAt ?? now, receivedAt: now,
        contentFingerprint: fingerprint(input.message.trim().toLocaleLowerCase()),
        duplicateOfReportId: possibleDuplicates[0]?.id,
      });
      await tx.insertReport(report, input.idempotencyKey);

      try {
        const normalizedResult = await this.intelligence.normalize(report, input.requestedMode);
        const normalizedIntake = normalizedIntakeSchema.parse({ id: randomUUID(), reportId: report.id, ...normalizedResult.value, mode: normalizedResult.mode, createdAt: now });
        await tx.insertAiOperation(aiRecord("normalize", normalizedResult.mode));
        await tx.insertNormalizedIntake(normalizedIntake);

        const candidates = await tx.findCorrelationCandidates({ report, intake: normalizedIntake });
        const correlationResult = await this.intelligence.correlate(report, normalizedResult.value, candidates, input.requestedMode);
        const policySeverityFloor = computeSafetyFloor([{ report, intake: normalizedIntake }]);
        const correlationProposal = correlationProposalSchema.parse({
          id: randomUUID(), reportId: report.id, normalizedIntakeId: normalizedIntake.id,
          ...correlationResult.value, candidateIncidentIdsConsidered: candidates.map((candidate) => candidate.id),
          policySeverityFloor, status: "pending", mode: correlationResult.mode, createdAt: now,
        });
        await tx.insertAiOperation(aiRecord("correlate", correlationResult.mode));
        await tx.insertCorrelationProposal(correlationProposal);
        return { report, normalizedIntake, correlationProposal };
      } catch (error) {
        if (error instanceof DomainError && error.code === "SAFE_MODE_FAILED") {
          return { failure: "SAFE_MODE_FAILED" as const, report };
        }
        throw error;
      }
    });
    if ("failure" in result) {
      throw safeModeFailed("The report was preserved, but Safe Mode could not complete bounded analysis.");
    }
    return result;
  }

  async decideCorrelation(proposalId: string, input: DecideCorrelationInput) {
    return this.idempotent("decide-correlation", input.idempotencyKey, { proposalId, input }, async (tx) => {
      const proposal = await tx.getCorrelationProposal(proposalId);
      if (!proposal) throw notFound("Correlation proposal not found.");
      if (proposal.status !== "pending") throw conflict("Correlation proposal has already been decided.");
      const report = await tx.getReport(proposal.reportId);
      const intake = await tx.getNormalizedIntakeByReport(proposal.reportId);
      if (!report || !intake) throw notFound("Proposal evidence is missing.");
      const now = new Date().toISOString();

      if (input.decision === "reject" || input.override?.action === "leave_untriaged") {
        await tx.setCorrelationProposalDecision(proposalId, { status: "rejected", decidedBy: input.operatorId, decidedAt: now, rationale: input.operatorRationale, override: input.override });
        return { proposal: { ...proposal, status: "rejected" as const }, affectedIncident: null, timelineEvents: [] };
      }

      const action = input.override?.action ?? proposal.decision;
      if (action === "needs_review") throw invalidTransition("A needs-review proposal requires an operator override.");
      let incident: Incident;
      const events: TimelineEvent[] = [];

      if (action === "create") {
        if (!intake.zoneId) throw policyBlocked("An incident cannot be created until its zone is confirmed.");
        const effectiveSeverity = maxSeverity(input.override?.severity ?? proposal.proposedSeverity, proposal.policySeverityFloor);
        incident = incidentSchema.parse({
          id: randomUUID(), matchdayId: report.matchdayId, title: `${intake.summary.slice(0, 72)} — incident`,
          category: intake.category, zoneId: intake.zoneId, severity: effectiveSeverity,
          policySeverityFloor: proposal.policySeverityFloor, status: "active", linkedReportIds: [report.id],
          activePlaybookId: null, assignedTeamIds: [], latestSummary: intake.summary,
          requiresHumanConfirmation: requiresHumanConfirmation(intake.category), version: 0,
          openedAt: now, updatedAt: now, resolvedAt: null,
        });
        await tx.insertIncident(incident);
        await tx.linkReport({ id: randomUUID(), incidentId: incident.id, reportId: report.id, proposalId, linkedBy: input.operatorId, linkedAt: now });
        events.push(timelineEventSchema.parse({ id: randomUUID(), incidentId: incident.id, sequence: 1, schemaVersion: 1, actorType: "operator", actorId: input.operatorId, occurredAt: now, idempotencyKey: randomUUID(), type: "incident_created", payload: { reportId: report.id, category: intake.category, zoneId: intake.zoneId, severity: effectiveSeverity } }));
        await tx.appendTimelineEvents(events, 0);
      } else {
        const incidentId = input.override?.incidentId ?? proposal.candidateIncidentId;
        if (!incidentId) throw invalidTransition("A link decision requires a target incident.");
        const current = await tx.getIncident(incidentId);
        if (!current) throw notFound("Target incident not found.");
        if (current.matchdayId !== report.matchdayId) throw policyBlocked("Evidence cannot be linked across matchdays.");
        if (current.status === "resolved") throw invalidTransition("Resolved incidents cannot accept new evidence; reopen or create a new incident.");
        const existingReports = await tx.listReportsForIncident(incidentId);
        const existingEvidence = (await Promise.all(existingReports.map(async (item) => ({ report: item, intake: await tx.getNormalizedIntakeByReport(item.id) })))).filter((item): item is { report: typeof report; intake: NonNullable<typeof intake> } => Boolean(item.intake));
        const policyFloor = computeSafetyFloor([...existingEvidence, { report, intake }]);
        const nextSeverity = maxSeverity(current.severity, proposal.proposedSeverity, policyFloor);
        const sequence = (await tx.listTimelineEvents(incidentId)).length + 1;
        events.push(timelineEventSchema.parse({ id: randomUUID(), incidentId, sequence, schemaVersion: 1, actorType: "operator", actorId: input.operatorId, occurredAt: now, idempotencyKey: randomUUID(), type: "correlation_approved", payload: { proposalId, reportId: report.id, confidence: proposal.confidence } }));
        if (nextSeverity !== current.severity) events.push(timelineEventSchema.parse({ id: randomUUID(), incidentId, sequence: sequence + 1, schemaVersion: 1, actorType: "system", actorId: "safety-policy", occurredAt: now, idempotencyKey: randomUUID(), type: "severity_changed", payload: { from: current.severity, to: nextSeverity, policyFloor, rationale: "Deterministic safety policy applied to approved evidence." } }));
        await tx.appendTimelineEvents(events, current.version);
        await tx.linkReport({ id: randomUUID(), incidentId, reportId: report.id, proposalId, linkedBy: input.operatorId, linkedAt: now });
        incident = incidentSchema.parse({ ...current, linkedReportIds: [...current.linkedReportIds, report.id], severity: nextSeverity, policySeverityFloor: maxSeverity(current.policySeverityFloor, policyFloor), latestSummary: intake.summary, version: current.version + 1, updatedAt: now });
        await tx.updateIncidentProjection(incident, current.version);
      }
      await tx.setCorrelationProposalDecision(proposalId, { status: "approved", decidedBy: input.operatorId, decidedAt: now, rationale: input.operatorRationale, override: input.override });
      return { proposal: { ...proposal, status: "approved" as const }, affectedIncident: incident, timelineEvents: events };
    });
  }

  async approveAction(incidentId: string, input: ApproveActionInput) {
    return this.idempotent("approve-action", input.idempotencyKey, { incidentId, input }, async (tx) => {
      const current = await tx.getIncident(incidentId);
      if (!current) throw notFound("Incident not found.");
      if (current.status === "resolved") throw invalidTransition("Actions cannot be approved for a resolved incident.");
      if (current.version !== input.expectedIncidentVersion) throw conflict("Incident changed; refresh before approval.");
      const playbook = (await tx.listActivePlaybooks(current.category, current.severity)).find((item) => item.id === input.playbookId);
      if (!playbook) throw policyBlocked("Playbook is not approved for this incident.");
      assertPlaybookAllowed(current, playbook);
      const selectedTeamIds = new Set(input.teamIds);
      const activeTeams = new Map((await tx.listTeams(current.matchdayId)).filter((team) => team.active).map((team) => [team.id, team]));
      if (selectedTeamIds.size !== input.teamIds.length || input.teamIds.some((teamId) => !activeTeams.has(teamId))) {
        throw policyBlocked("Assigned teams must be distinct, active, and belong to the incident matchday.");
      }
      const now = new Date().toISOString();
      const sequence = (await tx.listTimelineEvents(incidentId)).length + 1;
      const events = [
        timelineEventSchema.parse({ id: randomUUID(), incidentId, sequence, schemaVersion: 1, actorType: "operator", actorId: input.operatorId, occurredAt: now, idempotencyKey: randomUUID(), type: "playbook_approved", payload: { playbookId: playbook.id, version: playbook.version } }),
        timelineEventSchema.parse({ id: randomUUID(), incidentId, sequence: sequence + 1, schemaVersion: 1, actorType: "operator", actorId: input.operatorId, occurredAt: now, idempotencyKey: randomUUID(), type: "teams_assigned", payload: { teamIds: input.teamIds } }),
      ];
      await tx.appendTimelineEvents(events, current.version);
      await tx.assignTeams(incidentId, input.teamIds, input.operatorId, now);
      const incident = incidentSchema.parse({ ...current, activePlaybookId: playbook.id, assignedTeamIds: input.teamIds, version: current.version + 1, updatedAt: now });
      await tx.updateIncidentProjection(incident, current.version);
      return { incident, timelineEvents: events };
    });
  }

  async draftCommunication(incidentId: string, requestedMode: "live" | "safe", idempotencyKey: string) {
    return this.idempotent("draft-communication", idempotencyKey, { incidentId, requestedMode }, async (tx) => {
      const incident = await tx.getIncident(incidentId);
      if (!incident) throw notFound("Incident not found.");
      if (incident.status === "resolved") throw invalidTransition("Communication cannot be drafted for a resolved incident.");
      if (!incident.activePlaybookId) throw invalidTransition("Approve a playbook before drafting communication.");
      const playbook = (await tx.listActivePlaybooks(incident.category, incident.severity)).find((item) => item.id === incident.activePlaybookId);
      if (!playbook) throw policyBlocked("The approved playbook is no longer active.");
      const evidence = await tx.listReportsForIncident(incidentId);
      if (!evidence.length) throw invalidTransition("Communication requires linked evidence.");
      const result = await this.intelligence.draftCommunication(incident, evidence, playbook, requestedMode);
      const now = new Date().toISOString();
      const draft = communicationDraftSchema.parse({ id: randomUUID(), incidentId, playbookId: playbook.id, sourceReportIds: evidence.map((item) => item.id), ...result.value, mode: result.mode, status: "draft", createdAt: now });
      await tx.insertAiOperation(aiRecord("communication", result.mode));
      await tx.insertCommunicationDraft(draft);
      const event = timelineEventSchema.parse({ id: randomUUID(), incidentId, sequence: (await tx.listTimelineEvents(incidentId)).length + 1, schemaVersion: 1, actorType: "ai", actorId: result.mode.executedMode === "live" ? "openai" : "safe-mode", occurredAt: now, idempotencyKey: randomUUID(), type: "communication_drafted", payload: { communicationDraftId: draft.id, mode: result.mode } });
      await tx.appendTimelineEvents([event], incident.version);
      return { draft };
    });
  }

  async decideCommunication(draftId: string, input: DecideCommunicationInput) {
    return this.idempotent("decide-communication", input.idempotencyKey, { draftId, input }, async (tx) => {
      const draft = await tx.getCommunicationDraft(draftId);
      if (!draft) throw notFound("Communication draft not found.");
      if (draft.status !== "draft") throw conflict("Communication draft has already been decided.");
      const incident = await tx.getIncident(draft.incidentId);
      if (!incident) throw notFound("Incident not found.");
      const now = new Date().toISOString();
      const status = input.decision === "approve" ? "approved" : "rejected";
      await tx.setCommunicationDecision(draftId, { status, decidedBy: input.operatorId, decidedAt: now, rationale: input.operatorRationale, editedEnglish: input.editedEnglish, editedHindi: input.editedHindi });
      const event = timelineEventSchema.parse({ id: randomUUID(), incidentId: incident.id, sequence: (await tx.listTimelineEvents(incident.id)).length + 1, schemaVersion: 1, actorType: "operator", actorId: input.operatorId, occurredAt: now, idempotencyKey: randomUUID(), type: "communication_decided", payload: { communicationDraftId: draft.id, decision: status } });
      await tx.appendTimelineEvents([event], incident.version);
      return { draft: { ...draft, status }, timelineEvent: event };
    });
  }

  async resolveIncident(incidentId: string, input: { idempotencyKey: string; operatorId: "demo-operator"; expectedIncidentVersion: number; rationale: string; supportingReportIds: string[] }) {
    return this.idempotent("resolve-incident", input.idempotencyKey, { incidentId, input }, async (tx) => {
      const current = await tx.getIncident(incidentId);
      if (!current) throw notFound("Incident not found.");
      if (current.status === "resolved") throw conflict("Incident is already resolved.");
      if (current.version !== input.expectedIncidentVersion) throw conflict("Incident changed; refresh before resolution.");
      if (!input.supportingReportIds.length || input.supportingReportIds.some((id) => !current.linkedReportIds.includes(id))) throw policyBlocked("Resolution must cite linked supporting evidence.");
      const supportingIntakes = await Promise.all(input.supportingReportIds.map((id) => tx.getNormalizedIntakeByReport(id)));
      if (supportingIntakes.some((intake) => !intake) || !supportingIntakes.some((intake) => intake?.signals.includes("conditions_improving"))) {
        throw policyBlocked("Resolution requires linked, normalized evidence that conditions are improving.");
      }
      const now = new Date().toISOString();
      const event = timelineEventSchema.parse({ id: randomUUID(), incidentId, sequence: (await tx.listTimelineEvents(incidentId)).length + 1, schemaVersion: 1, actorType: "operator", actorId: input.operatorId, occurredAt: now, idempotencyKey: randomUUID(), type: "incident_resolved", payload: { rationale: input.rationale, supportingReportIds: input.supportingReportIds } });
      await tx.appendTimelineEvents([event], current.version);
      const incident = incidentSchema.parse({ ...current, status: "resolved", version: current.version + 1, updatedAt: now, resolvedAt: now });
      await tx.updateIncidentProjection(incident, current.version);
      return { incident, timelineEvent: event };
    });
  }

  reset(idempotencyKey: string) {
    return this.idempotent("demo-reset", idempotencyKey, { seed: "golden-gate-b-v1" }, (tx) => tx.resetDemo("golden-gate-b-v1"));
  }

  private async idempotent<T>(commandType: string, idempotencyKey: string, input: unknown, execute: (tx: StadiumOpsRepository) => Promise<T>): Promise<T> {
    return this.repository.transaction(async (tx) => {
      const requestFingerprint = fingerprint(input);
      const receipt = await tx.getCommandReceipt(idempotencyKey);
      if (receipt) {
        if (receipt.commandType !== commandType || receipt.requestFingerprint !== requestFingerprint) throw conflict("Idempotency key was reused with a different command.");
        return receipt.response as T;
      }
      const response = await execute(tx);
      await tx.saveCommandReceipt({ idempotencyKey, commandType, requestFingerprint, response, createdAt: new Date().toISOString() });
      return response;
    });
  }
}
