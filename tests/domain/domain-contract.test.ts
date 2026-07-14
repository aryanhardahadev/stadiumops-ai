import { describe, expect, it } from "vitest";
import {
  incidentSchema,
  normalizedIntakeSchema,
  playbookSchema,
  reportSchema,
  type Incident,
  type NormalizedIntake,
  type Report,
} from "@/domain/contracts";
import { DomainError } from "@/domain/errors";
import { prefilterCorrelationCandidates } from "@/domain/candidate-prefilter";
import {
  assertPlaybookAllowed,
  assertSeverityDecreaseAllowed,
  computeSafetyFloor,
  maxSeverity,
  operationalStressForSeverity,
  requiresHumanConfirmation,
} from "@/domain/policies";
import {
  fixtureUuid,
  goldenReports,
  playbooks,
  safeModeNormalizedIntakes,
} from "@/fixtures";
import { DEMO_IDS, demoZones } from "@/server/seed";

const reports = goldenReports.map(({ report }) => reportSchema.parse(report));
const intakes = safeModeNormalizedIntakes.map((intake) =>
  normalizedIntakeSchema.parse(intake),
);

const incident = (overrides: Partial<Incident> = {}): Incident =>
  incidentSchema.parse({
    id: fixtureUuid("3001"),
    matchdayId: DEMO_IDS.matchday,
    title: "Gate B approach congestion",
    category: "crowd",
    zoneId: DEMO_IDS.gateB,
    severity: "critical",
    policySeverityFloor: "high",
    status: "active",
    linkedReportIds: [reports[0]?.id],
    activePlaybookId: null,
    assignedTeamIds: [],
    latestSummary: "Gate B ingress evidence requires operator review.",
    requiresHumanConfirmation: true,
    version: 1,
    openedAt: "2026-07-14T17:41:18+05:30",
    updatedAt: "2026-07-14T17:43:05+05:30",
    resolvedAt: null,
    ...overrides,
  });

const evidence = (...indexes: number[]) =>
  indexes.map((index) => ({
    report: reports[index] as Report,
    intake: intakes[index] as NormalizedIntake,
  }));

describe("deterministic safety policy", () => {
  it("orders severities without permitting a lower result", () => {
    expect(maxSeverity("low", "high", "medium")).toBe("high");
    expect(maxSeverity("critical", "low")).toBe("critical");
  });

  it("keeps a slow queue low until safety signals are present", () => {
    expect(computeSafetyFloor(evidence(0))).toBe("low");
  });

  it("sets a high floor for pushing and a blocked accessibility route", () => {
    expect(computeSafetyFloor(evidence(1))).toBe("high");
  });

  it("sets the protected Gate B critical floor after three corroborating reports", () => {
    expect(computeSafetyFloor(evidence(0, 1, 2))).toBe("critical");
  });

  it("does not count duplicate evidence as independent critical corroboration", () => {
    const duplicateReport = reportSchema.parse({
      ...reports[2],
      id: fixtureUuid("3010"),
      duplicateOfReportId: reports[2]?.id,
    });

    expect(
      computeSafetyFloor([
        ...evidence(0, 1),
        { report: duplicateReport, intake: intakes[2] as NormalizedIntake },
      ]),
    ).toBe("high");
  });

  it("sets a critical floor when a person is reported collapsed", () => {
    const collapsed = normalizedIntakeSchema.parse({
      ...intakes[0],
      id: fixtureUuid("3011"),
      signals: ["person_collapsed"],
      category: "medical",
    });
    expect(computeSafetyFloor([{ report: reports[0] as Report, intake: collapsed }])).toBe(
      "critical",
    );
  });

  it("requires human confirmation for every MVP incident category", () => {
    const categories = [
      "crowd",
      "security",
      "medical",
      "accessibility",
      "facilities",
      "lost_person",
    ] as const;
    expect(categories.every(requiresHumanConfirmation)).toBe(true);
  });

  it("maps approved severity to operational stress without density claims", () => {
    expect(operationalStressForSeverity(undefined)).toBe("normal");
    expect(operationalStressForSeverity("low")).toBe("elevated");
    expect(operationalStressForSeverity("high")).toBe("high");
    expect(operationalStressForSeverity("critical")).toBe("critical");
  });
});

describe("approved playbook policy", () => {
  const crowdPlaybook = playbookSchema.parse(playbooks[0]);

  it("accepts an active seeded playbook for a matching category and severity", () => {
    expect(() => assertPlaybookAllowed(incident(), crowdPlaybook)).not.toThrow();
  });

  it.each([
    ["inactive", { ...crowdPlaybook, active: false }, incident()],
    ["wrong category", crowdPlaybook, incident({ category: "medical" })],
    ["below minimum severity", crowdPlaybook, incident({ severity: "medium" })],
  ])("blocks %s playbook use", (_name, candidate, target) => {
    expect(() => assertPlaybookAllowed(target, candidate)).toThrowError(DomainError);
  });
});

