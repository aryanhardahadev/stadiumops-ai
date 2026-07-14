import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { StadiumIntelligence } from "@/ai/intelligence";
import type {
  BootstrapSnapshot,
  CreateReportInput,
  Incident,
  Matchday,
  Report,
} from "@/domain/contracts";
import { safeModeFailed } from "@/domain/errors";
import type { CommandReceipt, StadiumOpsRepository } from "@/domain/repository";

vi.mock("server-only", () => ({}));

import { StadiumOpsService } from "@/server/stadiumops-service";

const matchday: Matchday = {
  id: randomUUID(),
  name: "Test matchday",
  venueName: "Test venue",
  timezone: "Asia/Kolkata",
  startsAt: "2026-07-14T18:00:00+05:30",
  seedVersion: "test-v1",
};

function failingNormalizeRepository() {
  const reports: Report[] = [];
  const receipts = new Map<string, CommandReceipt>();
  const repository: Partial<StadiumOpsRepository> = {
    transaction: async (work) => work(repository as StadiumOpsRepository),
    getCommandReceipt: async (key) => receipts.get(key) ?? null,
    saveCommandReceipt: async (receipt) => {
      receipts.set(receipt.idempotencyKey, receipt);
    },
    getMatchday: async (id) => (id === matchday.id ? matchday : null),
    findPossibleDuplicateReports: async () => [],
    insertReport: async (report) => {
      reports.push(report);
    },
  };
  return { repository: repository as StadiumOpsRepository, reports, receipts };
}

describe("create-report evidence and failure idempotency", () => {
  it("preserves one report and replays a typed failure when both analysis modes fail", async () => {
    const { repository, reports, receipts } = failingNormalizeRepository();
    const intelligence: StadiumIntelligence = {
      normalize: vi.fn().mockRejectedValue(safeModeFailed("Both adapters failed.")),
      correlate: vi.fn(),
      draftCommunication: vi.fn(),
    };
    const service = new StadiumOpsService(repository, intelligence);
    const input: CreateReportInput = {
      idempotencyKey: randomUUID(),
      matchdayId: matchday.id,
      sourceType: "venue_staff",
      verificationState: "verified",
      message: "Gate B scanner screen is blank.",
      requestedMode: "live",
    };

    await expect(service.createReport(input)).rejects.toMatchObject({
      code: "SAFE_MODE_FAILED",
      status: 503,
      retryable: true,
    });
    await expect(service.createReport(input)).rejects.toMatchObject({
      code: "SAFE_MODE_FAILED",
      status: 503,
      retryable: true,
    });

    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      matchdayId: matchday.id,
      message: input.message,
      sourceType: input.sourceType,
    });
    expect(receipts.get(input.idempotencyKey)?.response).toMatchObject({
      failure: "SAFE_MODE_FAILED",
      report: { id: reports[0]?.id },
    });
    expect(intelligence.normalize).toHaveBeenCalledTimes(1);
  });
});

describe("resolved incident lifecycle guards", () => {
  it("blocks action approval before playbook or team lookup", async () => {
    const incident: Incident = {
      id: randomUUID(),
      matchdayId: matchday.id,
      title: "Resolved Gate B incident",
      category: "facilities",
      zoneId: randomUUID(),
      severity: "medium",
      policySeverityFloor: "medium",
      status: "resolved",
      linkedReportIds: [randomUUID()],
      activePlaybookId: null,
      assignedTeamIds: [],
      latestSummary: "Scanner service restored.",
      requiresHumanConfirmation: true,
      version: 3,
      openedAt: "2026-07-14T17:20:00+05:30",
      updatedAt: "2026-07-14T17:50:00+05:30",
      resolvedAt: "2026-07-14T17:50:00+05:30",
    };
    const receipts = new Map<string, CommandReceipt>();
    const listActivePlaybooks = vi.fn();
    const repository: Partial<StadiumOpsRepository> = {
      transaction: async (work) => work(repository as StadiumOpsRepository),
      getCommandReceipt: async (key) => receipts.get(key) ?? null,
      saveCommandReceipt: async (receipt) => {
        receipts.set(receipt.idempotencyKey, receipt);
      },
      getIncident: async (id) => (id === incident.id ? incident : null),
      listActivePlaybooks,
    };
    const service = new StadiumOpsService(
      repository as StadiumOpsRepository,
      {} as StadiumIntelligence,
    );

    await expect(
      service.approveAction(incident.id, {
        idempotencyKey: randomUUID(),
        operatorId: "demo-operator",
        expectedIncidentVersion: incident.version,
        playbookId: randomUUID(),
        teamIds: [randomUUID()],
        operatorRationale: "Operator reviewed the response.",
      }),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      status: 400,
    });
    expect(listActivePlaybooks).not.toHaveBeenCalled();
  });
});

describe("bootstrap untriaged evidence contract", () => {
  it("allows a preserved report with no normalized intake or proposal", () => {
    const report: Report = {
      id: randomUUID(),
      matchdayId: matchday.id,
      sourceType: "venue_staff",
      verificationState: "verified",
      message: "Gate B scanner screen is blank.",
      occurredAt: "2026-07-14T17:40:00+05:30",
      receivedAt: "2026-07-14T17:40:01+05:30",
      contentFingerprint: "scanner-test",
    };
    const snapshot: BootstrapSnapshot = {
      matchday,
      zones: [],
      teams: [],
      incidents: [],
      untriagedReports: [{ report }],
      pendingProposals: [],
      runtime: { defaultMode: "safe", liveAvailable: false },
    };

    expect(snapshot.untriagedReports[0]).toEqual({ report });
    expect(snapshot.untriagedReports[0]?.normalizedIntake).toBeUndefined();
  });
});
