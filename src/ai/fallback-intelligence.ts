import { randomUUID } from "node:crypto";
import { APIConnectionTimeoutError, APIError, RateLimitError } from "openai";
import { ZodError } from "zod";
import {
  communicationOutputSchema,
  correlationOutputSchema,
  normalizedIntakeCoreSchema,
  type CommunicationDraft,
  type Incident,
  type NormalizedIntakeCore,
  type Playbook,
  type Report,
} from "@/domain/contracts";
import type { CandidateIncident } from "@/domain/candidate-prefilter";
import { safeModeFailed } from "@/domain/errors";
import type {
  FallbackReason,
  IntelligenceResult,
  RawIntelligenceAdapter,
  RequestedMode,
  StadiumIntelligence,
} from "./intelligence";

class LiveDeadlineError extends Error {
  constructor(timeoutMs: number) {
    super(`Live intelligence exceeded its ${timeoutMs}ms deadline.`);
    this.name = "LiveDeadlineError";
  }
}

class InvalidLiveOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidLiveOutputError";
  }
}

function statusFrom(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("status" in error)) return undefined;
  return typeof error.status === "number" ? error.status : undefined;
}

export function fallbackReasonFor(error: unknown): FallbackReason {
  if (
    error instanceof APIConnectionTimeoutError
    || (error instanceof Error && ["AbortError", "TimeoutError", "LiveDeadlineError", "APIConnectionTimeoutError"].includes(error.name))
    || (error instanceof Error && /\b(?:timed?\s*out|timeout|ETIMEDOUT)\b/i.test(error.message))
  ) return "timeout";
  if (error instanceof RateLimitError || statusFrom(error) === 429) return "rate_limited";
  if (
    error instanceof ZodError
    || error instanceof InvalidLiveOutputError
    || (error instanceof Error && /parse|schema|validation|structured output|refus(?:al|ed)|empty output|content.?filter/i.test(error.message))
  ) return "invalid_output";
  if (error instanceof APIError && error.status === 429) return "rate_limited";
  return "provider_unavailable";
}

function validateNormalizedZone(value: NormalizedIntakeCore, report: Report) {
  const allowedZoneId = report.reportedZoneId ?? null;
  if (value.zoneId !== null && value.zoneId !== allowedZoneId) {
    throw new InvalidLiveOutputError("Normalized output referenced a zone outside the report boundary.");
  }
}

function validateCorrelationReferences(
  value: ReturnType<typeof correlationOutputSchema.parse>,
  report: Report,
  candidates: CandidateIncident[],
) {
  const candidateIds = new Set(candidates.map((candidate) => candidate.id));
  if (value.candidateIncidentId !== null && !candidateIds.has(value.candidateIncidentId)) {
    throw new InvalidLiveOutputError("Correlation output referenced an incident outside the candidate boundary.");
  }

  const evidenceReportIds = new Set([
    report.id,
    ...candidates.flatMap((candidate) => candidate.linkedReportIds),
  ]);
  for (const factor of [...value.matchedFactors, ...value.contradictions]) {
    if (factor.reportIds.some((reportId) => !evidenceReportIds.has(reportId))) {
      throw new InvalidLiveOutputError("Correlation output referenced evidence outside the supplied boundary.");
    }
  }
}

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_PATTERN = /(?:^|\D)(?:\+?\d[\s().-]*){8,}(?:$|\D)/;
const DIAGNOSIS_OR_BLAME_PATTERN = /\b(?:diagnosed with|has (?:a |an )?(?:heart attack|stroke|seizure)|is guilty|is to blame|at fault)\b/i;
const CONSEQUENTIAL_VERBS = ["evacuate", "dispatch", "deploy", "close", "lock", "detain", "arrest", "administer", "treat", "redirect", "reroute"] as const;

