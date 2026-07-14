import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import {
  communicationDraftSchema,
  correlationProposalSchema,
  incidentSchema,
  normalizedIntakeSchema,
  playbookSchema,
  reportSchema,
  timelineEventSchema,
  type BootstrapSnapshot,
  type CommunicationDraft,
  type CorrelationProposal,
  type Incident,
  type IncidentDetail,
  type Matchday,
  type NormalizedIntake,
  type Playbook,
  type Report,
  type Team,
  type TimelineEvent,
  type Zone,
} from "@/domain/contracts";
import { prefilterCorrelationCandidates, type CandidateIncident } from "@/domain/candidate-prefilter";
import { conflict, notFound } from "@/domain/errors";
import type {
  AiOperationRecord,
  CandidatePrefilterInput,
  CommandReceipt,
  DuplicateLookup,
  IncidentQuery,
  IncidentReportLink,
  StadiumOpsRepository,
} from "@/domain/repository";
import { getDatabase } from "./db/client";
import {
  aiOperations,
  commandReceipts,
  communicationDrafts,
  correlationProposals,
  incidentReportLinks,
  incidents,
  incidentTeamAssignments,
  matchdays,
  normalizedIntakes,
  playbooks,
  playbookSteps,
  reports,
  teams,
  timelineEvents,
  zones,
} from "./db/schema";
import { demoMatchday, demoPlaybooks, demoTeams, demoZones, DEMO_IDS } from "./seed";

type Database = ReturnType<typeof getDatabase>["db"];

function asMatchday(row: typeof matchdays.$inferSelect): Matchday {
  return { id: row.id, name: row.name, venueName: row.venueName, timezone: row.timezone, startsAt: row.startsAt, seedVersion: row.seedVersion };
}

function asZone(row: typeof zones.$inferSelect): Zone {
  return { ...row, kind: row.kind as Zone["kind"], adjacentZoneIds: row.adjacentZoneIdsJson };
}

function asTeam(row: typeof teams.$inferSelect): Team {
  return row;
}

function asReport(row: typeof reports.$inferSelect): Report {
  return reportSchema.parse({ ...row, reportedZoneId: row.reportedZoneId ?? undefined, duplicateOfReportId: row.duplicateOfReportId ?? undefined });
}

function modeFromOperation(row: typeof aiOperations.$inferSelect) {
  return {
    requestedMode: row.requestedMode,
    executedMode: row.executedMode,
    provider: row.provider ?? undefined,
    model: row.model ?? undefined,
    latencyMs: row.latencyMs,
    schemaValid: true as const,
    operationId: row.id,
    fallbackReason: row.fallbackReason ?? undefined,
  };
}

export class SQLiteStadiumOpsRepository implements StadiumOpsRepository {
  private static writeQueue: Promise<void> = Promise.resolve();
  private readonly db: Database;
  private readonly sqlite: ReturnType<typeof getDatabase>["sqlite"];

  constructor(private readonly insideTransaction = false) {
    const connection = getDatabase();
    this.db = connection.db;
    this.sqlite = connection.sqlite;
  }

  async transaction<T>(work: (repository: StadiumOpsRepository) => Promise<T>): Promise<T> {
    if (this.insideTransaction) return work(this);
    let release: () => void = () => undefined;
    const previous = SQLiteStadiumOpsRepository.writeQueue;
    SQLiteStadiumOpsRepository.writeQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    let began = false;
    try {
      this.sqlite.exec("BEGIN IMMEDIATE");
      began = true;
      const result = await work(new SQLiteStadiumOpsRepository(true));
      this.sqlite.exec("COMMIT");
      return result;
    } catch (error) {
      if (began) this.sqlite.exec("ROLLBACK");
      throw error;
    } finally {
      release();
    }
  }

