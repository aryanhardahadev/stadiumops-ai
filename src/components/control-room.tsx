"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  CircleDot,
  Clock3,
  Code2,
  FileCheck2,
  FileText,
  Languages,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserRoundCheck,
  UsersRound,
  X,
} from "lucide-react";
import { FormEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { StadiumSchematic } from "./stadium-schematic";
import {
    controlRoomFixture,
    type ActorType,
    type CommunicationDraftViewModel,
  type ControlRoomActions,
  type ControlRoomViewModel,
  type ReportState,
  type ReportViewModel,
  type RuntimeMode,
  type Severity,
  type SourceType,
  type SubmitReportInput,
  type TimelineEventViewModel,
  type VerificationState,
} from "./control-room-view-model";

interface ControlRoomProps {
  initialViewModel?: ControlRoomViewModel;
  actions?: ControlRoomActions;
  readiness?: { status: "loading" | "ready" | "error"; message: string };
  onRetryPreparation?: () => void;
}

type ApprovalStage = "correlation" | "response" | "communication" | "monitoring" | "resolved";
type ConfirmationKind = "correlation" | "response" | "communication" | "resolve" | null;
type MobileView = "signals" | "venue" | "review";

const sourceLabels: Record<SourceType, string> = {
  fan: "Fan",
  volunteer: "Volunteer",
  security: "Security",
  venue_staff: "Venue staff",
};

const reportStateLabels: Record<ReportState, string> = {
  linked: "Linked",
  proposal_ready: "Proposal ready",
  needs_review: "Needs review",
  processing: "Normalizing",
  duplicate: "Possible duplicate",
  stale: "Stale",
};

const severityLabels: Record<Severity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

const actorIcons: Record<ActorType, typeof Bot> = {
  ai: Bot,
  policy: ShieldCheck,
  operator: UserRoundCheck,
  system: CircleDot,
};

export function ControlRoom({
  initialViewModel = controlRoomFixture,
  actions,
  readiness = { status: "ready", message: "Demo context ready" },
  onRetryPreparation,
}: ControlRoomProps) {
  const [reports, setReports] = useState(initialViewModel.reports);
  const [proposals, setProposals] = useState([initialViewModel.proposal]);
  const [selectedReportId, setSelectedReportId] = useState(initialViewModel.reports[0]?.id ?? "");
  const [selectedZoneId, setSelectedZoneId] = useState("zone-gate-b");
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>(initialViewModel.runtime.executedMode);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [compactLayout, setCompactLayout] = useState(false);
  const [mobileView, setMobileView] = useState<MobileView>("signals");
  const [confirmation, setConfirmation] = useState<ConfirmationKind>(null);
  const [approvalStage, setApprovalStage] = useState<ApprovalStage>("correlation");
  const [severity, setSeverity] = useState<Severity>(initialViewModel.selectedIncident.severity);
  const [incidentStatus, setIncidentStatus] = useState(initialViewModel.selectedIncident.status);
  const [unresolvedCount, setUnresolvedCount] = useState(initialViewModel.unresolvedCount);
  const [timeline, setTimeline] = useState(initialViewModel.timeline);
  const [communicationDraft, setCommunicationDraft] = useState<CommunicationDraftViewModel | null>(null);
  const [draftEnglish, setDraftEnglish] = useState("");
  const [draftHindi, setDraftHindi] = useState("");
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState("");
  const reviewTriggerRef = useRef<HTMLElement | null>(null);
  const confirmationReturnKindRef = useRef<ConfirmationKind>(null);

  useEffect(() => {
    const openSimulator = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setSimulatorOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", openSimulator);
    return () => window.removeEventListener("keydown", openSimulator);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1179px)");
    const update = () => setCompactLayout(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const returnKind = confirmationReturnKindRef.current;
    if (confirmation !== null || returnKind === null) return;
    document.querySelector<HTMLButtonElement>(`[data-confirmation-trigger="${returnKind}"]`)?.focus();
    confirmationReturnKindRef.current = null;
  }, [confirmation]);

  const selectedReport = useMemo(
    () => reports.find((report) => report.id === selectedReportId) ?? reports[0],
    [reports, selectedReportId],
  );
  const selectedProposal = useMemo(
    () => proposals.find((proposal) => selectedReport && (
      proposal.sourceReportIds.includes(selectedReport.id) || proposal.sourceReportIds.includes(selectedReport.shortId)
    )),
    [proposals, selectedReport],
  );

  const pendingCount = reports.filter((report) => report.state === "proposal_ready" || report.state === "needs_review").length;

  const presentTimelineEvidence = (ids: string[]) => Array.from(new Set(ids.map((id) =>
    reports.find((report) => report.id === id)?.shortId ?? id,
  )));

  const selectReport = (report: ReportViewModel) => {
    setSelectedReportId(report.id);
    if (report.zoneLabel.includes("Gate B")) setSelectedZoneId("zone-gate-b");
    if (report.zoneLabel.includes("North")) setSelectedZoneId("zone-north");
    setInspectorOpen(true);
    if (compactLayout) setMobileView("review");
  };

  const openReview = () => {
    if (document.activeElement instanceof HTMLElement && !document.activeElement.closest("[role='dialog']")) {
      reviewTriggerRef.current = document.activeElement;
    }
    setInspectorOpen(true);
    if (compactLayout) setMobileView("review");
  };

  const changeMode = (mode: RuntimeMode) => {
    setRuntimeMode(mode);
    void actions?.onModeChange?.(mode);
    setAnnouncement(mode === "safe"
      ? "Safe Mode selected for the next AI operation. Historical artifact provenance is unchanged."
      : "Live AI selected for the next AI operation. Historical artifact provenance is unchanged.");
  };

  const requestConfirmation = (kind: Exclude<ConfirmationKind, null>) => {
    setConfirmation(kind);
  };

  const cancelConfirmation = () => {
    confirmationReturnKindRef.current = confirmation;
    setConfirmation(null);
  };

  const submitReport = async (input: SubmitReportInput) => {
    const sequence = reports.length + 109;
    const nextReport: ReportViewModel = {
      id: `local-report-${sequence}`,
      shortId: `R-${sequence}`,
      sourceType: input.sourceType,
      verificationState: input.verificationState,
      message: input.message,
      receivedAt: new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date()),
      zoneLabel: input.reportedZoneId === "zone-gate-b" ? "Gate B" : "Location unconfirmed",
      language: "en",
      state: "processing",
      category: "awaiting normalization",
      normalizedSummary: "Intake is being normalized. The original report is already preserved.",
      signals: [],
    };
    setReports((current) => [nextReport, ...current]);
    setSelectedReportId(nextReport.id);
    setSimulatorOpen(false);
    setInspectorOpen(true);
    setActionError("");
    setAnnouncement(`${nextReport.shortId} preserved as immutable evidence. Normalization started.`);
    try {
      const result = await actions?.onSubmitReport?.(input);
      if (result) {
        const receivedAt = new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(new Date(result.report.receivedAt));
        setReports((current) => current.map((report) => report.id === nextReport.id ? {
          ...report,
          id: result.report.id,
          receivedAt,
          state: result.correlationProposal.status === "pending" ? "proposal_ready" : "needs_review",
          category: result.normalizedIntake.category,
          language: result.normalizedIntake.language,
          normalizedSummary: result.normalizedIntake.summary,
          signals: result.normalizedIntake.signals,
          provenance: result.normalizedIntake.mode,
        } : report));
        setSelectedReportId(result.report.id);
        const evidenceIds = Array.from(new Set([
          result.report.id,
          ...result.correlationProposal.matchedFactors.flatMap((factor) => factor.reportIds),
          ...result.correlationProposal.contradictions.flatMap((factor) => factor.reportIds),
        ]));
        setProposals((current) => [{
          id: result.correlationProposal.id,
          incidentId: result.correlationProposal.candidateIncidentId ?? initialViewModel.selectedIncident.id,
          incidentShortId: result.correlationProposal.candidateIncidentId ? initialViewModel.selectedIncident.shortId : "New incident",
          incidentTitle: result.correlationProposal.candidateIncidentId
            ? initialViewModel.selectedIncident.title
            : "Create a separate incident",
          confidence: result.correlationProposal.confidence,
          proposedSeverity: result.correlationProposal.proposedSeverity,
          currentSeverity: severity,
          policyFloor: result.correlationProposal.policySeverityFloor,
          matchedFactors: result.correlationProposal.matchedFactors.map((factor) => factor.label),
          contradictions: result.correlationProposal.contradictions.map((factor) => factor.label),
          sourceReportIds: evidenceIds,
          provenance: result.correlationProposal.mode,
        }, ...current.filter((proposal) => proposal.id !== result.correlationProposal.id)]);
        const fallback = result.normalizedIntake.mode.executedMode === "safe" && input.requestedMode === "live";
        setAnnouncement(fallback
          ? `${nextReport.shortId} normalized in Safe Mode after Live AI fallback.`
          : `${nextReport.shortId} normalized and ready for operator review.`);
      }
    } catch (error) {
      setReports((current) => current.map((report) => report.id === nextReport.id ? { ...report, state: "needs_review" } : report));
      const message = error instanceof Error ? error.message : "The report could not be processed.";
      setActionError(message);
      setAnnouncement(message);
    }
  };

  const appendTimeline = (event: TimelineEventViewModel) => {
    setTimeline((current) => [event, ...current.map((item) => ({ ...item, pending: false }))]);
  };

  const loadCommunicationDraft = async () => {
    if (!actions?.onDraftCommunication) return;
    setDraftLoading(true);
    setDraftError("");
    try {
      const draft = await actions.onDraftCommunication(initialViewModel.selectedIncident.id);
      setCommunicationDraft(draft);
      setDraftEnglish(draft.english);
      setDraftHindi(draft.hindi);
      appendTimeline({
        id: `event-draft-${Date.now()}`,
        actorType: "ai",
        actorLabel: draft.provenance.executedMode === "safe" ? "Safe Mode drafted" : "Live AI drafted",
        title: "Bilingual communication draft prepared",
        detail: "The generated wording remains editable and requires explicit operator approval.",
        occurredAt: initialViewModel.eventClock,
        evidenceIds: presentTimelineEvidence(draft.sourceReportIds),
      });
      setAnnouncement("Bilingual communication draft is ready for operator review.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The communication draft could not be prepared.";
      setDraftError(message);
      setAnnouncement(`${message} Retry draft generation when ready.`);
    } finally {
      setDraftLoading(false);
    }
  };

  const confirmOperatorAction = async () => {
    if (!confirmation || actionPending) return;
    setActionPending(true);
    setActionError("");
    try {
    if (confirmation === "correlation") {
      if (!selectedProposal || !selectedReport) throw new Error("Select a prepared correlation proposal before approving it.");
      const correlationResult = await actions?.onDecideCorrelation?.(selectedProposal.id, "approve", "Evidence is consistent across verified operational sources.");
      setReports((current) =>
        current.map((report) =>
          report.id === selectedReport.id ? { ...report, state: "linked" } : report,
        ),
      );
      setSeverity(selectedProposal.policyFloor);
      appendTimeline({
        id: correlationResult?.timelineEventIds[0] ?? `event-correlation-${Date.now()}`,
        sourceEventIds: correlationResult?.timelineEventIds,
        actorType: "operator",
        actorLabel: "Operator approved",
        title: `${selectedReport.shortId} linked; policy floor applied`,
        detail: `${selectedReport.shortId} was linked through operator approval. The deterministic policy floor remains visible and enforceable.`,
        occurredAt: initialViewModel.eventClock,
        evidenceIds: presentTimelineEvidence(correlationResult?.evidenceIds ?? selectedProposal.sourceReportIds),
      });
      setApprovalStage("response");
      setAnnouncement("Correlation approved. Policy floor raised the incident to critical.");
    }

    if (confirmation === "response") {
      const responseResult = await actions?.onApproveResponse?.(initialViewModel.selectedIncident.id);
      appendTimeline({
        id: responseResult?.timelineEventIds[0] ?? `event-response-${Date.now()}`,
        sourceEventIds: responseResult?.timelineEventIds,
        actorType: "operator",
        actorLabel: "Operator approved",
        title: "Gate relief playbook and response teams approved",
        detail: "Crowd Control Unit 2 and Accessibility Response were assigned using approved playbook CROWD_GATE_RELIEF_V3.",
        occurredAt: initialViewModel.eventClock,
        evidenceIds: presentTimelineEvidence(responseResult?.evidenceIds ?? selectedProposal?.sourceReportIds ?? initialViewModel.proposal.sourceReportIds),
      });
      setApprovalStage("communication");
      setAnnouncement("Response plan approved. Preparing a bilingual communication draft.");
      await loadCommunicationDraft();
    }

    if (confirmation === "communication") {
      if (!communicationDraft) throw new Error("Generate a communication draft before approval.");
      const communicationResult = await actions?.onApproveCommunication?.(communicationDraft.id, draftEnglish, draftHindi);
      appendTimeline({
        id: communicationResult?.timelineEventIds[0] ?? `event-communication-${Date.now()}`,
        sourceEventIds: communicationResult?.timelineEventIds,
        actorType: "operator",
        actorLabel: "Operator approved",
        title: "Public communication approved",
        detail: "English and Hindi drafts approved for venue display and public address teams.",
        occurredAt: initialViewModel.eventClock,
        evidenceIds: presentTimelineEvidence(communicationResult?.evidenceIds ?? communicationDraft.sourceReportIds),
      });
      setApprovalStage("monitoring");
      setAnnouncement("Bilingual communication approved. Incident is now monitoring.");
    }

    if (confirmation === "resolve") {
      const resolutionResult = await actions?.onResolveIncident?.(initialViewModel.selectedIncident.id, "Conditions are improving; continue monitoring before final closure.");
      if (!resolutionResult?.timelineEventIds[0] || resolutionResult.evidenceIds.length === 0) {
        throw new Error("Resolution completed without a traceable server evidence response.");
      }
      appendTimeline({
        id: resolutionResult.timelineEventIds[0],
        sourceEventIds: resolutionResult.timelineEventIds,
        actorType: "operator",
        actorLabel: "Operator approved",
        title: "Incident resolved with verified fixture evidence",
        detail: "A new verified improvement report was created, linked, and retained before operator-confirmed resolution.",
        occurredAt: initialViewModel.eventClock,
        evidenceIds: presentTimelineEvidence(resolutionResult.evidenceIds),
      });
      setIncidentStatus("resolved");
      setApprovalStage("resolved");
      setSeverity("low");
      setUnresolvedCount((current) => Math.max(0, current - 1));
      setAnnouncement("Verified improvement evidence linked. Incident resolved with immutable history retained.");
    }

    setConfirmation(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The operator action could not be completed.";
      setActionError(message);
      setAnnouncement(message);
    } finally {
      setActionPending(false);
    }
  };

  const rejectSelectedProposal = async () => {
    if (!selectedProposal || !selectedReport || readiness.status !== "ready" || actionPending) return;
    setActionPending(true);
    setActionError("");
    try {
      await actions?.onDecideCorrelation?.(selectedProposal.id, "reject", "The operator requires separate review of this evidence.");
      setReports((current) => current.map((report) => report.id === selectedReport.id
        ? { ...report, state: "needs_review" }
        : report));
      setProposals((current) => current.filter((proposal) => proposal.id !== selectedProposal.id));
      setAnnouncement("Proposal rejected. The report remains immutable and has moved to Untriaged.");
      setConfirmation(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The proposal could not be rejected.";
      setActionError(message);
      setAnnouncement(message);
    } finally {
      setActionPending(false);
    }
  };

  const closeReview = () => {
    setInspectorOpen(false);
    if (mobileView === "review") setMobileView("signals");
  };

  return (
    <main className={`control-room mobile-view--${mobileView}`}>
      <a className="skip-link" href="#signals-heading">Skip to incoming signals</a>
      <CommandBar
        viewModel={initialViewModel}
        runtimeMode={runtimeMode}
        unresolvedCount={unresolvedCount}
        readiness={readiness}
        onRetryPreparation={onRetryPreparation}
        onModeChange={changeMode}
      />

      <nav className="mobile-task-tabs" aria-label="Command center views">
        <button type="button" aria-pressed={mobileView === "signals"} onClick={() => { setMobileView("signals"); setInspectorOpen(false); }}>Signals</button>
        <button type="button" aria-pressed={mobileView === "venue"} onClick={() => { setMobileView("venue"); setInspectorOpen(false); }}>Venue</button>
        <button type="button" aria-pressed={mobileView === "review"} onClick={openReview}>Review <span>{pendingCount}</span></button>
      </nav>

      <div className="workspace">
        <SignalsRail
          reports={reports}
          selectedReportId={selectedReportId}
          runtimeMode={runtimeMode}
          simulatorOpen={simulatorOpen}
          ready={readiness.status === "ready"}
          onSelectReport={selectReport}
          onToggleSimulator={() => setSimulatorOpen((open) => !open)}
          onSubmitReport={submitReport}
        />

        <section className="operational-canvas" aria-label="Venue state and incident chronology">
          <StadiumSchematic
            zones={initialViewModel.zones.map((zone) =>
              zone.id === "zone-gate-b" && incidentStatus === "resolved"
                ? { ...zone, operationalStress: "normal", unresolvedCount: 0 }
                : zone.id === "zone-gate-b" && severity === "critical"
                  ? { ...zone, operationalStress: "critical" }
                  : zone,
            )}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
          />
          <IncidentTimeline
            incident={initialViewModel.selectedIncident}
            severity={severity}
            status={incidentStatus}
            timeline={timeline}
            pendingCount={pendingCount}
            onReview={openReview}
          />
        </section>

        {!compactLayout && <aside className="decision-inspector" aria-label="Review and act">
          <DecisionInspector
            viewModel={initialViewModel}
            selectedReport={selectedReport}
            proposal={selectedProposal}
            severity={severity}
            approvalStage={approvalStage}
            confirmation={confirmation}
            ready={readiness.status === "ready"}
            actionPending={actionPending}
            actionError={actionError}
            communicationDraft={communicationDraft}
            draftEnglish={draftEnglish}
            draftHindi={draftHindi}
            draftLoading={draftLoading}
            draftError={draftError}
            onRequestConfirmation={requestConfirmation}
            onCancelConfirmation={cancelConfirmation}
            onConfirm={confirmOperatorAction}
            onReject={() => void rejectSelectedProposal()}
            onRetryDraft={() => void loadCommunicationDraft()}
            onDraftEnglishChange={setDraftEnglish}
            onDraftHindiChange={setDraftHindi}
          />
        </aside>}
      </div>

      {compactLayout && (
        <Dialog.Root open={inspectorOpen} onOpenChange={(open) => open ? openReview() : closeReview()}>
          <Dialog.Portal>
            <Dialog.Overlay className="review-sheet-overlay" />
            <Dialog.Content
              className="review-sheet"
              aria-describedby={undefined}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                reviewTriggerRef.current?.focus();
              }}
            >
              <Dialog.Title className="sr-only">Review and act</Dialog.Title>
              <Dialog.Close asChild>
                <button className="inspector-close" type="button" aria-label="Close review panel"><X size={18} aria-hidden="true" /></button>
              </Dialog.Close>
              <DecisionInspector
                viewModel={initialViewModel}
                selectedReport={selectedReport}
                proposal={selectedProposal}
                severity={severity}
                approvalStage={approvalStage}
                confirmation={confirmation}
                ready={readiness.status === "ready"}
                actionPending={actionPending}
                actionError={actionError}
                communicationDraft={communicationDraft}
                draftEnglish={draftEnglish}
                draftHindi={draftHindi}
                draftLoading={draftLoading}
                draftError={draftError}
                onRequestConfirmation={requestConfirmation}
                onCancelConfirmation={cancelConfirmation}
                onConfirm={confirmOperatorAction}
                onReject={() => void rejectSelectedProposal()}
                onRetryDraft={() => void loadCommunicationDraft()}
                onDraftEnglishChange={setDraftEnglish}
                onDraftHindiChange={setDraftHindi}
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      <button
        className="review-dock"
        type="button"
        onClick={openReview}
        aria-label={`Open review panel, ${pendingCount} pending decisions`}
      >
        <FileCheck2 size={17} aria-hidden="true" />
        Review
        <span>{pendingCount}</span>
      </button>

      <p className="sr-only" aria-live="polite">{announcement}</p>
    </main>
  );
}

interface CommandBarProps {
  viewModel: ControlRoomViewModel;
  runtimeMode: RuntimeMode;
  unresolvedCount: number;
  readiness: { status: "loading" | "ready" | "error"; message: string };
  onRetryPreparation?: () => void;
  onModeChange: (mode: RuntimeMode) => void;
}

function CommandBar({ viewModel, runtimeMode, unresolvedCount, readiness, onRetryPreparation, onModeChange }: CommandBarProps) {
  return (
    <header className="command-bar">
      <div className="brand-lockup">
        <span className="brand-mark" aria-hidden="true"><Activity size={17} /></span>
        <div>
          <strong>StadiumOps AI</strong>
          <span>Operator command center</span>
        </div>
      </div>

      <div className="event-context">
        <strong>{viewModel.eventName}</strong>
        <span>{viewModel.venueName} · {viewModel.phaseLabel}</span>
      </div>

      <div className="command-bar__status">
        <span className="event-clock"><Clock3 size={14} aria-hidden="true" /> {viewModel.eventClock}</span>
        <span className="unresolved-count"><AlertTriangle size={14} aria-hidden="true" /> {unresolvedCount} unresolved</span>
        <span className={`runtime-readiness runtime-readiness--${readiness.status}`} role="status">
          {readiness.status === "loading" && <Activity size={13} aria-hidden="true" />}
          {readiness.status === "ready" && <Check size={13} aria-hidden="true" />}
          {readiness.status === "error" ? (
            <button type="button" onClick={onRetryPreparation}>Retry demo preparation</button>
          ) : readiness.message}
        </span>
        <span className="mode-context">Next operation</span>
        <div className="mode-switch" aria-label="Intelligence runtime mode">
          <button type="button" className={runtimeMode === "live" ? "is-active" : undefined} onClick={() => onModeChange("live")} aria-pressed={runtimeMode === "live"}>
            <Radio size={13} aria-hidden="true" /> Live AI
          </button>
          <button type="button" className={runtimeMode === "safe" ? "is-active mode-safe" : undefined} onClick={() => onModeChange("safe")} aria-pressed={runtimeMode === "safe"}>
            Safe Mode
          </button>
        </div>
        <BuildTraceDrawer items={viewModel.buildTrace} />
      </div>
    </header>
  );
}

interface SignalsRailProps {
  reports: ReportViewModel[];
  selectedReportId: string;
  runtimeMode: RuntimeMode;
  simulatorOpen: boolean;
  ready: boolean;
  onSelectReport: (report: ReportViewModel) => void;
  onToggleSimulator: () => void;
  onSubmitReport: (input: SubmitReportInput) => void;
}

function SignalsRail({ reports, selectedReportId, runtimeMode, simulatorOpen, ready, onSelectReport, onToggleSimulator, onSubmitReport }: SignalsRailProps) {
  const [queue, setQueue] = useState<"incoming" | "untriaged" | "linked">("incoming");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const filteredReports = reports.filter((report) => {
    if (queue === "linked") return report.state === "linked";
    if (queue === "untriaged") return report.state === "needs_review" || report.state === "proposal_ready";
    return true;
  });

  return (
    <section className="signals-rail" aria-labelledby="signals-heading">
      <div className="rail-heading">
        <div>
          <h2 id="signals-heading">Signals</h2>
          <p>Immutable source reports</p>
        </div>
      </div>

      <div className="queue-tabs" role="tablist" aria-label="Report queues">
        {(["incoming", "untriaged", "linked"] as const).map((item) => {
          const tabs = ["incoming", "untriaged", "linked"] as const;
          const index = tabs.indexOf(item);
          const count = item === "incoming"
            ? reports.length
            : item === "linked"
              ? reports.filter((report) => report.state === "linked").length
              : reports.filter((report) => report.state === "needs_review" || report.state === "proposal_ready").length;
          return (
            <button
              key={item}
              type="button"
              role="tab"
              id={`queue-tab-${item}`}
              aria-controls="report-queue-panel"
              aria-selected={queue === item}
              tabIndex={queue === item ? 0 : -1}
              ref={(element) => { tabRefs.current[index] = element; }}
              className={queue === item ? "is-active" : undefined}
              onClick={() => setQueue(item)}
              onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                const direction = event.key === "ArrowRight" ? 1 : -1;
                const nextIndex = (index + direction + tabs.length) % tabs.length;
                const next = tabs[nextIndex];
                if (!next) return;
                setQueue(next);
                tabRefs.current[nextIndex]?.focus();
              }}
            >
              {item === "incoming" ? "Incoming" : item === "untriaged" ? "Untriaged" : "Linked"}
              <span>{count}</span>
            </button>
          );
        })}
      </div>

      <div
        className="report-panel"
        id="report-queue-panel"
        role="tabpanel"
        aria-labelledby={`queue-tab-${queue}`}
        tabIndex={0}
      >
        <ol className="report-list">
          {filteredReports.map((report) => (
            <li key={report.id}>
            <button
              className={`report-strip report-strip--${report.state}${report.id === selectedReportId ? " is-selected" : ""}`}
              type="button"
              onClick={() => onSelectReport(report)}
              aria-pressed={report.id === selectedReportId}
            >
              <span className="report-strip__meta">
                <span className={`source-symbol source-symbol--${report.sourceType}`} aria-hidden="true">
                  {report.sourceType === "security" ? <ShieldCheck size={13} /> : report.sourceType === "fan" ? <UsersRound size={13} /> : <UserRoundCheck size={13} />}
                </span>
                <strong>{sourceLabels[report.sourceType]}</strong>
                <span className={`verification verification--${report.verificationState}`}>
                  {report.verificationState === "verified" && <Check size={11} aria-hidden="true" />}
                  {report.verificationState}
                </span>
                <time>{report.receivedAt}</time>
              </span>
              <span className="report-strip__message">{report.message}</span>
              <span className="report-strip__footer">
                <span>{report.zoneLabel}</span>
                <span className={`report-state report-state--${report.state}`}>
                  {report.state === "proposal_ready" && <CircleDot size={11} aria-hidden="true" />}
                  {report.state === "linked" && <CheckCircle2 size={11} aria-hidden="true" />}
                  {report.state === "processing" && <Activity size={11} aria-hidden="true" />}
                  {reportStateLabels[report.state]}
                </span>
              </span>
            </button>
            </li>
          ))}
        </ol>
      </div>

      <div className={`simulator-shell${simulatorOpen ? " is-open" : ""}`}>
        {simulatorOpen && <ReportSimulator runtimeMode={runtimeMode} ready={ready} onSubmit={onSubmitReport} />}
        <button className="submit-report-trigger" type="button" onClick={onToggleSimulator} aria-expanded={simulatorOpen} disabled={!ready}>
          {simulatorOpen ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          {simulatorOpen ? "Close simulator" : "Submit report"}
          {!simulatorOpen && <span>⌘ J</span>}
        </button>
      </div>
    </section>
  );
}

function ReportSimulator({ runtimeMode, ready, onSubmit }: { runtimeMode: RuntimeMode; ready: boolean; onSubmit: (input: SubmitReportInput) => void }) {
  const [sourceType, setSourceType] = useState<SourceType>("security");
  const [verificationState, setVerificationState] = useState<VerificationState>("verified");
  const [message, setMessage] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 3) return;
    onSubmit({
      sourceType,
      verificationState,
      message: trimmed,
      reportedZoneId: "zone-gate-b",
      requestedMode: runtimeMode,
    });
    setMessage("");
  };

  return (
    <form className="report-simulator" onSubmit={handleSubmit}>
      <div className="simulator-title">
        <div>
          <strong>Report simulator</strong>
          <span>Creates immutable demo evidence</span>
        </div>
        <span className={`provenance provenance--${runtimeMode}`}>{runtimeMode === "live" ? "Next: Live AI" : "Next: Safe Mode"}</span>
      </div>
      <div className="form-row">
        <label>
          Source
          <select value={sourceType} onChange={(event) => setSourceType(event.target.value as SourceType)}>
            <option value="fan">Fan</option>
            <option value="volunteer">Volunteer</option>
            <option value="security">Security</option>
            <option value="venue_staff">Venue staff</option>
          </select>
        </label>
        <label>
          Trust
          <select value={verificationState} onChange={(event) => setVerificationState(event.target.value as VerificationState)}>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </label>
      </div>
      <label>
        Original report
        <textarea
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Describe what was directly observed…"
          maxLength={2000}
        />
      </label>
      <div className="simulator-actions">
        <span>{message.length}/2000</span>
        <button type="submit" disabled={!ready || message.trim().length < 3}>Preserve & normalize <ArrowRight size={14} aria-hidden="true" /></button>
      </div>
    </form>
  );
}

