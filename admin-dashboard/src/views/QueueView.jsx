import React, { useEffect, useState, useCallback } from "react";
import { api, ApiError } from "../api.js";
import { ReportDetailDrawer } from "../components/ReportDetailDrawer.jsx";
import { EmptyState } from "../components/EmptyState.jsx";

const REASON_LABELS = {
  SPAM: "Spam",
  SCAM_OR_FRAUD: "Scam or fraud",
  HARASSMENT: "Harassment",
  HATE_SPEECH: "Hate speech",
  FAKE_LISTING: "Fake listing",
  ANIMAL_WELFARE_CONCERN: "Animal welfare",
  OTHER: "Other",
};

const TARGET_TYPE_LABELS = {
  CHAT_POST: "Chat post",
  MARKETPLACE_LISTING: "Listing",
  USER_PROFILE: "Profile",
};

// The signature element: a severity bar on the left edge of each row,
// derived directly from the report's own `priority` field rather than a
// decorative badge — calm green at priority 0 (first-time report, not
// yet escalated), through amber, to red once the same user has enough
// open reports in the escalation window to be flagged urgent. This
// literally encodes the schema's own escalation logic, not a separate
// visual category invented for the dashboard.
function severityColorFor(priority) {
  if (priority >= 2) return "var(--severity-high)";
  if (priority >= 1) return "var(--severity-mid)";
  return "var(--severity-low)";
}

function timeAgo(isoDate) {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function QueueView({ moderatorId }) {
  const [status, setStatus] = useState("OPEN");
  const [reports, setReports] = useState(null);
  const [error, setError] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);

  const loadQueue = useCallback(async () => {
    setError(null);
    try {
      const data = await api.getQueue({ moderatorId, status });
      setReports(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load queue");
    }
  }, [moderatorId, status]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  function handleActionTaken() {
    setSelectedReport(null);
    loadQueue();
  }

  return (
    <div className="view">
      <header className="view-header">
        <div>
          <h1 className="view-title">Report queue</h1>
          <p className="view-sub">Sorted by priority, then oldest first.</p>
        </div>
        <div className="status-tabs">
          {["OPEN", "REVIEWING", "UPHELD", "DISMISSED"].map((s) => (
            <button
              key={s}
              className={`status-tab ${status === s ? "status-tab-active" : ""}`}
              onClick={() => setStatus(s)}
            >
              {s}
            </button>
          ))}
        </div>
      </header>

      {error && <div className="banner banner-error">{error}</div>}

      {reports === null && !error ? (
        <div className="loading-text">Loading queue…</div>
      ) : reports?.length === 0 ? (
        <EmptyState
          title={`No ${status.toLowerCase()} reports`}
          body="Nothing here right now — check back later or switch tabs."
        />
      ) : (
        <table className="queue-table">
          <thead>
            <tr>
              <th></th>
              <th>Reported user</th>
              <th>Type</th>
              <th>Reason</th>
              <th>Filed</th>
              <th>Reporter</th>
            </tr>
          </thead>
          <tbody>
            {reports?.map((report) => (
              <tr key={report.id} className="queue-row" onClick={() => setSelectedReport(report)}>
                <td className="severity-cell">
                  <span className="severity-bar" style={{ background: severityColorFor(report.priority) }} />
                </td>
                <td>
                  <div className="queue-user">{report.targetUser?.name || "—"}</div>
                  <div className="mono queue-userid">{report.targetUserId}</div>
                </td>
                <td>{TARGET_TYPE_LABELS[report.targetType] || report.targetType}</td>
                <td>{REASON_LABELS[report.reason] || report.reason}</td>
                <td className="mono">{timeAgo(report.createdAt)}</td>
                <td>{report.reporter?.name || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selectedReport && (
        <ReportDetailDrawer
          report={selectedReport}
          moderatorId={moderatorId}
          onClose={() => setSelectedReport(null)}
          onActionTaken={handleActionTaken}
        />
      )}
    </div>
  );
}
