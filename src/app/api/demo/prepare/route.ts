import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError, parseJson } from "@/server/http";
import { DEMO_IDS } from "@/server/seed";

const inputSchema = z.object({ requestedMode: z.enum(["live", "safe"]) });

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production" && process.env.STADIUMOPS_DEMO_MODE !== "true") {
      return NextResponse.json({ error: { code: "DEMO_DISABLED", message: "Demo preparation is disabled." } }, { status: 404 });
    }

    const { requestedMode } = await parseJson(request, inputSchema);
    const service = await getStadiumOpsService();
    await service.reset(randomUUID());

    const createReport = (message: string, sourceType: "fan" | "volunteer" | "security", verificationState: "verified" | "unverified") =>
      service.createReport({
        idempotencyKey: randomUUID(),
        matchdayId: DEMO_IDS.matchday,
        sourceType,
        verificationState,
        message,
        reportedZoneId: DEMO_IDS.gateB,
        requestedMode,
      });

    const first = await createReport(
      "Gate B entry is barely moving and the crowd is getting tight near the turnstiles.",
      "fan",
      "unverified",
    );
    const firstDecision = await service.decideCorrelation(first.correlationProposal.id, {
      idempotencyKey: randomUUID(),
      decision: "approve",
      operatorId: "demo-operator",
      operatorRationale: "Open an incident while preserving the unverified source state.",
    });
    if (!firstDecision.affectedIncident) throw new Error("Golden incident preparation failed.");

    const second = await createReport(
      "People are pushing near Gate B and the wheelchair lane is blocked by the queue.",
      "volunteer",
      "verified",
    );
    const secondDecision = await service.decideCorrelation(second.correlationProposal.id, {
      idempotencyKey: randomUUID(),
      decision: "approve",
      operatorId: "demo-operator",
      operatorRationale: "Verified operational evidence matches the active Gate B incident.",
    });
    if (!secondDecision.affectedIncident) throw new Error("Golden incident correlation failed.");

    const third = await createReport(
      "Approach B stress is rising. Movement has slowed from the outer checkpoint to the accessibility lane.",
      "security",
      "verified",
    );

    return NextResponse.json({
      matchdayId: DEMO_IDS.matchday,
      gateBZoneId: DEMO_IDS.gateB,
      incident: secondDecision.affectedIncident,
      proposalId: third.correlationProposal.id,
      playbookId: DEMO_IDS.crowdPlaybook,
      teamIds: [DEMO_IDS.crowdTeam, DEMO_IDS.accessibilityTeam],
      evidenceReportIds: [first.report.id, second.report.id, third.report.id],
      mode: third.correlationProposal.mode,
    });
  } catch (error) {
    return jsonError(error);
  }
}

