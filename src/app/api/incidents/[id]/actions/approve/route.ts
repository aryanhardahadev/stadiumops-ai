import { NextResponse } from "next/server";
import { approveActionInputSchema, idSchema } from "@/domain/contracts";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError, parseJson } from "@/server/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = idSchema.parse((await context.params).id);
    const input = await parseJson(request, approveActionInputSchema);
    return NextResponse.json(await (await getStadiumOpsService()).approveAction(id, input));
  } catch (error) {
    return jsonError(error);
  }
}

