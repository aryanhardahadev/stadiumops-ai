import { expect, test, type APIRequestContext } from "@playwright/test";

const post = async <T>(request: APIRequestContext, path: string, data: unknown): Promise<T> => {
  const response = await request.post(path, { data });
  const body = (await response.json()) as T;
  expect(response.status(), JSON.stringify(body)).toBeLessThan(300);
  return body;
};

test.describe.serial("Safe Mode API golden path", () => {
  test("prepares, correlates, assigns, communicates, and resolves through operator commands", async ({
    request,
  }) => {
    const prepared = await post<{
      matchdayId: string;
      incident: { id: string; version: number; linkedReportIds: string[]; severity: string };
      proposalId: string;
      playbookId: string;
      teamIds: string[];
      evidenceReportIds: string[];
      gateBZoneId: string;
      mode: { requestedMode: string; executedMode: string; schemaValid: boolean; fallbackReason?: string };
    }>(request, "/api/demo/prepare", { requestedMode: "safe" });

    expect(prepared.mode).toMatchObject({
      requestedMode: "safe",
      executedMode: "safe",
      schemaValid: true,
      fallbackReason: "safe_mode_selected",
    });
    expect(prepared.evidenceReportIds).toHaveLength(3);

    const correlated = await post<{
      affectedIncident: { id: string; version: number; severity: string; linkedReportIds: string[] };
      timelineEvents: Array<{ type: string; actorType: string }>;
    }>(request, `/api/correlation-proposals/${prepared.proposalId}/decision`, {
      idempotencyKey: crypto.randomUUID(),
      decision: "approve",
      operatorId: "demo-operator",
      operatorRationale: "Verified security evidence matches the active Gate B incident.",
    });

    expect(correlated.affectedIncident.id).toBe(prepared.incident.id);
    expect(correlated.affectedIncident.severity).toBe("critical");
    expect(correlated.affectedIncident.linkedReportIds).toHaveLength(3);
    expect(correlated.timelineEvents.map(({ type }) => type)).toEqual([
      "correlation_approved",
      "severity_changed",
    ]);

    const action = await post<{
      incident: { version: number; activePlaybookId: string; assignedTeamIds: string[] };
      timelineEvents: Array<{ type: string; actorType: string }>;
    }>(request, `/api/incidents/${prepared.incident.id}/actions/approve`, {
      idempotencyKey: crypto.randomUUID(),
      operatorId: "demo-operator",
      expectedIncidentVersion: correlated.affectedIncident.version,
      playbookId: prepared.playbookId,
      teamIds: prepared.teamIds,
      operatorRationale: "Apply the approved Gate B playbook with accessibility protection.",
    });

    expect(action.incident.activePlaybookId).toBe(prepared.playbookId);
    expect(action.incident.assignedTeamIds).toEqual(prepared.teamIds);
    expect(action.timelineEvents.every(({ actorType }) => actorType === "operator")).toBe(true);

    const drafted = await post<{
      draft: {
        id: string;
        status: string;
        english: string;
        hindi: string;
        sourceReportIds: string[];
        mode: { executedMode: string; fallbackReason?: string; schemaValid: boolean };
      };
    }>(request, `/api/incidents/${prepared.incident.id}/communications/draft`, {
      idempotencyKey: crypto.randomUUID(),
      requestedMode: "safe",
    });

    expect(drafted.draft.status).toBe("draft");
    expect(drafted.draft.mode).toMatchObject({
      executedMode: "safe",
      fallbackReason: "safe_mode_selected",
      schemaValid: true,
    });
    expect(drafted.draft.sourceReportIds).toHaveLength(3);
    expect(drafted.draft.english).not.toBe("");
    expect(drafted.draft.hindi).not.toBe("");

    const communication = await post<{
      draft: { status: string };
      timelineEvent: { type: string; actorType: string };
    }>(request, `/api/communication-drafts/${drafted.draft.id}/decision`, {
      idempotencyKey: crypto.randomUUID(),
      operatorId: "demo-operator",
      decision: "approve",
      operatorRationale: "Both drafts follow the approved playbook.",
    });
    expect(communication.draft.status).toBe("approved");
    expect(communication.timelineEvent).toMatchObject({
      type: "communication_decided",
      actorType: "operator",
    });

    const improvement = await post<{
      report: { id: string };
      normalizedIntake: { signals: string[]; mode: { executedMode: string } };
      correlationProposal: { id: string };
    }>(request, "/api/reports", {
      idempotencyKey: crypto.randomUUID(),
      matchdayId: prepared.matchdayId,
      sourceType: "security",
      verificationState: "verified",
      message: "Gate B approach is clearing and movement is returning to normal under staff direction.",
      reportedZoneId: prepared.gateBZoneId,
      requestedMode: "safe",
    });
    expect(improvement.normalizedIntake.signals).toContain("conditions_improving");
    expect(improvement.normalizedIntake.mode.executedMode).toBe("safe");

    const linked = await post<{
      affectedIncident: { version: number; linkedReportIds: string[] };
    }>(request, `/api/correlation-proposals/${improvement.correlationProposal.id}/decision`, {
      idempotencyKey: crypto.randomUUID(),
      decision: "approve",
      operatorId: "demo-operator",
      operatorRationale: "Verified improvement evidence matches the active Gate B incident.",
    });
    expect(linked.affectedIncident.linkedReportIds).toContain(improvement.report.id);

    const resolved = await post<{
      incident: { status: string; resolvedAt: string; linkedReportIds: string[] };
      timelineEvent: { type: string; actorType: string; payload: { supportingReportIds: string[] } };
    }>(request, `/api/incidents/${prepared.incident.id}/resolve`, {
      idempotencyKey: crypto.randomUUID(),
      operatorId: "demo-operator",
      expectedIncidentVersion: linked.affectedIncident.version,
      rationale: "Verified improvement evidence supports closure after monitoring.",
      supportingReportIds: [improvement.report.id],
    });

    expect(resolved.incident.status).toBe("resolved");
    expect(resolved.incident.resolvedAt).toBeTruthy();
    expect(resolved.timelineEvent).toMatchObject({
      type: "incident_resolved",
      actorType: "operator",
      payload: { supportingReportIds: [improvement.report.id] },
    });
  });
});

