import { randomUUID } from "node:crypto";
import { APIConnectionTimeoutError, RateLimitError } from "openai";
import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { FallbackIntelligence } from "@/ai/fallback-intelligence";
import type { RawIntelligenceAdapter } from "@/ai/intelligence";
import { SafeModeAdapter } from "@/ai/safe-mode";
import {
  type CorrelationOutput,
  type Incident,
  type NormalizedIntakeCore,
  type Playbook,
  type Report,
} from "@/domain/contracts";
import type { CandidateIncident } from "@/domain/candidate-prefilter";

const reportedZoneId = randomUUID();

const report: Report = {
  id: randomUUID(),
  matchdayId: randomUUID(),
  sourceType: "security",
  verificationState: "verified",
  message: "Gate B movement is slowing near the accessible route.",
  reportedZoneId,
  occurredAt: "2026-07-14T17:43:00+05:30",
  receivedAt: "2026-07-14T17:43:05+05:30",
  contentFingerprint: "test-fingerprint",
};

const normalized: NormalizedIntakeCore = {
  category: "crowd",
  zoneId: reportedZoneId,
  language: "en",
  summary: "Movement is slowing near the accessible route.",
  signals: ["slow_movement"],
  statedUrgency: "urgent",
  normalizationConfidence: 0.9,
  safetyFlags: ["high_risk_category"],
};

const candidateIncident: CandidateIncident = {
  id: randomUUID(),
  matchdayId: report.matchdayId,
  title: "Gate B approach congestion",
  category: "crowd",
  zoneId: reportedZoneId,
  severity: "medium",
  policySeverityFloor: "low",
  status: "active",
  linkedReportIds: [randomUUID()],
  activePlaybookId: null,
  assignedTeamIds: [],
  latestSummary: "Movement is slow at Gate B.",
  requiresHumanConfirmation: true,
  version: 1,
  openedAt: "2026-07-14T17:40:00+05:30",
  updatedAt: "2026-07-14T17:42:00+05:30",
  resolvedAt: null,
  prefilterScore: 0.88,
  prefilterFactors: ["same_zone", "same_category", "time_proximity"],
  recurrenceCandidate: false,
};

const safeCorrelation: CorrelationOutput = {
  decision: "link",
  candidateIncidentId: candidateIncident.id,
  confidence: 0.88,
  matchedFactors: [
    {
      code: "same_zone",
      label: "Same reported zone",
      reportIds: [report.id, candidateIncident.linkedReportIds[0]!],
    },
  ],
  contradictions: [],
  proposedSeverity: "medium",
};

const incident: Incident = candidateIncident;

const playbook: Playbook = {
  id: randomUUID(),
  code: "PB_CROWD_TEST",
  title: "Gate ingress protection",
  allowedCategories: ["crowd"],
  minimumSeverity: "medium",
  version: 1,
  operationalSteps: [
    {
      id: randomUUID(),
      sequence: 1,
      instruction: "Keep marked access routes clear and follow venue staff directions.",
      responsibleTeamType: "stewarding",
    },
  ],
  communicationGuidance: "Use calm factual wording and ask guests to follow venue staff directions.",
  active: true,
};

function adapter(
  kind: "live" | "safe",
  overrides: Partial<RawIntelligenceAdapter> = {},
): RawIntelligenceAdapter {
  return {
    kind,
    model: kind === "live" ? "gpt-5.6-terra" : undefined,
    normalize: vi.fn(async () => normalized),
    correlate: vi.fn(async () => safeCorrelation),
    draftCommunication: vi.fn(async () => ({
      english: "Please follow venue staff directions.",
      hindi: "Kripya venue staff ke nirdeshon ka palan karein.",
    })),
    ...overrides,
  };
}

