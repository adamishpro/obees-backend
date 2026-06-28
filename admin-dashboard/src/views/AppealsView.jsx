import React, { useEffect, useState, useCallback } from "react";
import { api, ApiError } from "../api.js";
import { EmptyState } from "../components/EmptyState.jsx";

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function AppealsView({ moderatorId }) {
  const [appeals, setAppeals] = useState(null);
  const [error, setError] = useState(null);
  const [reviewNotes, setReviewNotes] = useState({}); // appealId -> note text
  const [resolving, setResolving] = useState(null); // appealId currently submitting

  const loadAppeals = useCallback(async () => {
    setError(null);
    try {
      const data = await api.getAppeals({ moderatorId, status: "PENDING" });
      setAppeals(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load appeals");
    }
  }, [moderatorId]);

  useEffect(() => {
    loadAppeals();
  }, [loadAppeals]);

  async function handleResolve(appealId, granted) {
    setResolving(appealId);
    try {
      await api.resolveAppeal({ moderatorId, appealId, granted, reviewNote: reviewNotes[appealId]?.trim() });
      await loadAppeals();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to resolve appeal");
    } finally {
      setResolving(null);
    }
  }

  return (
    <div className="view">
      <header className="view-header">
        <div>
          <h1 className="view-title">Appeals</h1>
          <p className="view-sub">Pending appeals against moderation actions, oldest first.</p>
        </div>
      </header>

      {error && <div className="banner banner-error">{error}</div>}

      {appeals === null && !error ? (
        <div className="loading-text">Loading…</div>
      ) : appeals?.length === 0 ? (
        <EmptyState title="No pending appeals" body="Nothing waiting for review right now." />
      ) : (
        <div className="appeal-list">
          {appeals?.map((appeal) => (
            <div key={appeal.id} className="appeal-card">
              <div className="appeal-header">
                <div>
                  <div className="appeal-user">{appeal.user?.name}</div>
                  <div className="mono appeal-meta">
                    appealing {appeal.moderationAction?.actionType} · filed {formatDate(appeal.createdAt)}
                  </div>
                </div>
              </div>

              <div className="appeal-original-reason">
                <span className="kv-key">Original reason:</span> {appeal.moderationAction?.reasonNote}
              </div>

              <div className="appeal-explanation">
                <span className="kv-key">Their explanation:</span>
                <p>{appeal.explanation}</p>
              </div>

              <label className="field">
                <span className="field-label">Review note (optional)</span>
                <textarea
                  className="field-input field-textarea"
                  rows={2}
                  value={reviewNotes[appeal.id] || ""}
                  onChange={(e) => setReviewNotes((prev) => ({ ...prev, [appeal.id]: e.target.value }))}
                />
              </label>

              <div className="appeal-actions">
                <button
                  className="deny-button"
                  disabled={resolving === appeal.id}
                  onClick={() => handleResolve(appeal.id, false)}
                >
                  Deny
                </button>
                <button
                  className="grant-button"
                  disabled={resolving === appeal.id}
                  onClick={() => handleResolve(appeal.id, true)}
                >
                  {resolving === appeal.id ? "Submitting…" : "Grant — reverse action"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