  async getBootstrap(matchdayId: string): Promise<BootstrapSnapshot> {
    const matchday = await this.getMatchday(matchdayId);
    if (!matchday) throw notFound("Matchday not found.");
    const matchdayReportIds = (await this.db.select({ id: reports.id }).from(reports).where(eq(reports.matchdayId, matchdayId))).map((row) => row.id);
    const [zoneItems, teamItems, incidentItems, pendingRows] = await Promise.all([
      this.listZones(matchdayId), this.listTeams(matchdayId), this.listIncidents({ matchdayId }),
      matchdayReportIds.length
        ? this.db.select().from(correlationProposals).where(and(eq(correlationProposals.status, "pending"), inArray(correlationProposals.reportId, matchdayReportIds)))
        : Promise.resolve([]),
    ]);
    const pendingProposals = await Promise.all(pendingRows.map((row) => this.hydrateProposal(row)));
    const untriagedReports = await Promise.all((await this.listUntriagedReports(matchdayId)).map(async (report) => {
      const normalizedIntake = await this.getNormalizedIntakeByReport(report.id);
      return {
        report,
        ...(normalizedIntake ? { normalizedIntake } : {}),
        proposal: pendingProposals.find((proposal) => proposal.reportId === report.id),
      };
    }));
    return {
      matchday, zones: zoneItems, teams: teamItems, incidents: incidentItems, untriagedReports, pendingProposals,
      runtime: {
        defaultMode: process.env.STADIUMOPS_AI_MODE === "live" ? "live" : "safe",
        liveAvailable: Boolean(process.env.OPENAI_API_KEY?.trim()),
      },
    };
  }

  async getMatchday(id: string) {
    const row = await this.db.query.matchdays.findFirst({ where: eq(matchdays.id, id) });
    return row ? asMatchday(row) : null;
  }

  async listZones(matchdayId: string) {
    return (await this.db.select().from(zones).where(eq(zones.matchdayId, matchdayId))).map(asZone);
  }

  async listTeams(matchdayId: string) {
    return (await this.db.select().from(teams).where(eq(teams.matchdayId, matchdayId))).map(asTeam);
  }

  async listActivePlaybooks(category: Incident["category"], severity: Incident["severity"]) {
    const rows = await this.db.select().from(playbooks).where(eq(playbooks.active, true));
    const hydrated = await Promise.all(rows.map((row) => this.hydratePlaybook(row)));
    const rank = { low: 0, medium: 1, high: 2, critical: 3 } as const;
    return hydrated.filter((item) => item.allowedCategories.includes(category) && rank[severity] >= rank[item.minimumSeverity]);
  }

  async insertReport(report: Report, idempotencyKey: string) {
    await this.db.insert(reports).values({ ...report, idempotencyKey, reportedZoneId: report.reportedZoneId ?? null, duplicateOfReportId: report.duplicateOfReportId ?? null });
  }

  async getReport(id: string) {
    const row = await this.db.query.reports.findFirst({ where: eq(reports.id, id) });
    return row ? asReport(row) : null;
  }

  async getReportByIdempotencyKey(key: string) {
    const row = await this.db.query.reports.findFirst({ where: eq(reports.idempotencyKey, key) });
    return row ? asReport(row) : null;
  }

  async listReportsForIncident(incidentId: string) {
    const links = await this.db.select().from(incidentReportLinks).where(and(eq(incidentReportLinks.incidentId, incidentId), isNull(incidentReportLinks.unlinkedAt)));
    if (!links.length) return [];
    return (await this.db.select().from(reports).where(inArray(reports.id, links.map((link) => link.reportId)))).map(asReport);
  }

  async listUntriagedReports(matchdayId: string) {
    const rows = await this.db.select().from(reports).where(eq(reports.matchdayId, matchdayId));
    const activeLinks = await this.db.select().from(incidentReportLinks).where(isNull(incidentReportLinks.unlinkedAt));
    const linked = new Set(activeLinks.map((item) => item.reportId));
    return rows.filter((row) => !linked.has(row.id)).map(asReport);
  }