describe("FallbackIntelligence failure provenance", () => {
  it("uses transparent Safe Mode provenance when no Live provider is configured", async () => {
    const safe = adapter("safe");

    const result = await new FallbackIntelligence(safe).normalize(report, "live");

    expect(result.value).toEqual(normalized);
    expect(result.mode).toMatchObject({
      requestedMode: "live",
      executedMode: "safe",
      fallbackReason: "provider_unavailable",
      schemaValid: true,
    });
    expect(safe.normalize).toHaveBeenCalledOnce();
  });

  it.each([
    ["SDK timeout class", new APIConnectionTimeoutError({}), "timeout"],
    ["timeout message", new Error("Request timed out."), "timeout"],
    [
      "HTTP 429",
      new RateLimitError(429, undefined, "Too many requests", new Headers()),
      "rate_limited",
    ],
    [
      "Zod validation error",
      new ZodError([{ code: "custom", path: ["zoneId"], message: "Unknown zone" }]),
      "invalid_output",
    ],
    [
      "structured-output refusal",
      new Error("OpenAI structured output was refused or empty."),
      "invalid_output",
    ],
  ] as const)("falls back transparently for %s", async (_case, error, reason) => {
    const safe = adapter("safe");
    const live = adapter("live", {
      normalize: vi.fn(async () => {
        throw error;
      }),
    });

    const result = await new FallbackIntelligence(safe, live).normalize(report, "live");

    expect(result.value).toEqual(normalized);
    expect(result.mode).toMatchObject({
      requestedMode: "live",
      executedMode: "safe",
      fallbackReason: reason,
      schemaValid: true,
    });
    expect(safe.normalize).toHaveBeenCalledOnce();
  });
});

describe("FallbackIntelligence semantic reference validation", () => {
  it("rejects a schema-valid normalized zone that contradicts the report metadata", async () => {
    const safe = adapter("safe");
    const live = adapter("live", {
      normalize: vi.fn(async () => ({ ...normalized, zoneId: randomUUID() })),
    });

    const result = await new FallbackIntelligence(safe, live).normalize(report, "live");

    expect(result.value.zoneId).toBe(reportedZoneId);
    expect(result.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "invalid_output",
    });
    expect(safe.normalize).toHaveBeenCalledOnce();
  });

  it("rejects a link target outside the supplied correlation candidates", async () => {
    const safe = adapter("safe");
    const live = adapter("live", {
      correlate: vi.fn(async () => ({
        ...safeCorrelation,
        candidateIncidentId: randomUUID(),
      })),
    });

    const result = await new FallbackIntelligence(safe, live).correlate(
      report,
      normalized,
      [candidateIncident],
      "live",
    );

    expect(result.value.candidateIncidentId).toBe(candidateIncident.id);
    expect(result.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "invalid_output",
    });
    expect(safe.correlate).toHaveBeenCalledOnce();
  });

  it("falls back when a link proposal omits its candidate incident", async () => {
    const safe = adapter("safe");
    const live = adapter("live", {
      correlate: vi.fn(async () => ({
        ...safeCorrelation,
        candidateIncidentId: null,
      })),
    });

    const result = await new FallbackIntelligence(safe, live).correlate(
      report,
      normalized,
      [candidateIncident],
      "live",
    );

    expect(result.value).toEqual(safeCorrelation);
    expect(result.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "invalid_output",
      schemaValid: true,
    });
    expect(safe.correlate).toHaveBeenCalledOnce();
  });

  it("rejects evidence factors that cite reports outside the supplied evidence set", async () => {
    const safe = adapter("safe");
    const invalidEvidence: CorrelationOutput = {
      ...safeCorrelation,
      matchedFactors: [
        {
          code: "same_zone",
          label: "Same reported zone",
          reportIds: [randomUUID()],
        },
      ],
    };
    const live = adapter("live", {
      correlate: vi.fn(async () => invalidEvidence),
    });

    const result = await new FallbackIntelligence(safe, live).correlate(
      report,
      normalized,
      [candidateIncident],
      "live",
    );

    expect(result.value.matchedFactors).toEqual(safeCorrelation.matchedFactors);
    expect(result.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "invalid_output",
    });
    expect(safe.correlate).toHaveBeenCalledOnce();
  });
});

