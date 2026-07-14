import type { Incident, IncidentCategory, NormalizedIntake, Report, Zone } from "./contracts";

const compatiblePairs = new Set([
  "accessibility:crowd",
  "crowd:accessibility",
  "crowd:security",
  "security:crowd",
  "accessibility:facilities",
  "facilities:accessibility",
]);

export interface CandidateIncident extends Incident {
  prefilterScore: number;
  prefilterFactors: string[];
  recurrenceCandidate: boolean;
}

export interface PrefilterContext {
  report: Report;
  intake: NormalizedIntake;
  incidents: Incident[];
  zones: Zone[];
  incidentSignals: ReadonlyMap<string, ReadonlySet<string>>;
  now?: Date;
}

function minutesBetween(left: string, right: string): number {
  return Math.abs(new Date(left).getTime() - new Date(right).getTime()) / 60_000;
}

function categoriesCompatible(left: IncidentCategory, right: IncidentCategory): boolean {
  return left === right || compatiblePairs.has(`${left}:${right}`);
}

export function prefilterCorrelationCandidates(context: PrefilterContext): CandidateIncident[] {
  const zone = context.zones.find((item) => item.id === context.intake.zoneId);
  if (!zone || (context.intake.zoneId === null && context.intake.normalizationConfidence < 0.7)) return [];

  return context.incidents
    .filter((incident) => incident.matchdayId === context.report.matchdayId)
    .map((incident): CandidateIncident | null => {
      const ageMinutes = minutesBetween(context.report.occurredAt, incident.updatedAt);
      const recurrenceCandidate = incident.status === "resolved" && ageMinutes <= 60;
      if (incident.status === "resolved" ? !recurrenceCandidate : ageMinutes > 30) return null;

      const exactZone = incident.zoneId === context.intake.zoneId;
      const adjacentZone = zone.adjacentZoneIds.includes(incident.zoneId);
      if (!exactZone && !adjacentZone) return null;
      if (!categoriesCompatible(context.intake.category, incident.category)) return null;

      let score = exactZone ? 0.4 : 0.2;
      const factors = [exactZone ? "same_zone" : "adjacent_zone"];
      if (context.intake.category === incident.category) {
        score += 0.25;
        factors.push("same_category");
      } else {
        score += 0.12;
        factors.push("compatible_category");
      }
      if (ageMinutes <= 5) score += 0.2;
      else if (ageMinutes <= 15) score += 0.12;
      else if (ageMinutes <= 30) score += 0.05;
      factors.push("time_proximity");

      const signals = context.incidentSignals.get(incident.id) ?? new Set<string>();
      if (context.intake.signals.some((signal) => signals.has(signal))) {
        score += 0.1;
        factors.push("shared_signal");
      }
      if (recurrenceCandidate) {
        score -= 0.1;
        factors.push("resolved_incident_recurrence");
      }
      return { ...incident, prefilterScore: score, prefilterFactors: factors, recurrenceCandidate };
    })
    .filter((candidate): candidate is CandidateIncident => candidate !== null && candidate.prefilterScore >= 0.35)
    .sort((left, right) => right.prefilterScore - left.prefilterScore || left.id.localeCompare(right.id))
    .slice(0, 3);
}