  async findPossibleDuplicateReports(input: DuplicateLookup) {
    const cutoff = new Date(new Date(input.receivedAt).getTime() - input.windowSeconds * 1_000).toISOString();
    return (await this.db.select().from(reports).where(and(
      eq(reports.matchdayId, input.matchdayId), eq(reports.sourceType, input.sourceType),
      eq(reports.contentFingerprint, input.contentFingerprint), gte(reports.receivedAt, cutoff),
    ))).map(asReport);
  }

  async insertAiOperation(operation: AiOperationRecord) {
    await this.db.insert(aiOperations).values({ ...operation, provider: operation.provider ?? null, model: operation.model ?? null, fallbackReason: operation.fallbackReason ?? null });
  }

  async insertNormalizedIntake(intake: NormalizedIntake) {
    await this.db.insert(normalizedIntakes).values({
      id: intake.id, reportId: intake.reportId, aiOperationId: intake.mode.operationId, category: intake.category,
      zoneId: intake.zoneId, language: intake.language, summary: intake.summary, signalsJson: intake.signals,
      statedUrgency: intake.statedUrgency, normalizationConfidence: intake.normalizationConfidence,
      safetyFlagsJson: intake.safetyFlags, createdAt: intake.createdAt,
    });
  }

  async getNormalizedIntakeByReport(reportId: string) {
    const row = await this.db.query.normalizedIntakes.findFirst({ where: eq(normalizedIntakes.reportId, reportId) });
    if (!row) return null;
    const operation = await this.db.query.aiOperations.findFirst({ where: eq(aiOperations.id, row.aiOperationId) });
    if (!operation) throw notFound("Intelligence operation metadata is missing.");
    return normalizedIntakeSchema.parse({
      id: row.id, reportId: row.reportId, category: row.category, zoneId: row.zoneId, language: row.language,
      summary: row.summary, signals: row.signalsJson, statedUrgency: row.statedUrgency,
      normalizationConfidence: row.normalizationConfidence, safetyFlags: row.safetyFlagsJson,
      mode: modeFromOperation(operation), createdAt: row.createdAt,
    });
  }

  async findCorrelationCandidates(input: CandidatePrefilterInput): Promise<CandidateIncident[]> {
    const incidentItems = await this.listIncidents({ matchdayId: input.report.matchdayId });
    const zonesItems = await this.listZones(input.report.matchdayId);
    const signalEntries = await Promise.all(incidentItems.map(async (incident) => {
      const incidentReports = await this.listReportsForIncident(incident.id);
      const intakes = await Promise.all(incidentReports.map((report) => this.getNormalizedIntakeByReport(report.id)));
      return [incident.id, new Set(intakes.flatMap((intake) => intake?.signals ?? []))] as const;
    }));
    return prefilterCorrelationCandidates({ ...input, incidents: incidentItems, zones: zonesItems, incidentSignals: new Map(signalEntries) });
  }

  async insertCorrelationProposal(proposal: CorrelationProposal) {
    await this.db.insert(correlationProposals).values({
      id: proposal.id, reportId: proposal.reportId, normalizedIntakeId: proposal.normalizedIntakeId,
      aiOperationId: proposal.mode.operationId, decision: proposal.decision, candidateIncidentId: proposal.candidateIncidentId,
      candidateIdsJson: proposal.candidateIncidentIdsConsidered, confidence: proposal.confidence,
      matchedFactorsJson: proposal.matchedFactors, contradictionsJson: proposal.contradictions,
      proposedSeverity: proposal.proposedSeverity, policySeverityFloor: proposal.policySeverityFloor,
      status: proposal.status, createdAt: proposal.createdAt,
    });
  }

  async getCorrelationProposal(id: string) {
    const row = await this.db.query.correlationProposals.findFirst({ where: eq(correlationProposals.id, id) });
    return row ? this.hydrateProposal(row) : null;
  }

  async getCorrelationProposalByReport(reportId: string) {
    const row = await this.db.query.correlationProposals.findFirst({ where: eq(correlationProposals.reportId, reportId), orderBy: [desc(correlationProposals.createdAt)] });
    return row ? this.hydrateProposal(row) : null;
  }

