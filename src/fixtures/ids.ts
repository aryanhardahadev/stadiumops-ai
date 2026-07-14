const uuid = (suffix: string): string =>
  `00000000-0000-4000-8000-${suffix.padStart(12, "0")}`;

export const MATCHDAY_ID = uuid("1");

export const zoneIds = {
  gateA: uuid("101"),
  gateB: uuid("102"),
  gateBWestApproach: uuid("103"),
  gateC: uuid("104"),
  gateD: uuid("105"),
  northStand: uuid("106"),
  eastStand: uuid("107"),
  southStand: uuid("108"),
  westStand: uuid("109"),
  fanPlaza: uuid("110"),
  foodCourt1: uuid("111"),
  foodCourt2: uuid("112"),
  medicalPost1: uuid("113"),
  accessibilityDesk: uuid("114"),
  operationsControl: uuid("115"),
} as const;

export const reportIds = {
  gateB1: uuid("301"),
  gateB2: uuid("302"),
  gateB3: uuid("303"),
  gateB4: uuid("304"),
  backgroundFacility: uuid("311"),
  backgroundLost: uuid("312"),
  backgroundAccessibility: uuid("313"),
  backgroundQueue: uuid("314"),
} as const;

export const incidentIds = {
  gateB: uuid("401"),
  backgroundFacility: uuid("411"),
  backgroundLost: uuid("412"),
  backgroundAccessibility: uuid("413"),
  backgroundQueue: uuid("414"),
} as const;

export const playbookIds = {
  crowdIngress: uuid("501"),
  crowdQueue: uuid("502"),
  medicalRouting: uuid("503"),
  securityVerification: uuid("504"),
  accessibilityAssistance: uuid("505"),
  facilityContainment: uuid("506"),
  lostPerson: uuid("507"),
} as const;

export const teamIds = {
  westGateStewards: uuid("601"),
  accessibilityResponse: uuid("602"),
  securityWest: uuid("603"),
  concourseStewards: uuid("604"),
  venueServices: uuid("605"),
  medicalLead: uuid("606"),
  guestServices: uuid("607"),
} as const;

export const normalizedIntakeIds = {
  gateB1: uuid("701"),
  gateB2: uuid("702"),
  gateB3: uuid("703"),
  gateB4: uuid("704"),
} as const;

export const proposalIds = {
  gateB1: uuid("801"),
  gateB2: uuid("802"),
  gateB3: uuid("803"),
  gateB4: uuid("804"),
} as const;

export const operationIds = {
  normalizeGateB1: uuid("901"),
  correlateGateB1: uuid("902"),
  normalizeGateB2: uuid("903"),
  correlateGateB2: uuid("904"),
  normalizeGateB3: uuid("905"),
  correlateGateB3: uuid("906"),
  normalizeGateB4: uuid("907"),
  correlateGateB4: uuid("908"),
  communication: uuid("909"),
} as const;

export const communicationDraftIds = {
  gateB: uuid("1001"),
} as const;

export const idempotencyKeys = {
  gateB1: uuid("1101"),
  gateB2: uuid("1102"),
  gateB3: uuid("1103"),
  gateB4: uuid("1104"),
  reset: uuid("1199"),
} as const;

export const fixtureUuid = uuid;

