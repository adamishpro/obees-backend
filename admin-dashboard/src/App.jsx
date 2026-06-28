import React, { useState } from "react";
import { QueueView } from "./views/QueueView.jsx";
import { AppealsView } from "./views/AppealsView.jsx";
import "./app.css";

const NAV_ITEMS = [
  { key: "queue", label: "Report queue" },
  { key: "appeals", label: "Appeals" },
];

export default function App() {
  const [moderatorId, setModeratorId] = useState(() => localStorage.getItem("obees_moderator_id") || "");
  const [moderatorIdInput, setModeratorIdInput] = useState("");
  const [activeView, setActiveView] = useState("queue");

  // Stub login — see api.js's own note: this is a placeholder for a real
  // session, not real auth. It exists so the rest of this app has a
  // moderatorId to send with every request, matching the backend's
  // current x-user-id stub.
  if (!moderatorId) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="login-mark">OBEES</div>
          <h1 className="login-title">Moderation console</h1>
          <p className="login-sub">Enter your moderator ID to continue.</p>
          <input
            className="login-input"
            placeholder="moderator user id"
            value={moderatorIdInput}
            onChange={(e) => setModeratorIdInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && moderatorIdInput.trim()) {
                localStorage.setItem("obees_moderator_id", moderatorIdInput.trim());
                setModeratorId(moderatorIdInput.trim());
              }
            }}
            autoFocus
          />
          <button
            className="login-button"
            disabled={!moderatorIdInput.trim()}
            onClick={() => {
              localStorage.setItem("obees_moderator_id", moderatorIdInput.trim());
              setModeratorId(moderatorIdInput.trim());
            }}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <nav className="rail">
        <div className="rail-mark">OBEES</div>
        <div className="rail-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              className={`rail-item ${activeView === item.key ? "rail-item-active" : ""}`}
              onClick={() => setActiveView(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="rail-footer">
          <div className="rail-moderator mono">{moderatorId}</div>
          <button
            className="rail-signout"
            onClick={() => {
              localStorage.removeItem("obees_moderator_id");
              setModeratorId("");
            }}
          >
            Switch moderator
          </button>
        </div>
      </nav>

      <main className="content">
        {activeView === "queue" ? (
          <QueueView moderatorId={moderatorId} />
        ) : (
          <AppealsView moderatorId={moderatorId} />
        )}
      </main>
    </div>
  );
}
