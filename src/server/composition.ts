import "server-only";
import OpenAI from "openai";
import { FallbackIntelligence } from "@/ai/fallback-intelligence";
import { OpenAILiveAdapter } from "@/ai/openai-live";
import { SafeModeAdapter } from "@/ai/safe-mode";
import { getRepository } from "./sqlite-repository";
import { StadiumOpsService } from "./stadiumops-service";

let service: StadiumOpsService | undefined;

function liveDeadlineMs() {
  const configured = Number.parseInt(process.env.OPENAI_LIVE_DEADLINE_MS ?? "", 10);
  return Number.isFinite(configured) ? Math.min(30_000, Math.max(1_000, configured)) : 8_000;
}

export async function getStadiumOpsService() {
  if (!service) {
    const repository = await getRepository();
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    const model = process.env.OPENAI_MODEL?.trim() || "gpt-5.6-terra";
    const deadlineMs = liveDeadlineMs();
    const live = apiKey
      ? new OpenAILiveAdapter(new OpenAI({ apiKey, timeout: deadlineMs, maxRetries: 0 }), model)
      : undefined;
    const intelligence = new FallbackIntelligence(new SafeModeAdapter(), live, deadlineMs);
    service = new StadiumOpsService(repository, intelligence);
  }
  return service;
}
