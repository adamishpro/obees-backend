import React, { useEffect, useState } from "react";
import { api, ApiError } from "../api.js";

const ACTION_OPTIONS = [
  { value: "NO_ACTION", label: "No action — dismiss" },
  { value: "WARNING_ISSUED", label: "Issue warning" },
  { value: "CONTENT_REMOVED", label: "Remove content" },
  { value: "SUSPENDED", label: "Suspend account" },
  { value: "BANNED", label: "Ban account" },
];

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function ReportDetailDrawer({ report, moderatorId, onClose, onActionTaken }) {
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const [actionType, setActionType] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const [suspensionDays, setSuspensionDays] = useState("7");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    setHistory(null);
    setHistoryError(null);
    api
      .getUserHistory({ moderatorId, targetUserId: report.targetUserId })
      .then(setHistory)
      .catch((err) => setHistoryError(err instanceof ApiError ? err.message : "Failed to load history"));
  }, [moderatorId, report.targetUserId]);

  async function handleSubmit() {
    if (!actionType || !reasonNote.trim()) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.applyAction({
        moderatorId,
        actionType,
        targetUserId: report.targetUserId,
        reportId: report.id,
        reasonNote: reasonNote.trim(),
        suspensionDays: actionType === "SUSPENDED" ? Number(suspensionDays) || 7 : undefined,
      });
      onActionTaken();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Failed to apply action");
    } finally {
      setSubmitting(false);
    }
  }

  // Same escalation threshold as the backend (moderationService.js) —
  // surfaced here just as a visual cue for the moderator, not
  // recomputed logic this drawer relies on for correctness.
  const priorReportCount = history?.reportsReceived?.length ?? null;

  return (
    <div className="drawer-scrim" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div className="drawer-title">Report detail</div>
            <div className="mono drawer-id">{report.id}</div>
          </div>
          <button className="drawer-close" onClick={onClose}>✕</button>
        </div>

        <section className="drawer-section">
          <div className="kv-row"><span className="kv-key">Target</span><span>{report.targetType} · <span className="mono">{report.targetId}</span></span></div>
          <div className="kv-row"><span className="kv-key">Reported user</span><span>{report.targetUser?.name} <span className="mono">({report.targetUserId})</span></span></div>
          <div className="kv-row"><span className="kv-key">Reason</span><span>{report.reason}</span></div>
          {report.detail && <div className="kv-row"><span className="kv-key">Detail</span><span>{report.detail}</span></div>}
          <div className="kv-row"><span className="kv-key">Filed by</span><span>{report.reporter?.name}</span></div>
          <div className="kv-row"><span className="kv-key">Filed at</span><span>{formatDate(report.createdAt)}</span></div>
          {priorReportCount !== null && (
            <div className="kv-row">
              <span className="kv-key">Reports against user</span>
              <span className={priorReportCount >= 3 ? "flag-text" : ""}>
                {priorReportCount} total{priorReportCount >= 3 ? " — escalation threshold met" : ""}
              </span>
            </div>
          )}
        </section>

        <section className="drawer-section">
          <div className="section-label">Standing history</div>
          {historyError ? (
            <div className="banner banner-error">{historyError}</div>
          ) : history === null ? (
            <div className="loading-text">Loading…</div>
          ) : history.actionsReceived.length === 0 ? (
            <div className="empty-inline">No prior moderation actions against this user.</div>
          ) : (
            <ul className="history-list">
              {history.actionsReceived.map((a) => (
                <li key={a.id} className="history-item">
                  <span className="history-action">{a.actionType}</span>
                  <span className="history-note">{a.reasonNote}</span>
                  <span className="mono history-date">{formatDate(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="drawer-section drawer-action-section">
          <div className="section-label">Take action</div>
          <div className="action-options">
            {ACTION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className={`action-option ${actionType === opt.value ? "action-option-active" : ""}`}
                onClick={() => setActionType(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {actionType === "SUSPENDED" && (
            <label className="field">
              <span className="field-label">Suspension length (days)</span>
              <input
                type="number"
                min="1"
                className="field-input"
                value={suspensionDays}
                onChange={(e) => setSuspensionDays(e.target.value)}
              />
            </label>
          )}

          <label className="field">
            <span className="field-label">Reason note (required, visible in audit history)</span>
            <textarea
              className="field-input field-textarea"
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              placeholder="What you found and why this action"
              rows={3}
            />
          </label>

          {submitError && <div className="banner banner-error">{submitError}</div>}

          <button
            className="submit-button"
            disabled={!actionType || !reasonNote.trim() || submitting}
            onClick={handleSubmit}
          >
            {submitting ? "Applying…" : "Apply action"}
          </button>
        </section>
      </div>
    </div>
  );
}
