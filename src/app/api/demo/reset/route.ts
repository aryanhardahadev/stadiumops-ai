import { NextResponse } from "next/server";
import { z } from "zod";
import { idSchema } from "@/domain/contracts";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError, parseJson } from "@/server/http";

const inputSchema = z.object({ idempotencyKey: idSchema, seed: z.literal("golden-gate-b-v1") });

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production" && process.env.STADIUMOPS_DEMO_MODE !== "true") {
      return NextResponse.json({ error: { code: "DEMO_DISABLED", message: "Demo reset is disabled." } }, { status: 404 });
    }
    const input = await parseJson(request, inputSchema);
    return NextResponse.json(await (await getStadiumOpsService()).reset(input.idempotencyKey));
  } catch (error) {
    return jsonError(error);
  }
}
