import { afterEach, describe, expect, it, vi } from "vitest";
import { apiErrorSchema, createReportInputSchema } from "@/domain/contracts";
import { DEMO_IDS } from "@/server/seed";
import { fixtureUuid } from "@/fixtures";

const mocks = vi.hoisted(() => {
  const service = {
    getBootstrap: vi.fn(),
    createReport: vi.fn(),
    decideCorrelation: vi.fn(),
    approveAction: vi.fn(),
    draftCommunication: vi.fn(),
    decideCommunication: vi.fn(),
    resolveIncident: vi.fn(),
    reset: vi.fn(),
  };
  return { service, getStadiumOpsService: vi.fn(async () => service) };
});

vi.mock("@/server/composition", () => ({
  getStadiumOpsService: mocks.getStadiumOpsService,
}));

import { GET as getBootstrap } from "@/app/api/bootstrap/route";
import { POST as postReport } from "@/app/api/reports/route";
import { POST as resetDemo } from "@/app/api/demo/reset/route";
import { POST as decideCorrelation } from "@/app/api/correlation-proposals/[id]/decision/route";
import { POST as approveAction } from "@/app/api/incidents/[id]/actions/approve/route";

const jsonRequest = (url: string, body: unknown) =>
  new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

afterEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/reports", () => {
  const input = createReportInputSchema.parse({
    idempotencyKey: fixtureUuid("4101"),
    matchdayId: DEMO_IDS.matchday,
    sourceType: "security",
    verificationState: "verified",
    message: "Gate B approach is moving slowly.",
    reportedZoneId: DEMO_IDS.gateB,
    occurredAt: "2026-07-14T17:43:00+05:30",
    requestedMode: "safe",
  });

  it("validates and forwards a Safe Mode report with a 201 response", async () => {
    const result = {
      report: { id: fixtureUuid("4111") },
      normalizedIntake: { id: fixtureUuid("4112") },
      correlationProposal: { id: fixtureUuid("4113"), status: "pending" },
    };
    mocks.service.createReport.mockResolvedValueOnce(result);

    const response = await postReport(jsonRequest("http://localhost/api/reports", input));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(result);
    expect(mocks.service.createReport).toHaveBeenCalledWith(input);
  });

  it("returns a typed 400 and never calls the service for invalid input", async () => {
    const response = await postReport(
      jsonRequest("http://localhost/api/reports", { message: "  " }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(apiErrorSchema.safeParse(body).success).toBe(true);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(mocks.service.createReport).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON with a typed 400 without invoking the service", async () => {
    const response = await postReport(
      new Request("http://localhost/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(apiErrorSchema.safeParse(body).success).toBe(true);
    expect(body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      retryable: false,
    });
    expect(JSON.stringify(body)).not.toMatch(/not-json|OPENAI_API_KEY|bearer/i);
    expect(mocks.service.createReport).not.toHaveBeenCalled();
  });

  it("rejects an oversized body with a typed 413 without invoking the service", async () => {
    const response = await postReport(
      new Request("http://localhost/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, message: "x".repeat(100_000) }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(413);
    expect(apiErrorSchema.safeParse(body).success).toBe(true);
    expect(body.error).toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
      retryable: false,
    });
    expect(mocks.service.createReport).not.toHaveBeenCalled();
  });
});

describe("GET /api/bootstrap", () => {
  it("uses the stable demo matchday when the query parameter is absent", async () => {
    const snapshot = { matchday: { id: DEMO_IDS.matchday }, incidents: [] };
    mocks.service.getBootstrap.mockResolvedValueOnce(snapshot);

    const response = await getBootstrap(new Request("http://localhost/api/bootstrap"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(snapshot);
    expect(mocks.service.getBootstrap).toHaveBeenCalledWith(DEMO_IDS.matchday);
  });

  it("rejects a malformed matchday ID before repository access", async () => {
    const response = await getBootstrap(
      new Request("http://localhost/api/bootstrap?matchdayId=not-a-uuid"),
    );
    expect(response.status).toBe(400);
    expect(mocks.service.getBootstrap).not.toHaveBeenCalled();
  });
});

describe("POST /api/demo/reset", () => {
  it("accepts only the documented seed and forwards a stable idempotency key", async () => {
    const input = {
      idempotencyKey: fixtureUuid("4201"),
      seed: "golden-gate-b-v1" as const,
    };
    const result = { matchdayId: DEMO_IDS.matchday, seedVersion: input.seed };
    mocks.service.reset.mockResolvedValueOnce(result);

    const response = await resetDemo(jsonRequest("http://localhost/api/demo/reset", input));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
    expect(mocks.service.reset).toHaveBeenCalledWith(input.idempotencyKey);
  });

  it("rejects an unknown seed without invoking reset", async () => {
    const response = await resetDemo(
      jsonRequest("http://localhost/api/demo/reset", {
        idempotencyKey: fixtureUuid("4202"),
        seed: "other-seed",
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.service.reset).not.toHaveBeenCalled();
  });
});

describe("operator command routes", () => {
  it("validates and forwards an explicit correlation approval", async () => {
    const proposalId = fixtureUuid("4301");
    const input = {
      idempotencyKey: fixtureUuid("4302"),
      decision: "approve" as const,
      operatorId: "demo-operator" as const,
      operatorRationale: "Verified evidence matches the active Gate B incident.",
    };
    mocks.service.decideCorrelation.mockResolvedValueOnce({
      proposal: { id: proposalId, status: "approved" },
      affectedIncident: { id: fixtureUuid("4303") },
      timelineEvents: [],
    });

    const response = await decideCorrelation(
      jsonRequest("http://localhost/api/correlation", input),
      { params: Promise.resolve({ id: proposalId }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.service.decideCorrelation).toHaveBeenCalledWith(proposalId, input);
  });

  it("rejects a client-supplied autonomous actor before command execution", async () => {
    const proposalId = fixtureUuid("4311");
    const response = await decideCorrelation(
      jsonRequest("http://localhost/api/correlation", {
        idempotencyKey: fixtureUuid("4312"),
        decision: "approve",
        operatorId: "ai",
        operatorRationale: "The model approved its own recommendation.",
      }),
      { params: Promise.resolve({ id: proposalId }) },
    );
    expect(response.status).toBe(400);
    expect(mocks.service.decideCorrelation).not.toHaveBeenCalled();
  });

  it("rejects action approval without a response team", async () => {
    const incidentId = fixtureUuid("4321");
    const response = await approveAction(
      jsonRequest("http://localhost/api/actions", {
        idempotencyKey: fixtureUuid("4322"),
        operatorId: "demo-operator",
        expectedIncidentVersion: 1,
        playbookId: DEMO_IDS.crowdPlaybook,
        teamIds: [],
        operatorRationale: "Approve without assigning any team.",
      }),
      { params: Promise.resolve({ id: incidentId }) },
    );
    expect(response.status).toBe(400);
    expect(mocks.service.approveAction).not.toHaveBeenCalled();
  });
});

describe("future command surface", () => {
  it.todo("tests merge and split routes when those documented endpoints ship");
  it.todo("tests reopen route when recurrence handling ships");
});