  async setCorrelationProposalDecision(id: string, decision: { status: "approved" | "rejected"; decidedBy: string; decidedAt: string; rationale: string; override?: unknown }) {
    await this.db.update(correlationProposals).set({ status: decision.status, decidedBy: decision.decidedBy, decidedAt: decision.decidedAt, operatorRationale: decision.rationale, overrideJson: decision.override }).where(and(eq(correlationProposals.id, id), eq(correlationProposals.status, "pending")));
  }

  async insertIncident(incident: Incident) {
    await this.db.insert(incidents).values({
      id: incident.id, matchdayId: incident.matchdayId, title: incident.title, category: incident.category,
      zoneId: incident.zoneId, severity: incident.severity, policySeverityFloor: incident.policySeverityFloor,
      status: incident.status, latestSummary: incident.latestSummary,
      requiresHumanConfirmation: incident.requiresHumanConfirmation, activePlaybookId: incident.activePlaybookId,
      version: incident.version, openedAt: incident.openedAt, updatedAt: incident.updatedAt, resolvedAt: incident.resolvedAt,
    });
  }

  async getIncident(id: string) {
    const row = await this.db.query.incidents.findFirst({ where: eq(incidents.id, id) });
    return row ? this.hydrateIncident(row) : null;
  }

  async getIncidentDetail(id: string): Promise<IncidentDetail | null> {
    const incident = await this.getIncident(id);
    if (!incident) return null;
    const reportItems = await this.listReportsForIncident(id);
    const intakeItems = (await Promise.all(reportItems.map((report) => this.getNormalizedIntakeByReport(report.id)))).filter((item): item is NormalizedIntake => Boolean(item));
    const pendingRows = await this.db.select().from(correlationProposals).where(and(eq(correlationProposals.candidateIncidentId, id), eq(correlationProposals.status, "pending")));
    return {
      incident, reports: reportItems, normalizedIntakes: intakeItems,
      pendingProposals: await Promise.all(pendingRows.map((row) => this.hydrateProposal(row))),
      timeline: await this.listTimelineEvents(id),
      availablePlaybooks: await this.listActivePlaybooks(incident.category, incident.severity),
    };
  }

  async listIncidents(query: IncidentQuery) {
    const clauses = [eq(incidents.matchdayId, query.matchdayId)];
    if (query.status) clauses.push(eq(incidents.status, query.status));
    if (query.severity) clauses.push(eq(incidents.severity, query.severity));
    const rows = await this.db.select().from(incidents).where(and(...clauses)).orderBy(desc(incidents.updatedAt));
    return Promise.all(rows.map((row) => this.hydrateIncident(row)));
  }

  async updateIncidentProjection(incident: Incident, expectedVersion: number) {
    const current = await this.getIncident(incident.id);
    if (!current) throw notFound("Incident not found.");
    if (current.version !== expectedVersion) throw conflict("Incident changed; refresh before applying this command.");
    await this.db.update(incidents).set({
      title: incident.title, category: incident.category, zoneId: incident.zoneId, severity: incident.severity,
      policySeverityFloor: incident.policySeverityFloor, status: incident.status, latestSummary: incident.latestSummary,
      requiresHumanConfirmation: incident.requiresHumanConfirmation, activePlaybookId: incident.activePlaybookId,
      version: expectedVersion + 1, updatedAt: incident.updatedAt, resolvedAt: incident.resolvedAt,
    }).where(and(eq(incidents.id, incident.id), eq(incidents.version, expectedVersion)));
  }

  async linkReport(link: IncidentReportLink) {
    await this.db.insert(incidentReportLinks).values({ ...link, proposalId: link.proposalId ?? null, unlinkedBy: null, unlinkedAt: null, unlinkRationale: null });
  }

