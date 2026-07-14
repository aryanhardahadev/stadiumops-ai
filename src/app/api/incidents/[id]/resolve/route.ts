import { NextResponse } from "next/server";
import { z } from "zod";
import { idSchema } from "@/domain/contracts";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError, parseJson } from "@/server/http";

const inputSchema = z.object({
  idempotencyKey: idSchema,
  operatorId: z.literal("demo-operator"),
  expectedIncidentVersion: z.number().int().nonnegative(),
  rationale: z.string().trim().min(3).max(500),
  supportingReportIds: z.array(idSchema).min(1),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = idSchema.parse((await context.params).id);
    const input = await parseJson(request, inputSchema);
    return NextResponse.json(await (await getStadiumOpsService()).resolveIncident(id, input));
  } catch (error) {
    return jsonError(error);
  }
}

