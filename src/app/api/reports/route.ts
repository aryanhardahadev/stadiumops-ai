import { NextResponse } from "next/server";
import { createReportInputSchema } from "@/domain/contracts";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError, parseJson } from "@/server/http";

export async function POST(request: Request) {
  try {
    const input = await parseJson(request, createReportInputSchema);
    return NextResponse.json(await (await getStadiumOpsService()).createReport(input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

