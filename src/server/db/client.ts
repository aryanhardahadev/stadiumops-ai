import "server-only";
import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

const DDL = `
CREATE TABLE IF NOT EXISTS matchdays (id TEXT PRIMARY KEY, name TEXT NOT NULL, venue_name TEXT NOT NULL, timezone TEXT NOT NULL, starts_at TEXT NOT NULL, seed_version TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS zones (id TEXT PRIMARY KEY, matchday_id TEXT NOT NULL REFERENCES matchdays(id) ON DELETE CASCADE, code TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, schematic_x INTEGER NOT NULL, schematic_y INTEGER NOT NULL, adjacent_zone_ids_json TEXT NOT NULL, active INTEGER NOT NULL, UNIQUE(matchday_id, code));
CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, matchday_id TEXT NOT NULL REFERENCES matchdays(id) ON DELETE CASCADE, code TEXT NOT NULL, label TEXT NOT NULL, team_type TEXT NOT NULL, active INTEGER NOT NULL, UNIQUE(matchday_id, code));
CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, matchday_id TEXT NOT NULL REFERENCES matchdays(id) ON DELETE CASCADE, idempotency_key TEXT NOT NULL UNIQUE, source_type TEXT NOT NULL, verification_state TEXT NOT NULL, message TEXT NOT NULL, reported_zone_id TEXT REFERENCES zones(id), occurred_at TEXT NOT NULL, received_at TEXT NOT NULL, content_fingerprint TEXT NOT NULL, duplicate_of_report_id TEXT);
CREATE TABLE IF NOT EXISTS ai_operations (id TEXT PRIMARY KEY, operation_type TEXT NOT NULL, requested_mode TEXT NOT NULL, executed_mode TEXT NOT NULL, provider TEXT, model TEXT, latency_ms INTEGER NOT NULL, schema_valid INTEGER NOT NULL, fallback_reason TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS normalized_intakes (id TEXT PRIMARY KEY, report_id TEXT NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE, ai_operation_id TEXT NOT NULL UNIQUE REFERENCES ai_operations(id), category TEXT NOT NULL, zone_id TEXT REFERENCES zones(id), language TEXT NOT NULL, summary TEXT NOT NULL, signals_json TEXT NOT NULL, stated_urgency TEXT NOT NULL, normalization_confidence REAL NOT NULL CHECK(normalization_confidence BETWEEN 0 AND 1), safety_flags_json TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS playbooks (id TEXT PRIMARY KEY, code TEXT NOT NULL, title TEXT NOT NULL, allowed_categories_json TEXT NOT NULL, minimum_severity TEXT NOT NULL, version INTEGER NOT NULL, communication_guidance TEXT NOT NULL, active INTEGER NOT NULL, created_at TEXT NOT NULL, UNIQUE(code, version));
CREATE TABLE IF NOT EXISTS playbook_steps (id TEXT PRIMARY KEY, playbook_id TEXT NOT NULL REFERENCES playbooks(id) ON DELETE CASCADE, sequence INTEGER NOT NULL, instruction TEXT NOT NULL, responsible_team_type TEXT NOT NULL, UNIQUE(playbook_id, sequence));
CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY, matchday_id TEXT NOT NULL REFERENCES matchdays(id) ON DELETE CASCADE, title TEXT NOT NULL, category TEXT NOT NULL, zone_id TEXT NOT NULL REFERENCES zones(id), severity TEXT NOT NULL, policy_severity_floor TEXT NOT NULL, status TEXT NOT NULL, latest_summary TEXT NOT NULL, requires_human_confirmation INTEGER NOT NULL, active_playbook_id TEXT REFERENCES playbooks(id), version INTEGER NOT NULL, opened_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT);
CREATE TABLE IF NOT EXISTS correlation_proposals (id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES reports(id), normalized_intake_id TEXT NOT NULL REFERENCES normalized_intakes(id), ai_operation_id TEXT NOT NULL REFERENCES ai_operations(id), decision TEXT NOT NULL, candidate_incident_id TEXT REFERENCES incidents(id), candidate_ids_json TEXT NOT NULL, confidence REAL NOT NULL, matched_factors_json TEXT NOT NULL, contradictions_json TEXT NOT NULL, proposed_severity TEXT NOT NULL, policy_severity_floor TEXT NOT NULL, status TEXT NOT NULL, decided_by TEXT, decided_at TEXT, operator_rationale TEXT, override_json TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS incident_report_links (id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, report_id TEXT NOT NULL REFERENCES reports(id), proposal_id TEXT REFERENCES correlation_proposals(id), linked_by TEXT NOT NULL, linked_at TEXT NOT NULL, unlinked_by TEXT, unlinked_at TEXT, unlink_rationale TEXT);
CREATE TABLE IF NOT EXISTS incident_team_assignments (id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, team_id TEXT NOT NULL REFERENCES teams(id), assigned_by TEXT NOT NULL, assigned_at TEXT NOT NULL, released_at TEXT);
CREATE TABLE IF NOT EXISTS communication_drafts (id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, playbook_id TEXT NOT NULL REFERENCES playbooks(id), ai_operation_id TEXT NOT NULL REFERENCES ai_operations(id), english TEXT NOT NULL, hindi TEXT NOT NULL, source_report_ids_json TEXT NOT NULL, status TEXT NOT NULL, edited_english TEXT, edited_hindi TEXT, decided_by TEXT, decided_at TEXT, operator_rationale TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS timeline_events (id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, sequence INTEGER NOT NULL, schema_version INTEGER NOT NULL, type TEXT NOT NULL, actor_type TEXT NOT NULL, actor_id TEXT NOT NULL, payload_json TEXT NOT NULL, idempotency_key TEXT NOT NULL, occurred_at TEXT NOT NULL, UNIQUE(incident_id, sequence), UNIQUE(incident_id, idempotency_key));
CREATE TABLE IF NOT EXISTS command_receipts (idempotency_key TEXT PRIMARY KEY, command_type TEXT NOT NULL, request_fingerprint TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL);
`;

const globalDatabase = globalThis as typeof globalThis & {
  __stadiumOpsSqlite?: Database.Database;
  __stadiumOpsDrizzle?: ReturnType<typeof drizzle<typeof schema>>;
};

export function getDatabase() {
  if (!globalDatabase.__stadiumOpsSqlite || !globalDatabase.__stadiumOpsDrizzle) {
    const configured = process.env.DATABASE_URL ?? "./data/stadiumops.db";
    const dataDirectory = join(process.cwd(), "data");
    const filename = configured === ":memory:" ? configured : join(dataDirectory, basename(configured));
    if (filename !== ":memory:") mkdirSync(dataDirectory, { recursive: true });
    const sqlite = new Database(filename);
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("journal_mode = WAL");
    sqlite.exec(DDL);
    globalDatabase.__stadiumOpsSqlite = sqlite;
    globalDatabase.__stadiumOpsDrizzle = drizzle(sqlite, { schema });
  }
  return { sqlite: globalDatabase.__stadiumOpsSqlite, db: globalDatabase.__stadiumOpsDrizzle };
}