  async unlinkReport(input: { incidentId: string; reportId: string; operatorId: string; at: string; rationale: string }) {
    await this.db.update(incidentReportLinks).set({ unlinkedBy: input.operatorId, unlinkedAt: input.at, unlinkRationale: input.rationale }).where(and(eq(incidentReportLinks.incidentId, input.incidentId), eq(incidentReportLinks.reportId, input.reportId), isNull(incidentReportLinks.unlinkedAt)));
  }

  async listActiveReportLinks(incidentId: string) {
    const rows = await this.db.select().from(incidentReportLinks).where(and(eq(incidentReportLinks.incidentId, incidentId), isNull(incidentReportLinks.unlinkedAt)));
    return rows.map((row) => ({ ...row, proposalId: row.proposalId ?? undefined, unlinkedBy: row.unlinkedBy ?? undefined, unlinkedAt: row.unlinkedAt ?? undefined, unlinkRationale: row.unlinkRationale ?? undefined }));
  }

  async insertCommunicationDraft(draft: CommunicationDraft) {
    await this.db.insert(communicationDrafts).values({
      id: draft.id, incidentId: draft.incidentId, playbookId: draft.playbookId, aiOperationId: draft.mode.operationId,
      english: draft.english, hindi: draft.hindi, sourceReportIdsJson: draft.sourceReportIds,
      status: draft.status, createdAt: draft.createdAt,
    });
  }

  async getCommunicationDraft(id: string) {
    const row = await this.db.query.communicationDrafts.findFirst({ where: eq(communicationDrafts.id, id) });
    if (!row) return null;
    const operation = await this.db.query.aiOperations.findFirst({ where: eq(aiOperations.id, row.aiOperationId) });
    if (!operation) throw notFound("Intelligence operation metadata is missing.");
    return communicationDraftSchema.parse({ ...row, sourceReportIds: row.sourceReportIdsJson, mode: modeFromOperation(operation) });
  }

  async setCommunicationDecision(id: string, decision: { status: "approved" | "rejected"; decidedBy: string; decidedAt: string; rationale: string; editedEnglish?: string; editedHindi?: string }) {
    await this.db.update(communicationDrafts).set({
      status: decision.status,
      decidedBy: decision.decidedBy,
      decidedAt: decision.decidedAt,
      editedEnglish: decision.editedEnglish ?? null,
      editedHindi: decision.editedHindi ?? null,
      operatorRationale: decision.rationale,
    }).where(and(eq(communicationDrafts.id, id), eq(communicationDrafts.status, "draft")));
  }

  async assignTeams(incidentId: string, teamIds: string[], operatorId: string, at: string) {
    await this.db.insert(incidentTeamAssignments).values(teamIds.map((teamId) => ({ id: randomUUID(), incidentId, teamId, assignedBy: operatorId, assignedAt: at, releasedAt: null })));
  }

  async appendTimelineEvents(events: TimelineEvent[], expectedVersion: number) {
    if (!events.length) return;
    const incident = await this.getIncident(events[0]!.incidentId);
    if (!incident) throw notFound("Incident not found.");
    if (incident.version !== expectedVersion) throw conflict("Incident changed; refresh before applying this command.");
    await this.db.insert(timelineEvents).values(events.map((event) => ({ ...event, payloadJson: event.payload })));
  }

  async listTimelineEvents(incidentId: string) {
    return (await this.db.select().from(timelineEvents).where(eq(timelineEvents.incidentId, incidentId)).orderBy(asc(timelineEvents.sequence))).map((row) => timelineEventSchema.parse({ ...row, payload: row.payloadJson }));
  }

  async getCommandReceipt(key: string) {
    const row = await this.db.query.commandReceipts.findFirst({ where: eq(commandReceipts.idempotencyKey, key) });
    return row ? { idempotencyKey: row.idempotencyKey, commandType: row.commandType, requestFingerprint: row.requestFingerprint, response: row.responseJson, createdAt: row.createdAt } : null;
  }

