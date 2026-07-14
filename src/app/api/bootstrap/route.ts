import { NextResponse } from "next/server";
import { idSchema } from "@/domain/contracts";
import { getStadiumOpsService } from "@/server/composition";
import { jsonError } from "@/server/http";
import { DEMO_IDS } from "@/server/seed";

export async function GET(request: Request) {
  try {
    const matchdayId = idSchema.parse(new URL(request.url).searchParams.get("matchdayId") ?? DEMO_IDS.matchday);
    return NextResponse.json(await (await getStadiumOpsService()).getBootstrap(matchdayId));
  } catch (error) {
    return jsonError(error);
  }
}