interface IncidentTimelineProps {
  incident: ControlRoomViewModel["selectedIncident"];
  severity: Severity;
  status: ControlRoomViewModel["selectedIncident"]["status"];
  timeline: TimelineEventViewModel[];
  pendingCount: number;
  onReview: () => void;
}

function IncidentTimeline({ incident, severity, status, timeline, pendingCount, onReview }: IncidentTimelineProps) {
  return (
    <section className="incident-timeline" aria-labelledby="timeline-heading">
      <div className="incident-summary">
        <div className="incident-identity">
          <span>{incident.shortId}</span>
          <div>
            <h2 id="timeline-heading">{incident.title}</h2>
            <p>{incident.zoneLabel} · {incident.category}</p>
          </div>
        </div>
        <div className="incident-summary__state">
          <span className={`severity severity--${status === "resolved" ? "resolved" : severity}`}>
            {status === "resolved" ? <CheckCircle2 size={13} aria-hidden="true" /> : <AlertTriangle size={13} aria-hidden="true" />}
            {status === "resolved" ? "Resolved" : severityLabels[severity]}
          </span>
          <button type="button" className="review-button" onClick={onReview}>
            Review decisions <span>{pendingCount}</span>
          </button>
        </div>
      </div>

      <ol className="timeline-list" tabIndex={0} aria-label="Incident chronology, newest event first">
        {timeline.map((event) => {
          const ActorIcon = actorIcons[event.actorType];
          return (
            <li key={event.id} className={event.pending ? "is-pending" : undefined}>
              <div className={`actor-mark actor-mark--${event.actorType}`} aria-hidden="true"><ActorIcon size={14} /></div>
              <div className="timeline-event">
                <div className="timeline-event__meta">
                  <span>{event.actorLabel}</span>
                  <time>{event.occurredAt}</time>
                </div>
                <strong>{event.title}</strong>
                <p>{event.detail}</p>
                <div className="evidence-links" aria-label="Linked evidence">
                  {event.evidenceIds.map((id) => <span key={id}><FileText size={11} aria-hidden="true" /> {id}</span>)}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

interface DecisionInspectorProps {
  viewModel: ControlRoomViewModel;
  selectedReport?: ReportViewModel;
  proposal?: ControlRoomViewModel["proposal"];
  severity: Severity;
  approvalStage: ApprovalStage;
  confirmation: ConfirmationKind;
  ready: boolean;
  actionPending: boolean;
  actionError: string;
  communicationDraft: CommunicationDraftViewModel | null;
  draftEnglish: string;
  draftHindi: string;
  draftLoading: boolean;
  draftError: string;
  onRequestConfirmation: (kind: Exclude<ConfirmationKind, null>) => void;
  onCancelConfirmation: () => void;
  onConfirm: () => void;
  onReject: () => void;
  onRetryDraft: () => void;
  onDraftEnglishChange: (value: string) => void;
  onDraftHindiChange: (value: string) => void;
}

function DecisionInspector({
  viewModel,
  selectedReport,
  proposal,
  severity,
  approvalStage,
  confirmation,
  ready,
  actionPending,
  actionError,
  communicationDraft,
  draftEnglish,
  draftHindi,
  draftLoading,
  draftError,
  onRequestConfirmation,
  onCancelConfirmation,
  onConfirm,
  onReject,
  onRetryDraft,
  onDraftEnglishChange,
  onDraftHindiChange,
}: DecisionInspectorProps) {
  return (
    <div className="inspector-content" tabIndex={0} aria-label="Review details and operator actions">
      <div className="inspector-heading">
        <div>
          <span>Review & act</span>
          <h2>{approvalStage === "correlation" ? "Correlation proposal" : viewModel.selectedIncident.title}</h2>
        </div>
        <span className={`severity severity--${severity}`}>{severityLabels[severity]}</span>
      </div>
      {actionError && <p className="action-error" role="alert"><AlertTriangle size={14} aria-hidden="true" /> {actionError}</p>}

      {approvalStage === "correlation" ? (
        <>
          {!proposal ? (
            <section className="report-context report-context--inactive" aria-live="polite">
              <span className="section-label">Immutable source report</span>
              <h3>{selectedReport?.shortId} has no pending correlation in this review</h3>
              <p>{selectedReport?.message}</p>
              <span>This report remains available in Untriaged. Select a row labelled Proposal ready to make a correlation decision.</span>
            </section>
          ) : (
            <>
          <section className="proposal-summary" aria-labelledby="proposal-action">
            <span className="section-label">AI proposal · operator decision required</span>
            <h3 id="proposal-action">Link {selectedReport?.shortId ?? "report"} to {proposal.incidentShortId}</h3>
            <p>{proposal.incidentTitle}</p>
            <div className="source-excerpt">
              <span><ShieldCheck size={13} aria-hidden="true" /> {selectedReport?.verificationState} {selectedReport ? sourceLabels[selectedReport.sourceType] : "source"} · {selectedReport?.receivedAt}</span>
              <q>{selectedReport?.message}</q>
            </div>
            <div className="confidence-row">
              <div>
                <strong>{Math.round(proposal.confidence * 100)}%</strong>
                <span>correlation confidence</span>
              </div>
              <div className="confidence-track" role="meter" aria-label="Correlation confidence" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(proposal.confidence * 100)}>
                <span style={{ width: `${proposal.confidence * 100}%` }} />
              </div>
            </div>
            <Provenance provenance={proposal.provenance} />
          </section>

          <section className="evidence-section" aria-labelledby="matched-heading">
            <h3 id="matched-heading"><CheckCircle2 size={14} aria-hidden="true" /> Matched evidence</h3>
            <ul>{proposal.matchedFactors.map((factor) => <li key={factor}>{factor}</li>)}</ul>
          </section>

          <section className="evidence-section evidence-section--contradiction" aria-labelledby="contradiction-heading">
            <h3 id="contradiction-heading"><AlertTriangle size={14} aria-hidden="true" /> Contradiction retained</h3>
            <ul>{proposal.contradictions.map((factor) => <li key={factor}>{factor}</li>)}</ul>
          </section>

          <section className="policy-notice" aria-label="Deterministic policy floor">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Policy floor: {severityLabels[proposal.policyFloor]}</strong>
              <p>The deterministic policy floor is enforced outside the model. AI cannot lower it.</p>
            </div>
          </section>

          {confirmation === "correlation" ? (
            <InlineConfirmation
              title={`Link ${selectedReport?.shortId ?? "report"} and apply policy floor?`}
              detail={`This preserves ${proposal.sourceReportIds.length} evidence ${proposal.sourceReportIds.length === 1 ? "report" : "reports"}, appends the operator decision, and applies the deterministic ${severityLabels[proposal.policyFloor].toLowerCase()} floor.`}
              confirmLabel="Approve correlation"
              onCancel={onCancelConfirmation}
              onConfirm={onConfirm}
               pending={actionPending || !ready}
            />
          ) : (
            <div className="inspector-actions">
              <button className="button button--secondary" type="button" onClick={onReject} disabled={!ready || actionPending}>Reject</button>
              <button className="button button--primary" type="button" data-confirmation-trigger="correlation" onClick={() => onRequestConfirmation("correlation")} disabled={!ready || actionPending}>Review approval <ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          )}
            </>
          )}
        </>
      ) : (
        <ResponseWorkflow
          stage={approvalStage}
          confirmation={confirmation}
          actionPending={actionPending}
          ready={ready}
          communicationDraft={communicationDraft}
          draftEnglish={draftEnglish}
          draftHindi={draftHindi}
          draftLoading={draftLoading}
          draftError={draftError}
          onRequestConfirmation={onRequestConfirmation}
          onCancelConfirmation={onCancelConfirmation}
          onConfirm={onConfirm}
          onRetryDraft={onRetryDraft}
          onDraftEnglishChange={onDraftEnglishChange}
          onDraftHindiChange={onDraftHindiChange}
        />
      )}
    </div>
  );
}

function ResponseWorkflow({
  stage,
  confirmation,
  actionPending,
  ready,
  communicationDraft,
  draftEnglish,
  draftHindi,
  draftLoading,
  draftError,
  onRequestConfirmation,
  onCancelConfirmation,
  onConfirm,
  onRetryDraft,
  onDraftEnglishChange,
  onDraftHindiChange,
}: {
  stage: ApprovalStage;
  confirmation: ConfirmationKind;
  actionPending: boolean;
  ready: boolean;
  communicationDraft: CommunicationDraftViewModel | null;
  draftEnglish: string;
  draftHindi: string;
  draftLoading: boolean;
  draftError: string;
  onRequestConfirmation: (kind: Exclude<ConfirmationKind, null>) => void;
  onCancelConfirmation: () => void;
  onConfirm: () => void;
  onRetryDraft: () => void;
  onDraftEnglishChange: (value: string) => void;
  onDraftHindiChange: (value: string) => void;
}) {
  return (
    <>
      <section className="workflow-progress" aria-label="Operator response progress">
        {[
          ["response", "Plan"],
          ["communication", "Communicate"],
          ["monitoring", "Monitor"],
        ].map(([value, label], index) => {
          const order: ApprovalStage[] = ["response", "communication", "monitoring"];
          const currentIndex = stage === "resolved" ? order.length - 1 : order.indexOf(stage);
          return <span key={value} className={index <= currentIndex ? "is-complete" : undefined}><span>{index + 1}</span>{label}</span>;
        })}
      </section>

      {stage === "response" && (
        <>
          <section className="response-section">
            <span className="section-label">Approved playbook · version 3</span>
            <h3>Gate relief & accessible route protection</h3>
            <p>Seeded operational steps only. The model may adapt communication wording but cannot invent procedures.</p>
            <ol className="playbook-steps">
              <li><span>1</span>Pause Gate B inflow at the outer checkpoint.</li>
              <li><span>2</span>Protect and clear the marked accessibility route.</li>
              <li><span>3</span>Redirect general entry to Gate C under staff control.</li>
            </ol>
          </section>
          <section className="assignment-row">
            <UsersRound size={17} aria-hidden="true" />
            <div><strong>Crowd Control Unit 2</strong><span>Primary response team</span></div>
            <CheckCircle2 size={16} aria-label="Available" />
          </section>
          <section className="assignment-row">
            <UserRoundCheck size={17} aria-hidden="true" />
            <div><strong>Accessibility Response</strong><span>Route protection</span></div>
            <CheckCircle2 size={16} aria-label="Available" />
          </section>
          {confirmation === "response" ? (
            <InlineConfirmation title="Approve playbook and assign both teams?" detail="This appends playbook approval and team assignment as operator events. No dispatch is autonomous." confirmLabel="Approve response plan" onCancel={onCancelConfirmation} onConfirm={onConfirm} pending={actionPending} />
          ) : (
            <div className="inspector-actions"><button className="button button--primary button--full" type="button" data-confirmation-trigger="response" onClick={() => onRequestConfirmation("response")} disabled={!ready || actionPending}>Review response plan <ArrowRight size={15} aria-hidden="true" /></button></div>
          )}
        </>
      )}

      {stage === "communication" && (
        <>
          <section className="communication-heading">
            <div><Languages size={17} aria-hidden="true" /><div><h3>Bilingual public draft</h3><p>Generated artifact · editable until operator approval</p></div></div>
            {communicationDraft && <Provenance provenance={communicationDraft.provenance} compact />}
          </section>
          {draftLoading && <section className="draft-status" role="status"><Activity size={16} aria-hidden="true" /> Preparing schema-valid English and Hindi drafts…</section>}
          {draftError && (
            <section className="draft-status draft-status--error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <div><strong>Draft generation failed</strong><p>{draftError}</p><button className="button button--secondary" type="button" onClick={onRetryDraft} disabled={draftLoading}>Retry draft generation</button></div>
            </section>
          )}
          {communicationDraft && (
            <>
              <label className="draft-field">English<textarea value={draftEnglish} onChange={(event) => onDraftEnglishChange(event.target.value)} rows={4} /></label>
              <label className="draft-field">हिन्दी<textarea value={draftHindi} onChange={(event) => onDraftHindiChange(event.target.value)} rows={5} lang="hi" /></label>
            </>
          )}
          {communicationDraft && confirmation === "communication" ? (
            <InlineConfirmation title="Approve both public messages?" detail="Current English and Hindi text will be retained as the operator-approved version for venue display and public address." confirmLabel="Approve communication" onCancel={onCancelConfirmation} onConfirm={onConfirm} pending={actionPending} />
          ) : communicationDraft ? (
            <div className="inspector-actions"><button className="button button--primary button--full" type="button" data-confirmation-trigger="communication" onClick={() => onRequestConfirmation("communication")} disabled={!ready || actionPending}>Review communication <ArrowRight size={15} aria-hidden="true" /></button></div>
          ) : !draftLoading && !draftError ? (
            <div className="inspector-actions"><button className="button button--secondary button--full" type="button" onClick={onRetryDraft} disabled={!ready}>Generate communication draft</button></div>
          ) : null}
        </>
      )}

      {stage === "monitoring" && (
        <>
          <section className="monitoring-state">
            <CheckCircle2 size={22} aria-hidden="true" />
            <div><strong>Actions approved · monitoring</strong><p>Await a verified improvement report before final resolution.</p></div>
          </section>
          <section className="evidence-section">
            <h3><FileText size={14} aria-hidden="true" /> Resolution evidence</h3>
            <p>No linked evidence currently supports closure. Run the clearly labelled fixture scenario to create and link verified improvement evidence.</p>
          </section>
          {confirmation === "resolve" ? (
            <InlineConfirmation title="Create verified fixture evidence and resolve?" detail="The demo will create a new verified improvement report, link it through a correlation decision, then resolve. Critical history remains immutable." confirmLabel="Create fixture evidence & resolve" onCancel={onCancelConfirmation} onConfirm={onConfirm} pending={actionPending} />
          ) : (
            <div className="inspector-actions"><button className="button button--secondary" type="button" disabled>Resolve incident</button><button className="button button--primary" type="button" data-confirmation-trigger="resolve" onClick={() => onRequestConfirmation("resolve")} disabled={!ready || actionPending}>Run verified improvement scenario</button></div>
          )}
        </>
      )}

      {stage === "resolved" && (
        <section className="monitoring-state monitoring-state--resolved" role="status">
          <CheckCircle2 size={22} aria-hidden="true" />
          <div><strong>Incident resolved</strong><p>Verified fixture evidence and the operator decision are retained in the immutable chronology.</p></div>
        </section>
      )}
    </>
  );
}

function InlineConfirmation({ title, detail, confirmLabel, onCancel, onConfirm, pending = false }: {
  title: string;
  detail: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  pending?: boolean;
}) {
  const titleId = useId();
  const confirmationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    confirmationRef.current?.focus();
  }, []);

  return (
    <section ref={confirmationRef} className="inline-confirmation" role="region" tabIndex={-1} aria-labelledby={titleId}>
      <div className="inline-confirmation__icon" aria-hidden="true"><UserRoundCheck size={18} /></div>
      <div>
        <span>Human confirmation</span>
        <h3 id={titleId}>{title}</h3>
        <p>{detail}</p>
      </div>
      <div className="inline-confirmation__actions">
        <button className="button button--secondary" type="button" onClick={onCancel} disabled={pending}>Cancel</button>
        <button className="button button--primary" type="button" onClick={onConfirm} disabled={pending}>{pending ? "Working…" : confirmLabel}</button>
      </div>
    </section>
  );
}

function Provenance({ provenance, compact = false }: { provenance: ControlRoomViewModel["proposal"]["provenance"]; compact?: boolean }) {
  const safe = provenance.executedMode === "safe";
  return (
    <div className={`provenance-line provenance-line--${safe ? "safe" : "live"}${compact ? " provenance-line--compact" : ""}`}>
      {safe ? <AlertTriangle size={13} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
      <strong>{safe ? "Safe Mode" : "Live AI"}</strong>
      <span>{provenance.model ?? "deterministic fixture"}</span>
      <span>{provenance.latencyMs}ms</span>
      <span><Check size={11} aria-hidden="true" /> schema valid</span>
    </div>
  );
}

function BuildTraceDrawer({ items }: { items: ControlRoomViewModel["buildTrace"] }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild><button className="trace-trigger" type="button"><Code2 size={15} aria-hidden="true" /> Build Trace</button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="trace-drawer" aria-describedby="trace-description">
          <div className="drawer-heading">
            <div><Dialog.Title>Codex Build Trace</Dialog.Title><Dialog.Description id="trace-description">Judgment, parallel work, tests, and corrections—not token consumption.</Dialog.Description></div>
            <Dialog.Close asChild><button className="icon-button" type="button" aria-label="Close Build Trace"><X size={18} aria-hidden="true" /></button></Dialog.Close>
          </div>
          <ol className="trace-list">
            {items.map((item) => (
              <li key={item.id}>
                <span className={`trace-state trace-state--${item.status}`} aria-hidden="true" />
                <time>{item.time}</time>
                <div><strong>{item.title}</strong><p>{item.outcome}</p></div>
              </li>
            ))}
          </ol>
          <div className="trace-summary">
            <RotateCcw size={16} aria-hidden="true" />
            <div><strong>Golden flow protected</strong><span>Reset, Safe Mode, and operator approval remain first-class build gates.</span></div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
