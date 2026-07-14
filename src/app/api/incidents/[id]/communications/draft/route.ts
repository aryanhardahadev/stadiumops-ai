import { NextResponse } from "next/server";
import { z } from "zod";
import { idSchema } from "@/domain/contracts";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError, parseJson } from "@/server/http";

const inputSchema = z.object({ idempotencyKey: idSchema, requestedMode: z.enum(["live", "safe"]) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = idSchema.parse((await context.params).id);
    const input = await parseJson(request, inputSchema);
    return NextResponse.json(await (await getStadiumOpsService()).draftCommunication(id, input.requestedMode, input.idempotencyKey), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

