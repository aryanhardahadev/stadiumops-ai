import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { StadiumIntelligence } from "@/ai/intelligence";
import type {
  CommunicationDraft,
  DecideCommunicationInput,
  Incident,
  TimelineEvent,
} from "@/domain/contracts";
import type { CommandReceipt, StadiumOpsRepository } from "@/domain/repository";

vi.mock("server-only", () => ({}));

import { StadiumOpsService } from "@/server/stadiumops-service";

const incidentId = randomUUID();

const incident: Incident = {
  id: incidentId,
  matchdayId: randomUUID(),
  title: "Gate B approach congestion",
  category: "crowd",
  zoneId: randomUUID(),
  severity: "high",
  policySeverityFloor: "high",
  status: "active",
  linkedReportIds: [randomUUID()],
  activePlaybookId: randomUUID(),
  assignedTeamIds: [randomUUID()],
  latestSummary: "Gate B movement requires operator review.",
  requiresHumanConfirmation: true,
  version: 2,
  openedAt: "2026-07-14T17:40:00+05:30",
  updatedAt: "2026-07-14T17:43:00+05:30",
  resolvedAt: null,
};

function draft(id: string): CommunicationDraft {
  return {
    id,
    incidentId,
    playbookId: incident.activePlaybookId!,
    english: "Please follow venue staff directions.",
    hindi: "Kripya venue staff ke nirdeshon ka palan karein.",
    sourceReportIds: incident.linkedReportIds,
    mode: {
      requestedMode: "safe",
      executedMode: "safe",
      latencyMs: 1,
      schemaValid: true,
      operationId: randomUUID(),
      fallbackReason: "safe_mode_selected",
    },
    status: "draft",
    createdAt: "2026-07-14T17:44:00+05:30",
  };
}

function repositoryForDrafts(drafts: Map<string, CommunicationDraft>): StadiumOpsRepository {
  const receipts = new Map<string, CommandReceipt>();
  const timeline: TimelineEvent[] = [];

  const repository: Partial<StadiumOpsRepository> = {
    transaction: async (work) => work(repository as StadiumOpsRepository),
    getCommandReceipt: async (key) => receipts.get(key) ?? null,
    saveCommandReceipt: async (receipt) => {
      receipts.set(receipt.idempotencyKey, receipt);
    },
    getCommunicationDraft: async (id) => drafts.get(id) ?? null,
    getIncident: async (id) => (id === incidentId ? incident : null),
    setCommunicationDecision: async () => undefined,
    listTimelineEvents: async () => timeline,
    appendTimelineEvents: async (events) => {
      timeline.push(...events);
    },
  };

  return repository as StadiumOpsRepository;
}

describe("command idempotency resource identity", () => {
  it("rejects reuse of one communication-decision key for a different draft", async () => {
    const firstDraftId = randomUUID();
    const secondDraftId = randomUUID();
    const repository = repositoryForDrafts(
      new Map([
        [firstDraftId, draft(firstDraftId)],
        [secondDraftId, draft(secondDraftId)],
      ]),
    );
    const service = new StadiumOpsService(repository, {} as StadiumIntelligence);
    const input: DecideCommunicationInput = {
      idempotencyKey: randomUUID(),
      operatorId: "demo-operator",
      decision: "approve",
      operatorRationale: "The bilingual draft follows the approved playbook.",
    };

    await expect(service.decideCommunication(firstDraftId, input)).resolves.toMatchObject({
      draft: { id: firstDraftId, status: "approved" },
    });
    await expect(service.decideCommunication(secondDraftId, input)).rejects.toMatchObject({
      code: "CONFLICT",
      status: 409,
    });
  });
});

