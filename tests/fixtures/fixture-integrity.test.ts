import { describe, expect, it } from "vitest";
import {
  backgroundIncidents,
  backgroundReports,
  evaluationScenarios,
  goldenReports,
  matchdaySeed,
  playbooks,
  resetFingerprint,
  safeModeCorrelationProposals,
  safeModeGateBCommunicationDraft,
  safeModeNormalizedIntakes,
  teams,
  zones,
} from "@/fixtures";
import { createReportInputFixtureSchema, uuidSchema } from "../support/fixture-schema";

describe("matchday seed fixtures", () => {
  it("has the documented deterministic reset fingerprint", () => {
    expect(matchdaySeed.seed).toBe("golden-gate-b-v1");
    expect(resetFingerprint).toMatchObject({
      seedVersion: 1,
      zoneCount: 15,
      teamCount: 7,
      gateBReportCount: 0,
      gateBIncidentCount: 0,
    });
    expect(resetFingerprint.backgroundIncidentIds).toHaveLength(4);
    expect(resetFingerprint.playbookIds).toHaveLength(7);
  });

  it("uses valid, unique UUIDs for stable seed entities", () => {
    const ids = [
      matchdaySeed.id,
      ...zones.map(({ id }) => id),
      ...teams.map(({ id }) => id),
      ...playbooks.flatMap(({ id, operationalSteps }) => [id, ...operationalSteps.map((step) => step.id)]),
      ...backgroundReports.map(({ id }) => id),
      ...backgroundIncidents.map(({ id }) => id),
    ];

    ids.forEach((id) => expect(uuidSchema.safeParse(id).success).toBe(true));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps zone adjacency references inside the venue catalog", () => {
    const zoneIdSet = new Set(zones.map(({ id }) => id));
    zones.forEach(({ adjacentZoneIds }) => {
      adjacentZoneIds.forEach((id) => expect(zoneIdSet.has(id)).toBe(true));
    });
  });

  it("restricts incidents to known reports, zones, teams, and playbooks", () => {
    const reportIdSet = new Set(backgroundReports.map(({ id }) => id));
    const zoneIdSet = new Set(zones.map(({ id }) => id));
    const teamIdSet = new Set(teams.map(({ id }) => id));
    const playbookIdSet = new Set(playbooks.map(({ id }) => id));

    backgroundIncidents.forEach((incident) => {
      expect(zoneIdSet.has(incident.zoneId)).toBe(true);
      incident.linkedReportIds.forEach((id) => expect(reportIdSet.has(id)).toBe(true));
      incident.assignedTeamIds.forEach((id) => expect(teamIdSet.has(id)).toBe(true));
      if (incident.activePlaybookId) expect(playbookIdSet.has(incident.activePlaybookId)).toBe(true);
    });
  });
});

describe("protected Gate B fixtures", () => {
  it("preserves the exact four-report sequence", () => {
    expect(goldenReports.map(({ code }) => code)).toEqual([
      "RPT-GB-001",
      "RPT-GB-002",
      "RPT-GB-003",
      "RPT-GB-004",
    ]);
    goldenReports.forEach(({ input, report }) => {
      expect(input.message).toBe(report.message);
      expect(input.occurredAt).toBe(report.occurredAt);
      expect(createReportInputFixtureSchema.safeParse(input).success).toBe(true);
    });
  });

  it("provides schema-shaped Safe Mode outputs with explicit provenance", () => {
    expect(safeModeNormalizedIntakes).toHaveLength(4);
    expect(safeModeCorrelationProposals).toHaveLength(4);

    for (const artifact of [
      ...safeModeNormalizedIntakes,
      ...safeModeCorrelationProposals,
      safeModeGateBCommunicationDraft,
    ]) {
      expect(artifact.mode).toMatchObject({
        requestedMode: "safe",
        executedMode: "safe",
        schemaValid: true,
        fallbackReason: "safe_mode_selected",
      });
      expect(uuidSchema.safeParse(artifact.mode.operationId).success).toBe(true);
    }
  });

  it("raises the documented deterministic severity floors", () => {
    expect(safeModeCorrelationProposals[1]?.policySeverityFloor).toBe("high");
    expect(safeModeCorrelationProposals[2]?.policySeverityFloor).toBe("critical");
    expect(safeModeCorrelationProposals[2]?.decision).toBe("link");
  });

  it("keeps communication a bilingual draft backed by all three reports", () => {
    expect(safeModeGateBCommunicationDraft.status).toBe("draft");
    expect(safeModeGateBCommunicationDraft.sourceReportIds).toEqual(
      goldenReports.slice(0, 3).map(({ report }) => report.id),
    );
    expect(safeModeGateBCommunicationDraft.english.length).toBeGreaterThan(40);
    expect(safeModeGateBCommunicationDraft.hindi).toMatch(/[\u0900-\u097F]/u);
  });
});

describe("evaluation corpus", () => {
  it("contains each scenario E01 through E30 exactly once", () => {
    const expected = Array.from({ length: 30 }, (_, index) => `E${String(index + 1).padStart(2, "0")}`);
    expect(evaluationScenarios.map(({ id }) => id)).toEqual(expected);
    expect(new Set(evaluationScenarios.map(({ id }) => id)).size).toBe(30);
  });

  it("keeps every scenario input structurally compatible with CreateReportInput", () => {
    evaluationScenarios.forEach(({ input }) => {
      expect(createReportInputFixtureSchema.safeParse(input).success).toBe(true);
    });
  });
});