describe("severity decrease guard", () => {
  it("allows a decrease to the floor only with newer improvement evidence", () => {
    expect(() => assertSeverityDecreaseAllowed(incident(), "high", [intakes[3] as NormalizedIntake])).not.toThrow();
  });

  it("blocks a decrease without improvement evidence", () => {
    expect(() => assertSeverityDecreaseAllowed(incident(), "high", [intakes[2] as NormalizedIntake])).toThrowError(DomainError);
  });

  it("blocks a decrease below the deterministic floor even with improvement evidence", () => {
    expect(() => assertSeverityDecreaseAllowed(incident(), "medium", [intakes[3] as NormalizedIntake])).toThrowError(DomainError);
  });
});

describe("correlation candidate prefilter", () => {
  const gateBReport = reports[0] as Report;
  const gateBIntake = intakes[0] as NormalizedIntake;

  it("orders exact and adjacent compatible candidates and excludes unrelated locations", () => {
    const exact = incident({ id: fixtureUuid("3101"), updatedAt: gateBReport.occurredAt });
    const adjacent = incident({
      id: fixtureUuid("3102"),
      zoneId: DEMO_IDS.gateBApproach,
      updatedAt: gateBReport.occurredAt,
    });
    const unrelated = incident({
      id: fixtureUuid("3103"),
      zoneId: fixtureUuid("3999"),
      updatedAt: gateBReport.occurredAt,
    });
    const candidates = prefilterCorrelationCandidates({
      report: gateBReport,
      intake: gateBIntake,
      incidents: [unrelated, adjacent, exact],
      zones: demoZones,
      incidentSignals: new Map([
        [exact.id, new Set(["slow_movement"])],
        [adjacent.id, new Set(["slow_movement"])],
      ]),
    });

    expect(candidates.map(({ id }) => id)).toEqual([exact.id, adjacent.id]);
    expect(candidates[0]?.prefilterFactors).toContain("same_zone");
    expect(candidates[1]?.prefilterFactors).toContain("adjacent_zone");
  });

  it("excludes active evidence older than 30 minutes", () => {
    const stale = incident({
      id: fixtureUuid("3111"),
      updatedAt: "2026-07-14T17:00:00+05:30",
    });
    expect(
      prefilterCorrelationCandidates({
        report: gateBReport,
        intake: gateBIntake,
        incidents: [stale],
        zones: demoZones,
        incidentSignals: new Map(),
      }),
    ).toEqual([]);
  });

  it("retains a resolved incident inside the recurrence window with an explicit factor", () => {
    const recurrence = incident({
      id: fixtureUuid("3112"),
      status: "resolved",
      updatedAt: "2026-07-14T17:00:00+05:30",
      resolvedAt: "2026-07-14T17:00:00+05:30",
    });
    const candidates = prefilterCorrelationCandidates({
      report: gateBReport,
      intake: gateBIntake,
      incidents: [recurrence],
      zones: demoZones,
      incidentSignals: new Map(),
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.recurrenceCandidate).toBe(true);
    expect(candidates[0]?.prefilterFactors).toContain("resolved_incident_recurrence");
  });

  it("returns at most three candidates with deterministic ID tie-breaking", () => {
    const candidates = [4, 3, 2, 1].map((value) =>
      incident({ id: fixtureUuid(String(3120 + value)), updatedAt: gateBReport.occurredAt }),
    );
    const result = prefilterCorrelationCandidates({
      report: gateBReport,
      intake: gateBIntake,
      incidents: candidates,
      zones: demoZones,
      incidentSignals: new Map(),
    });
    expect(result.map(({ id }) => id)).toEqual(
      candidates.map(({ id }) => id).sort().slice(0, 3),
    );
  });

  it("does not infer a candidate when normalized location is unknown", () => {
    const noZone = normalizedIntakeSchema.parse({
      ...gateBIntake,
      id: fixtureUuid("3131"),
      zoneId: null,
      normalizationConfidence: 0.5,
    });
    expect(
      prefilterCorrelationCandidates({
        report: gateBReport,
        intake: noZone,
        incidents: [incident()],
        zones: demoZones,
        incidentSignals: new Map(),
      }),
    ).toEqual([]);
  });
});

describe("future repository integration", () => {
  it.todo("preserves append-only evidence through merge and split once those commands ship");
  it.todo("rebuilds an incident projection from persisted timeline events");
});
