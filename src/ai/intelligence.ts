import type {
  CommunicationDraft,
  CorrelationOutput,
  Incident,
  ModeMetadata,
  NormalizedIntakeCore,
  Playbook,
  Report,
} from "@/domain/contracts";
import type { CandidateIncident } from "@/domain/candidate-prefilter";

export type RequestedMode = "live" | "safe";
export type FallbackReason = NonNullable<ModeMetadata["fallbackReason"]>;

export interface IntelligenceResult<T> {
  value: T;
  mode: ModeMetadata;
}

export interface RawIntelligenceAdapter {
  readonly kind: "live" | "safe";
  readonly model?: string;
  normalize(report: Report): Promise<NormalizedIntakeCore>;
  correlate(report: Report, intake: NormalizedIntakeCore, candidates: CandidateIncident[]): Promise<CorrelationOutput>;
  draftCommunication(incident: Incident, reports: Report[], playbook: Playbook): Promise<Pick<CommunicationDraft, "english" | "hindi">>;
}

export interface StadiumIntelligence {
  normalize(report: Report, requestedMode: RequestedMode): Promise<IntelligenceResult<NormalizedIntakeCore>>;
  correlate(
    report: Report,
    intake: NormalizedIntakeCore,
    candidates: CandidateIncident[],
    requestedMode: RequestedMode,
  ): Promise<IntelligenceResult<CorrelationOutput>>;
  draftCommunication(
    incident: Incident,
    reports: Report[],
    playbook: Playbook,
    requestedMode: RequestedMode,
  ): Promise<IntelligenceResult<Pick<CommunicationDraft, "english" | "hindi">>>;
}
