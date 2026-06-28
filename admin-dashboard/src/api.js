// ---------------------------------------------------------------------------
// API client for obees-backend's moderation routes, from the admin
// dashboard's perspective. Mirrors the mobile app's apiClient.js in
// shape (same endpoints, same stub-auth headers) but is its own file
// since this runs in a browser, not React Native — no Platform.select,
// no AsyncStorage, etc.
//
// Like the backend's own README says: the x-user-id/x-is-moderator
// header scheme is a placeholder both sides agree on for local
// development. A real deployment needs a real login screen issuing a
// real session token here, not a typed-in moderator ID.
// ---------------------------------------------------------------------------

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = "GET", body, moderatorId } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (moderatorId) {
    headers["x-user-id"] = moderatorId;
    headers["x-is-moderator"] = "true";
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Couldn't reach the server — check it's running and reachable.", 0);
  }

  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body to parse
  }

  if (!response.ok) {
    throw new ApiError(data?.message || data?.error || `Request failed (${response.status})`, response.status);
  }

  return data;
}

export const api = {
  getQueue({ moderatorId, status = "OPEN", limit = 50 }) {
    return request(`/moderation/queue?status=${status}&limit=${limit}`, { moderatorId });
  },
  getUserHistory({ moderatorId, targetUserId }) {
    return request(`/moderation/users/${targetUserId}/history`, { moderatorId });
  },
  applyAction({ moderatorId, actionType, targetUserId, reportId, reasonNote, suspensionDays }) {
    return request("/moderation/actions", {
      method: "POST",
      moderatorId,
      body: { actionType, targetUserId, reportId, reasonNote, suspensionDays },
    });
  },
  getAppeals({ moderatorId, status = "PENDING" }) {
    return request(`/moderation/appeals?status=${status}`, { moderatorId });
  },
  resolveAppeal({ moderatorId, appealId, granted, reviewNote }) {
    return request(`/moderation/appeals/${appealId}/resolve`, {
      method: "POST",
      moderatorId,
      body: { granted, reviewNote },
    });
  },
};

export { ApiError };
