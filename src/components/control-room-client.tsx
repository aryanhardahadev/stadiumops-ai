"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ControlRoom } from "./control-room";
import type {
  CommunicationDraftViewModel,
  ControlRoomActions,
  ModeProvenance,
  RuntimeMode,
  SubmitReportResult,
} from "./control-room-view-model";

interface PreparedDemo {
  matchdayId: string;
  gateBZoneId: string;
  incident: { id: string; version: number; linkedReportIds: string[] };
  proposalId: string;
  playbookId: string;
  teamIds: string[];
  evidenceReportIds: string[];
  mode: ModeProvenance;
}

const preparedEvidenceLabels = ["R-106", "R-107", "R-108"] as const;

function presentEvidenceIds(ids: string[], context: PreparedDemo) {
  return Array.from(new Set(ids.map((id) => {
    const preparedIndex = context.evidenceReportIds.indexOf(id);
    return preparedIndex >= 0 ? preparedEvidenceLabels[preparedIndex] ?? id : id;
  })));
}

async function apiJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as T & { error?: { message?: string } };
  if (!response.ok) throw new Error(payload.error?.message || "The demo operation failed.");
  return payload;
}

export function ControlRoomClient() {
  const [mode, setMode] = useState<RuntimeMode>("safe");
  const [readiness, setReadiness] = useState<{ status: "loading" | "ready" | "error"; message: string }>({
    status: "loading",
    message: "Preparing the verified demo context…",
  });
  const modeRef = useRef<RuntimeMode>("safe");
  const prepared = useRef<PreparedDemo | null>(null);
  const incidentVersion = useRef(0);

  const prepareDemo = useCallback(async () => {
    setReadiness({ status: "loading", message: "Preparing the verified demo context…" });
    try {
      const context = await apiJson<PreparedDemo>("/api/demo/prepare", { requestedMode: modeRef.current });
      prepared.current = context;
      incidentVersion.current = context.incident.version;
      setReadiness({ status: "ready", message: "Demo context ready" });
    } catch (error) {
      prepared.current = null;
      setReadiness({
        status: "error",
        message: error instanceof Error ? error.message : "The demo context could not be prepared.",
      });
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void prepareDemo(), 0);
    return () => window.clearTimeout(timer);
  }, [prepareDemo]);

  const ensurePrepared = () => {
    if (!prepared.current) throw new Error("The demo context is not ready. Retry preparation before continuing.");
    return prepared.current;
  };

  const actions: ControlRoomActions = {
    onModeChange(nextMode) {
      setMode(nextMode);
      modeRef.current = nextMode;
    },
    async onSubmitReport(input) {
      const context = ensurePrepared();
      return apiJson<SubmitReportResult>("/api/reports", {
        ...input,
        reportedZoneId: input.reportedZoneId ? context.gateBZoneId : undefined,
        idempotencyKey: crypto.randomUUID(),
        matchdayId: context.matchdayId,
      });
    },
    async onDecideCorrelation(proposalId, decision, rationale) {
      const context = ensurePrepared();
      const actualProposalId = proposalId === "proposal-security-03" ? context.proposalId : proposalId;
      const result = await apiJson<{
        affectedIncident: { version: number; linkedReportIds: string[] } | null;
        timelineEvents: Array<{ id: string }>;
      }>(
        `/api/correlation-proposals/${actualProposalId}/decision`,
        {
          idempotencyKey: crypto.randomUUID(),
          decision,
          operatorId: "demo-operator",
          operatorRationale: rationale,
        },
      );
      if (result.affectedIncident) incidentVersion.current = result.affectedIncident.version;
      return {
        timelineEventIds: result.timelineEvents.map(({ id }) => id),
        evidenceIds: presentEvidenceIds(result.affectedIncident?.linkedReportIds ?? [], context),
      };
    },
    async onApproveResponse() {
      const context = ensurePrepared();
      const result = await apiJson<{
        incident: { version: number; linkedReportIds: string[] };
        timelineEvents: Array<{ id: string }>;
      }>(`/api/incidents/${context.incident.id}/actions/approve`, {
        idempotencyKey: crypto.randomUUID(),
        operatorId: "demo-operator",
        expectedIncidentVersion: incidentVersion.current,
        playbookId: context.playbookId,
        teamIds: context.teamIds,
        operatorRationale: "Apply the approved Gate B relief playbook with accessibility protection.",
      });
      incidentVersion.current = result.incident.version;
      return {
        timelineEventIds: result.timelineEvents.map(({ id }) => id),
        evidenceIds: presentEvidenceIds(result.incident.linkedReportIds, context),
      };
    },
    async onDraftCommunication(): Promise<CommunicationDraftViewModel> {
      const context = ensurePrepared();
      const drafted = await apiJson<{
        draft: { id: string; english: string; hindi: string; sourceReportIds: string[]; mode: ModeProvenance };
      }>(`/api/incidents/${context.incident.id}/communications/draft`, {
        idempotencyKey: crypto.randomUUID(),
        requestedMode: mode,
      });
      return {
        id: drafted.draft.id,
        english: drafted.draft.english,
        hindi: drafted.draft.hindi,
        sourceReportIds: presentEvidenceIds(drafted.draft.sourceReportIds, context),
        provenance: drafted.draft.mode,
      };
    },
    async onApproveCommunication(draftId, english, hindi) {
      const context = ensurePrepared();
      const result = await apiJson<{
        draft: { sourceReportIds: string[] };
        timelineEvent: { id: string };
      }>(`/api/communication-drafts/${draftId}/decision`, {
        idempotencyKey: crypto.randomUUID(),
        operatorId: "demo-operator",
        decision: "approve",
        operatorRationale: "Wording matches the approved playbook and keeps uncertainty explicit.",
        editedEnglish: english,
        editedHindi: hindi,
      });
      return {
        timelineEventIds: [result.timelineEvent.id],
        evidenceIds: presentEvidenceIds(result.draft.sourceReportIds, context),
      };
    },
    async onResolveIncident(_incidentId, rationale) {
      const context = ensurePrepared();
      const improvement = await apiJson<{
        report: { id: string };
        correlationProposal: { id: string };
      }>("/api/reports", {
        idempotencyKey: crypto.randomUUID(),
        matchdayId: context.matchdayId,
        sourceType: "security",
        verificationState: "verified",
        message: "Gate B approach is clearing and movement is returning to normal under staff direction.",
        reportedZoneId: context.gateBZoneId,
        requestedMode: mode,
      });
      const linked = await apiJson<{ affectedIncident: { version: number } | null }>(
        `/api/correlation-proposals/${improvement.correlationProposal.id}/decision`,
        {
          idempotencyKey: crypto.randomUUID(),
          decision: "approve",
          operatorId: "demo-operator",
          operatorRationale: "Verified improvement evidence matches the active Gate B incident.",
        },
      );
      if (linked.affectedIncident) incidentVersion.current = linked.affectedIncident.version;
      const resolved = await apiJson<{
        timelineEvent: { id: string; payload: { supportingReportIds: string[] } };
      }>(`/api/incidents/${context.incident.id}/resolve`, {
        idempotencyKey: crypto.randomUUID(),
        operatorId: "demo-operator",
        expectedIncidentVersion: incidentVersion.current,
        rationale,
        supportingReportIds: [improvement.report.id],
      });
      return {
        timelineEventIds: [resolved.timelineEvent.id],
        evidenceIds: presentEvidenceIds(resolved.timelineEvent.payload.supportingReportIds, context),
      };
    },
  };

  return (
    <ControlRoom
      actions={actions}
      readiness={readiness}
      onRetryPreparation={() => void prepareDemo()}
    />
  );
}