export function validateCommunicationDraft(
  draft: Pick<CommunicationDraft, "english" | "hindi">,
  playbook: Playbook,
) {
  const draftText = `${draft.english}\n${draft.hindi}`;
  if (EMAIL_PATTERN.test(draftText) || PHONE_PATTERN.test(draftText)) {
    throw new InvalidLiveOutputError("Communication output contained obvious contact information.");
  }
  if (DIAGNOSIS_OR_BLAME_PATTERN.test(draftText)) {
    throw new InvalidLiveOutputError("Communication output contained a diagnosis or blame claim.");
  }

  const approvedText = [
    playbook.communicationGuidance,
    ...playbook.operationalSteps.map((step) => step.instruction),
  ].join(" ").toLocaleLowerCase();
  const lowerDraft = draftText.toLocaleLowerCase();
  for (const verb of CONSEQUENTIAL_VERBS) {
    const form = new RegExp(`\\b${verb}(?:s|d|ed|ing)?\\b`, "i");
    if (form.test(lowerDraft) && !form.test(approvedText)) {
      throw new InvalidLiveOutputError(`Communication output introduced the unapproved operational verb '${verb}'.`);
    }
  }
}

async function withDeadline<T>(invoke: () => Promise<T>, timeoutMs: number): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      invoke(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new LiveDeadlineError(timeoutMs)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export class FallbackIntelligence implements StadiumIntelligence {
  constructor(
    private readonly safe: RawIntelligenceAdapter,
    private readonly live?: RawIntelligenceAdapter,
    private readonly liveDeadlineMs = 8_000,
  ) {}

  normalize(report: Report, requestedMode: RequestedMode) {
    return this.execute(
      "normalize",
      requestedMode,
      (adapter) => adapter.normalize(report),
      normalizedIntakeCoreSchema,
      (value) => validateNormalizedZone(value, report),
    );
  }

  correlate(
    report: Report,
    intake: NormalizedIntakeCore,
    candidates: CandidateIncident[],
    requestedMode: RequestedMode,
  ) {
    return this.execute(
      "correlate",
      requestedMode,
      (adapter) => adapter.correlate(report, intake, candidates),
      correlationOutputSchema,
      (value) => validateCorrelationReferences(value, report, candidates),
    );
  }

  draftCommunication(
    incident: Incident,
    reports: Report[],
    playbook: Playbook,
    requestedMode: RequestedMode,
  ): Promise<IntelligenceResult<Pick<CommunicationDraft, "english" | "hindi">>> {
    return this.execute(
      "communication",
      requestedMode,
      (adapter) => adapter.draftCommunication(incident, reports, playbook),
      communicationOutputSchema,
      (value) => validateCommunicationDraft(value, playbook),
    );
  }

  private async execute<T>(
    operation: "normalize" | "correlate" | "communication",
    requestedMode: RequestedMode,
    invoke: (adapter: RawIntelligenceAdapter) => Promise<T>,
    schema: { parse(value: unknown): T },
    validateLive?: (value: T) => void,
  ): Promise<IntelligenceResult<T>> {
    const started = performance.now();
    if (requestedMode === "safe" || !this.live) {
      const value = await this.executeSafe(invoke, schema);
      return {
        value,
        mode: {
          requestedMode,
          executedMode: "safe",
          latencyMs: Math.round(performance.now() - started),
          schemaValid: true,
          operationId: randomUUID(),
          fallbackReason: requestedMode === "safe" ? "safe_mode_selected" : "provider_unavailable",
        },
      };
    }

    try {
      const value = schema.parse(await withDeadline(() => invoke(this.live!), this.liveDeadlineMs));
      validateLive?.(value);
      return {
        value,
        mode: {
          requestedMode,
          executedMode: "live",
          provider: "openai",
          model: this.live.model,
          latencyMs: Math.round(performance.now() - started),
          schemaValid: true,
          operationId: randomUUID(),
        },
      };
    } catch (error) {
      const value = await this.executeSafe(invoke, schema);
      return {
        value,
        mode: {
          requestedMode,
          executedMode: "safe",
          latencyMs: Math.round(performance.now() - started),
          schemaValid: true,
          operationId: randomUUID(),
          fallbackReason: fallbackReasonFor(error),
        },
      };
    }
  }

  private async executeSafe<T>(
    invoke: (adapter: RawIntelligenceAdapter) => Promise<T>,
    schema: { parse(value: unknown): T },
  ): Promise<T> {
    try {
      return schema.parse(await invoke(this.safe));
    } catch {
      throw safeModeFailed("Safe Mode could not produce a valid bounded result.");
    }
  }
}
