import type { Incident, IncidentCategory, NormalizedIntake, Playbook, Report, Severity, SignalCode } from "./contracts";
import { policyBlocked } from "./errors";

const severityRank: Record<Severity, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const rankSeverity: Severity[] = ["low", "medium", "high", "critical"];

export function maxSeverity(...values: Severity[]): Severity {
  return rankSeverity[Math.max(...values.map((value) => severityRank[value]))] ?? "low";
}

export function computeSafetyFloor(
  evidence: Array<{ report: Report; intake: NormalizedIntake }>,
): Severity {
  // Duplicate submissions remain immutable evidence, but they are not an
  // independent observation and must not corroborate or escalate themselves.
  const independentEvidence = evidence.filter(({ report }) => !report.duplicateOfReportId);
  const allSignals = new Set<SignalCode>(independentEvidence.flatMap(({ intake }) => intake.signals));
  let floor: Severity = "low";

  if (allSignals.has("pushing")) floor = maxSeverity(floor, "high");
  if (allSignals.has("crowding") && allSignals.has("accessibility_route_blocked")) {
    floor = maxSeverity(floor, "high");
  }
  if (allSignals.has("person_collapsed")) floor = "critical";

  const corroboratingReports = independentEvidence.filter(({ intake }) =>
    intake.signals.some((signal) => signal === "pushing" || signal === "accessibility_route_blocked"),
  );
  const hasVerifiedOperationalSource = corroboratingReports.some(
    ({ report }) => report.verificationState === "verified" && report.sourceType !== "fan",
  );
  if (
    allSignals.has("pushing") &&
    allSignals.has("accessibility_route_blocked") &&
    allSignals.has("rising_operational_stress") &&
    independentEvidence.length >= 3 &&
    hasVerifiedOperationalSource
  ) {
    floor = "critical";
  }
  return floor;
}

export function requiresHumanConfirmation(category: IncidentCategory): boolean {
  void category;
  return true;
}

export function assertPlaybookAllowed(incident: Incident, playbook: Playbook): void {
  if (!playbook.active) throw policyBlocked("The selected playbook is inactive.");
  if (!playbook.allowedCategories.includes(incident.category)) {
    throw policyBlocked("The selected playbook is not approved for this incident category.");
  }
  if (severityRank[incident.severity] < severityRank[playbook.minimumSeverity]) {
    throw policyBlocked("The selected playbook is not approved for this severity.");
  }
  if (playbook.operationalSteps.length === 0) {
    throw policyBlocked("An approved playbook must contain seeded operational steps.");
  }
}

export function assertSeverityDecreaseAllowed(
  current: Incident,
  requested: Severity,
  evidence: NormalizedIntake[],
): void {
  if (severityRank[requested] >= severityRank[current.severity]) return;
  if (severityRank[requested] < severityRank[current.policySeverityFloor]) {
    throw policyBlocked("Severity cannot be lowered below the deterministic safety floor.");
  }
  if (!evidence.some((intake) => intake.signals.includes("conditions_improving"))) {
    throw policyBlocked("A severity decrease requires newer linked improvement evidence.");
  }
}

export function operationalStressForSeverity(severity: Severity | undefined) {
  if (!severity) return "normal" as const;
  if (severity === "critical") return "critical" as const;
  if (severity === "high") return "high" as const;
  return "elevated" as const;
}