  async saveCommandReceipt(receipt: CommandReceipt) {
    await this.db.insert(commandReceipts).values({ idempotencyKey: receipt.idempotencyKey, commandType: receipt.commandType, requestFingerprint: receipt.requestFingerprint, responseJson: receipt.response, createdAt: receipt.createdAt });
  }

  async resetDemo(seedVersion: "golden-gate-b-v1") {
    if (seedVersion !== "golden-gate-b-v1") throw notFound("Unknown demo seed.");
    for (const table of [commandReceipts, timelineEvents, communicationDrafts, incidentTeamAssignments, incidentReportLinks, correlationProposals, incidents, normalizedIntakes, aiOperations, reports, playbookSteps, playbooks, teams, zones, matchdays]) {
      await this.db.delete(table);
    }
    const now = new Date().toISOString();
    await this.db.insert(matchdays).values({ ...demoMatchday, createdAt: now });
    await this.db.insert(zones).values(demoZones.map((zone) => ({ ...zone, adjacentZoneIdsJson: zone.adjacentZoneIds })));
    await this.db.insert(teams).values(demoTeams);
    for (const playbook of demoPlaybooks) {
      await this.db.insert(playbooks).values({ id: playbook.id, code: playbook.code, title: playbook.title, allowedCategoriesJson: playbook.allowedCategories, minimumSeverity: playbook.minimumSeverity, version: playbook.version, communicationGuidance: playbook.communicationGuidance, active: playbook.active, createdAt: now });
      await this.db.insert(playbookSteps).values(playbook.operationalSteps.map((step) => ({ ...step, playbookId: playbook.id })));
    }
    return { matchdayId: DEMO_IDS.matchday, seedVersion };
  }

  private async hydrateIncident(row: typeof incidents.$inferSelect): Promise<Incident> {
    const [links, assignments] = await Promise.all([
      this.db.select().from(incidentReportLinks).where(and(eq(incidentReportLinks.incidentId, row.id), isNull(incidentReportLinks.unlinkedAt))),
      this.db.select().from(incidentTeamAssignments).where(and(eq(incidentTeamAssignments.incidentId, row.id), isNull(incidentTeamAssignments.releasedAt))),
    ]);
    return incidentSchema.parse({ ...row, linkedReportIds: links.map((link) => link.reportId), assignedTeamIds: assignments.map((item) => item.teamId) });
  }

  private async hydrateProposal(row: typeof correlationProposals.$inferSelect): Promise<CorrelationProposal> {
    const operation = await this.db.query.aiOperations.findFirst({ where: eq(aiOperations.id, row.aiOperationId) });
    if (!operation) throw notFound("Intelligence operation metadata is missing.");
    return correlationProposalSchema.parse({
      id: row.id, reportId: row.reportId, normalizedIntakeId: row.normalizedIntakeId, decision: row.decision,
      candidateIncidentId: row.candidateIncidentId, candidateIncidentIdsConsidered: row.candidateIdsJson,
      confidence: row.confidence, matchedFactors: row.matchedFactorsJson, contradictions: row.contradictionsJson,
      proposedSeverity: row.proposedSeverity, policySeverityFloor: row.policySeverityFloor, status: row.status,
      mode: modeFromOperation(operation), createdAt: row.createdAt,
    });
  }

  private async hydratePlaybook(row: typeof playbooks.$inferSelect): Promise<Playbook> {
    const steps = await this.db.select().from(playbookSteps).where(eq(playbookSteps.playbookId, row.id)).orderBy(asc(playbookSteps.sequence));
    return playbookSchema.parse({ ...row, allowedCategories: row.allowedCategoriesJson, operationalSteps: steps });
  }
}

let repository: SQLiteStadiumOpsRepository | undefined;
export async function getRepository() {
  repository ??= new SQLiteStadiumOpsRepository();
  if (!(await repository.getMatchday(DEMO_IDS.matchday))) {
    await repository.transaction((tx) => tx.resetDemo("golden-gate-b-v1"));
  }
  return repository;
}
