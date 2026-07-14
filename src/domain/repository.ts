import type {
  BootstrapSnapshot,
  CommunicationDraft,
  CorrelationProposal,
  Incident,
  IncidentCategory,
  IncidentDetail,
  Matchday,
  NormalizedIntake,
  Playbook,
  Report,
  Severity,
  Team,
  TimelineEvent,
  Zone,
} from "./contracts";
import type { CandidateIncident } from "./candidate-prefilter";

export interface DuplicateLookup {
  matchdayId: string;
  sourceType: Report["sourceType"];
  contentFingerprint: string;
  receivedAt: string;
  windowSeconds: number;
}

export interface IncidentQuery {
  matchdayId: string;
  status?: Incident["status"];
  severity?: Severity;
}

export interface CandidatePrefilterInput {
  report: Report;
  intake: NormalizedIntake;
}

export interface AiOperationRecord {
  id: string;
  operationType: "normalize" | "correlate" | "communication";
  requestedMode: "live" | "safe";
  executedMode: "live" | "safe";
  provider?: "openai";
  model?: string;
  latencyMs: number;
  schemaValid: true;
  fallbackReason?: "timeout" | "provider_unavailable" | "invalid_output" | "rate_limited" | "safe_mode_selected";
  createdAt: string;
}

export interface IncidentReportLink {
  id: string;
  incidentId: string;
  reportId: string;
  proposalId?: string;
  linkedBy: string;
  linkedAt: string;
  unlinkedBy?: string;
  unlinkedAt?: string;
  unlinkRationale?: string;
}

export interface CommandReceipt {
  idempotencyKey: string;
  commandType: string;
  requestFingerprint: string;
  response: unknown;
  createdAt: string;
}

export interface StadiumOpsRepository {
  transaction<T>(work: (repository: StadiumOpsRepository) => Promise<T>): Promise<T>;
  getBootstrap(matchdayId: string): Promise<BootstrapSnapshot>;
  getMatchday(matchdayId: string): Promise<Matchday | null>;
  listZones(matchdayId: string): Promise<Zone[]>;
  listTeams(matchdayId: string): Promise<Team[]>;
  listActivePlaybooks(category: IncidentCategory, severity: Severity): Promise<Playbook[]>;

  insertReport(report: Report, idempotencyKey: string): Promise<void>;
  getReport(reportId: string): Promise<Report | null>;
  getReportByIdempotencyKey(idempotencyKey: string): Promise<Report | null>;
  listReportsForIncident(incidentId: string): Promise<Report[]>;
  listUntriagedReports(matchdayId: string): Promise<Report[]>;
  findPossibleDuplicateReports(input: DuplicateLookup): Promise<Report[]>;

  insertAiOperation(operation: AiOperationRecord): Promise<void>;
  insertNormalizedIntake(intake: NormalizedIntake): Promise<void>;
  getNormalizedIntakeByReport(reportId: string): Promise<NormalizedIntake | null>;

  findCorrelationCandidates(input: CandidatePrefilterInput): Promise<CandidateIncident[]>;
  insertCorrelationProposal(proposal: CorrelationProposal): Promise<void>;
  getCorrelationProposal(proposalId: string): Promise<CorrelationProposal | null>;
  getCorrelationProposalByReport(reportId: string): Promise<CorrelationProposal | null>;
  setCorrelationProposalDecision(
    proposalId: string,
    decision: { status: "approved" | "rejected"; decidedBy: string; decidedAt: string; rationale: string; override?: unknown },
  ): Promise<void>;

  insertIncident(incident: Incident): Promise<void>;
  getIncident(incidentId: string): Promise<Incident | null>;
  getIncidentDetail(incidentId: string): Promise<IncidentDetail | null>;
  listIncidents(query: IncidentQuery): Promise<Incident[]>;
  updateIncidentProjection(incident: Incident, expectedVersion: number): Promise<void>;

  linkReport(link: IncidentReportLink): Promise<void>;
  unlinkReport(input: { incidentId: string; reportId: string; operatorId: string; at: string; rationale: string }): Promise<void>;
  listActiveReportLinks(incidentId: string): Promise<IncidentReportLink[]>;

  insertCommunicationDraft(draft: CommunicationDraft): Promise<void>;
  getCommunicationDraft(draftId: string): Promise<CommunicationDraft | null>;
  setCommunicationDecision(
    draftId: string,
    decision: { status: "approved" | "rejected"; decidedBy: string; decidedAt: string; rationale: string; editedEnglish?: string; editedHindi?: string },
  ): Promise<void>;

  assignTeams(incidentId: string, teamIds: string[], operatorId: string, at: string): Promise<void>;
  appendTimelineEvents(events: TimelineEvent[], expectedIncidentVersion: number): Promise<void>;
  listTimelineEvents(incidentId: string): Promise<TimelineEvent[]>;

  getCommandReceipt(idempotencyKey: string): Promise<CommandReceipt | null>;
  saveCommandReceipt(receipt: CommandReceipt): Promise<void>;
  resetDemo(seedVersion: "golden-gate-b-v1"): Promise<{ matchdayId: string; seedVersion: string }>;
}
