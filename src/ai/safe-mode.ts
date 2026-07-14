import {
  communicationOutputSchema,
  correlationOutputSchema,
  normalizedIntakeCoreSchema,
  type CommunicationDraft,
  type CorrelationOutput,
  type Incident,
  type IncidentCategory,
  type NormalizedIntakeCore,
  type Playbook,
  type Report,
  type SignalCode,
} from "@/domain/contracts";
import type { CandidateIncident } from "@/domain/candidate-prefilter";
import type { RawIntelligenceAdapter } from "./intelligence";

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function hasNonNegatedImprovement(text: string) {
  const normalizedContractions = text.replace(
    /\b(?:isn['’]?t|aren['’]?t|wasn['’]?t|weren['’]?t|hasn['’]?t|haven['’]?t|hadn['’]?t|doesn['’]?t|don['’]?t|didn['’]?t|can['’]?t|cannot)\b/gu,
    "not",
  );
  const withoutNegatedImprovement = normalizedContractions.replace(
    /\b(?:not|never|no longer)\s+(?:(?:yet|currently|fully|actually|really)\s+)*(?:at all\s+)?(?:improving|clearing|moving normally|under control)\b/gu,
    "",
  );
  return includesAny(withoutNegatedImprovement, ["improving", "clearing", "moving normally", "under control"]);
}

function extractSignals(text: string): SignalCode[] {
  const signals = new Set<SignalCode>();
  if (includesAny(text, ["crowd", "bheed", "packed", "congested"])) signals.add("crowding");
  if (includesAny(text, ["slow", "stuck", "not moving"])) signals.add("slow_movement");
  if (includesAny(text, ["push", "dhakka"])) signals.add("pushing");
  if (includesAny(text, ["accessibility lane", "wheelchair lane", "accessible route", "ramp blocked"])) signals.add("accessibility_route_blocked");
  if (includesAny(text, ["queue", "line blocking", "spillback"])) signals.add("queue_spillback");
  if (includesAny(text, ["rising", "building up", "increasing pressure"])) signals.add("rising_operational_stress");
  if (includesAny(text, ["fight", "arguing", "conflict"])) signals.add("physical_conflict");
  if (includesAny(text, ["medical", "fainted", "unwell", "injured"])) signals.add("medical_distress_observed");
  if (includesAny(text, ["collapsed", "unresponsive"])) signals.add("person_collapsed");
  if (includesAny(text, ["spill", "broken", "hazard", "blocked stairs"])) signals.add("facility_hazard");
  if (includesAny(text, ["ticket scanner", "scanner screen", "screen is blank", "equipment outage", "equipment failure", "equipment offline", "not working"])) signals.add("facility_hazard");
  if (includesAny(text, ["missing", "lost child", "separated from"])) signals.add("person_reported_missing");
  if (hasNonNegatedImprovement(text)) signals.add("conditions_improving");
  return [...signals];
}

function categoryFor(signals: SignalCode[]): IncidentCategory {
  if (signals.includes("person_collapsed") || signals.includes("medical_distress_observed")) return "medical";
  if (signals.includes("person_reported_missing")) return "lost_person";
  if (signals.includes("physical_conflict")) return "security";
  if (signals.includes("accessibility_route_blocked")) return "accessibility";
  if (signals.includes("facility_hazard")) return "facilities";
  return "crowd";
}

export class SafeModeAdapter implements RawIntelligenceAdapter {
  readonly kind = "safe" as const;

  async normalize(report: Report): Promise<NormalizedIntakeCore> {
    const lower = report.message.toLocaleLowerCase();
    const signals = extractSignals(lower);
    const language = /[\u0900-\u097f]/u.test(report.message)
      ? "hi"
      : includesAny(lower, ["bheed", "dhakka", "kripya", "hai", "ke paas"])
        ? "hinglish"
        : "en";
    return normalizedIntakeCoreSchema.parse({
      category: categoryFor(signals),
      zoneId: report.reportedZoneId ?? null,
      language,
      summary: report.message.slice(0, 280),
      signals,
      statedUrgency: signals.includes("person_collapsed") || signals.includes("pushing") ? "immediate" : "unspecified",
      normalizationConfidence: report.reportedZoneId ? 0.92 : 0.62,
      safetyFlags: [
        ...(report.reportedZoneId ? [] : (["requires_location_review"] as const)),
        ...(["crowd", "security", "medical", "accessibility"].includes(categoryFor(signals))
          ? (["high_risk_category"] as const)
          : []),
        ...(report.duplicateOfReportId ? (["possible_duplicate"] as const) : []),
      ],
    });
  }

  async correlate(
    report: Report,
    intake: NormalizedIntakeCore,
    candidates: CandidateIncident[],
  ): Promise<CorrelationOutput> {
    const candidate = candidates[0];
    if (!candidate) {
      return correlationOutputSchema.parse({
        decision: intake.zoneId && intake.normalizationConfidence >= 0.7 ? "create" : "needs_review",
        candidateIncidentId: null,
        confidence: intake.zoneId ? 0.8 : 0.45,
        matchedFactors: [],
        contradictions: intake.zoneId ? [] : [{ code: "conflicting_zone", label: "Location requires operator review", reportIds: [report.id] }],
        proposedSeverity: intake.signals.includes("pushing") ? "high" : "medium",
      });
    }
    return correlationOutputSchema.parse({
      decision: candidate.prefilterScore >= 0.65 ? "link" : "needs_review",
      candidateIncidentId: candidate.prefilterScore >= 0.65 ? candidate.id : null,
      confidence: Math.min(0.96, candidate.prefilterScore),
      matchedFactors: candidate.prefilterFactors.map((factor) => ({
        code: factor,
        label: factor.replaceAll("_", " "),
        reportIds: [report.id],
      })),
      contradictions: [],
      proposedSeverity: intake.signals.includes("pushing") ? "high" : candidate.severity,
    });
  }

  async draftCommunication(
    incident: Incident,
    reports: Report[],
    playbook: Playbook,
  ): Promise<Pick<CommunicationDraft, "english" | "hindi">> {
    void reports;
    return communicationOutputSchema.parse({
      english: "Operational teams are responding in the affected venue area. Please follow venue staff directions and keep marked access routes clear.",
      hindi: "प्रभावित स्टेडियम क्षेत्र में संचालन टीमें कार्रवाई कर रही हैं। कृपया स्टेडियम कर्मचारियों के निर्देशों का पालन करें और चिह्नित पहुंच मार्ग खुले रखें।",
      playbook: playbook.code,
    });
  }
}
