import type { Matchday, Playbook, Team, Zone } from "@/domain/contracts";

export const DEMO_IDS = {
  matchday: "00000000-0000-4000-8000-000000000001",
  gateB: "00000000-0000-4000-8000-000000000102",
  gateBApproach: "00000000-0000-4000-8000-000000000103",
  northStand: "00000000-0000-4000-8000-000000000104",
  crowdTeam: "00000000-0000-4000-8000-000000000201",
  accessibilityTeam: "00000000-0000-4000-8000-000000000202",
  securityTeam: "00000000-0000-4000-8000-000000000203",
  crowdPlaybook: "00000000-0000-4000-8000-000000000301",
} as const;

export const demoMatchday: Matchday = {
  id: DEMO_IDS.matchday,
  name: "2026 International Cup Semifinal",
  venueName: "Northbank Stadium",
  timezone: "Asia/Kolkata",
  startsAt: "2026-07-14T14:30:00.000Z",
  seedVersion: "golden-gate-b-v1",
};

export const demoZones: Zone[] = [
  { id: DEMO_IDS.gateB, matchdayId: DEMO_IDS.matchday, code: "GATE_B", label: "Gate B", kind: "gate", schematicX: 50, schematicY: 82, adjacentZoneIds: [DEMO_IDS.gateBApproach], active: true },
  { id: DEMO_IDS.gateBApproach, matchdayId: DEMO_IDS.matchday, code: "GATE_B_APPROACH", label: "Gate B approach", kind: "approach", schematicX: 50, schematicY: 94, adjacentZoneIds: [DEMO_IDS.gateB], active: true },
  { id: DEMO_IDS.northStand, matchdayId: DEMO_IDS.matchday, code: "NORTH_STAND", label: "North Stand", kind: "stand", schematicX: 50, schematicY: 18, adjacentZoneIds: [], active: true },
];

export const demoTeams: Team[] = [
  { id: DEMO_IDS.crowdTeam, matchdayId: DEMO_IDS.matchday, code: "CROWD_CONTROL", label: "Crowd Control Team", teamType: "crowd_control", active: true },
  { id: DEMO_IDS.accessibilityTeam, matchdayId: DEMO_IDS.matchday, code: "ACCESS_SUPPORT", label: "Accessibility Support", teamType: "accessibility", active: true },
  { id: DEMO_IDS.securityTeam, matchdayId: DEMO_IDS.matchday, code: "VENUE_SECURITY", label: "Venue Security", teamType: "security", active: true },
];

export const demoPlaybooks: Playbook[] = [{
  id: DEMO_IDS.crowdPlaybook,
  code: "CROWD_ACCESS_ROUTE_V1",
  title: "Crowd pressure with protected access route",
  allowedCategories: ["crowd", "accessibility"],
  minimumSeverity: "high",
  version: 1,
  operationalSteps: [
    { id: "00000000-0000-4000-8000-000000000311", sequence: 1, instruction: "Confirm conditions through the assigned venue team.", responsibleTeamType: "crowd_control" },
    { id: "00000000-0000-4000-8000-000000000312", sequence: 2, instruction: "Keep the designated accessibility route unobstructed.", responsibleTeamType: "accessibility" },
    { id: "00000000-0000-4000-8000-000000000313", sequence: 3, instruction: "Use approved venue messaging after operator review.", responsibleTeamType: "crowd_control" },
  ],
  communicationGuidance: "Use calm, factual language. Direct attendees to follow venue staff and keep protected routes clear.",
  active: true,
}];