describe("FallbackIntelligence communication safety", () => {
  it.each([
    ["contact information", "Call +91 98765 43210 for an update."],
    ["diagnosis", "A guest has a heart attack near Gate B."],
    ["unapproved consequential instruction", "Evacuate Gate B immediately."],
  ])("falls back when a Live draft contains %s", async (_case, english) => {
    const safe = adapter("safe");
    const live = adapter("live", {
      draftCommunication: vi.fn(async () => ({
        english,
        hindi: "Please follow venue staff directions.",
      })),
    });

    const result = await new FallbackIntelligence(safe, live).draftCommunication(
      incident,
      [report],
      playbook,
      "live",
    );

    expect(result.value.english).toBe("Please follow venue staff directions.");
    expect(result.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "invalid_output",
    });
    expect(safe.draftCommunication).toHaveBeenCalledOnce();
  });

  it("keeps a Live draft when its consequential verb is approved by the playbook", async () => {
    const closeApprovedPlaybook: Playbook = {
      ...playbook,
      communicationGuidance: "The operator may close Gate B and direct guests to follow staff instructions.",
    };
    const liveDraft = {
      english: "Venue staff will close Gate B. Please follow staff directions.",
      hindi: "Please follow venue staff directions.",
    };
    const safe = adapter("safe");
    const live = adapter("live", {
      draftCommunication: vi.fn(async () => liveDraft),
    });

    const result = await new FallbackIntelligence(safe, live).draftCommunication(
      incident,
      [report],
      closeApprovedPlaybook,
      "live",
    );

    expect(result.value).toEqual(liveDraft);
    expect(result.mode).toMatchObject({
      executedMode: "live",
      provider: "openai",
      model: "gpt-5.6-terra",
    });
    expect(safe.draftCommunication).not.toHaveBeenCalled();
  });
});

describe("FallbackIntelligence terminal failures and deadlines", () => {
  it("throws a typed SAFE_MODE_FAILED error when both adapters fail", async () => {
    const safe = adapter("safe", {
      normalize: vi.fn(async () => {
        throw new Error("Safe adapter failed validation.");
      }),
    });
    const live = adapter("live", {
      normalize: vi.fn(async () => {
        throw new Error("Live provider unavailable.");
      }),
    });

    await expect(
      new FallbackIntelligence(safe, live).normalize(report, "live"),
    ).rejects.toMatchObject({
      code: "SAFE_MODE_FAILED",
      status: 503,
      retryable: true,
    });
  });

  it("falls back with timeout provenance when the configurable Live deadline expires", async () => {
    const safe = adapter("safe");
    const live = adapter("live", {
      normalize: vi.fn(() => new Promise<NormalizedIntakeCore>(() => undefined)),
    });

    const result = await new FallbackIntelligence(safe, live, 5).normalize(report, "live");

    expect(result.value).toEqual(normalized);
    expect(result.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "timeout",
    });
    expect(safe.normalize).toHaveBeenCalledOnce();
  });
});

describe("SafeModeAdapter bounded outputs", () => {
  it("classifies the E11 scanner outage as a facilities hazard", async () => {
    const scannerReport: Report = {
      ...report,
      id: randomUUID(),
      message: "Gate B ticket scanner screen is blank.",
    };

    const result = await new SafeModeAdapter().normalize(scannerReport);

    expect(result.category).toBe("facilities");
    expect(result.signals).toContain("facility_hazard");
  });

  it("produces Hindi communication in Devanagari", async () => {
    const result = await new SafeModeAdapter().draftCommunication(
      incident,
      [report],
      playbook,
    );

    expect(result.hindi).toMatch(/[\u0900-\u097f]/u);
  });

  it.each([
    "Gate B is not improving.",
    "Gate B isn't clearing.",
    "Gate B is no longer moving normally.",
    "Gate B is not currently under control.",
  ])("does not treat negated improvement as resolution evidence: %s", async (message) => {
    const result = await new SafeModeAdapter().normalize({
      ...report,
      id: randomUUID(),
      message,
    });

    expect(result.signals).not.toContain("conditions_improving");
  });
});
