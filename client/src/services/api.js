import api from "@/lib/axios";

const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api/v1`
  : "/api/v1";

export const CATEGORY_OPTIONS = [
  { value: "internship", label: "Internship" },
  { value: "placement", label: "Placement" },
  { value: "resume", label: "Resume" },
  { value: "dsa", label: "DSA" },
  { value: "coding-interview", label: "Coding Interview" },
  { value: "career", label: "Career" },
  { value: "general", label: "General" },
];

export const authApi = {
  getMe: async () => (await api.get("/auth/me")).data.data.user,
  updateProfile: async (payload) =>
    (await api.patch("/auth/profile", payload)).data.data.user,
  changePassword: async (payload) =>
    (await api.patch("/auth/change-password", payload)).data,
};

export const faqApi = {
  getAll: async (params) => (await api.get("/faqs", { params })).data,
  getById: async (id) => (await api.get(`/faqs/${id}`)).data.data.faq,
  search: async (params) => (await api.get("/faqs/search", { params })).data,
  resolve: async (question) =>
    (await api.post("/faqs/resolve", { question })).data.data,
  vote: async (id, type) =>
    (await api.post(`/faqs/${id}/vote`, { type })).data.data.faq,
  getStats: async () => (await api.get("/faqs/stats")).data.data.stats,
  getSections: async () => (await api.get("/sections")).data.data.sections,
};

export const queryApi = {
  ask: async (question, history = []) =>
    (await api.post("/queries/ask", { question, history })).data.data,

  /**
   * Streams SSE events (metadata, token, done, error) from POST /api/v1/queries/ask/stream.
   */
  streamAsk: async (
    { question, history = [] },
    { onMetadata, onToken, onDone, onError, signal } = {},
  ) => {
    const token = localStorage.getItem("accessToken");
    const response = await fetch(`${API_BASE}/queries/ask/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: "include",
      body: JSON.stringify({ question, history }),
      signal,
    });

    if (!response.ok) {
      let message = "Failed to stream AI response";
      try {
        const errJson = await response.json();
        message = errJson.message || message;
      } catch {
        // Ignore JSON parse failure
      }
      throw new Error(message);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const dispatchFrame = (frame) => {
      const lines = frame.split("\n");
      let eventType = "message";
      const dataLines = [];
      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (!dataLines.length) return;
      const payload = JSON.parse(dataLines.join("\n"));
      if (eventType === "metadata") onMetadata?.(payload);
      else if (eventType === "token") onToken?.(payload.token || "");
      else if (eventType === "done") onDone?.(payload);
      else if (eventType === "error") onError?.(new Error(payload.message || "Stream error"));
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";
      for (const frame of frames) {
        if (frame.trim()) dispatchFrame(frame);
      }
    }

    if (buffer.trim()) {
      dispatchFrame(buffer);
    }
  },

  submit: async (payload) => (await api.post("/queries", payload)).data,
  getFeed: async (params) => (await api.get("/queries/feed", { params })).data,
  getMyQueries: async (params) =>
    (await api.get("/queries/my", { params })).data,
  getById: async (id) => (await api.get(`/queries/${id}`)).data.data.query,
  getResponses: async (id) =>
    (await api.get(`/queries/${id}/responses`)).data.data.responses,
  deleteMyQuery: async (id) => (await api.delete(`/queries/${id}`)).data,
};

export const contributorApi = {
  accept: async (queryId) =>
    (await api.post(`/contributors/queries/${queryId}/accept`)).data.data
      .response,
  answer: async (queryId, answer) =>
    (await api.post(`/contributors/queries/${queryId}/answer`, { answer })).data
      .data.response,
  skip: async (queryId) =>
    (await api.post(`/contributors/queries/${queryId}/skip`)).data,
  flag: async (queryId) =>
    (await api.post(`/contributors/queries/${queryId}/flag`)).data.data,
  myResponses: async (params) =>
    (await api.get("/contributors/my-responses", { params })).data.data
      .responses,
  getLeaderboard: async (params) =>
    (await api.get("/contributors/leaderboard", { params })).data,
  getBadges: async () =>
    (await api.get("/contributors/badges")).data.data.badges,
};

export const adminApi = {
  getStats: async () => (await api.get("/admin/stats")).data.data,
  getTopContributors: async () =>
    (await api.get("/admin/top-contributors")).data.data.contributors,
  getPendingReviewQueries: async (params) =>
    (await api.get("/admin/queries/pending-review", { params })).data.data,
  publishQueryToFAQ: async (queryId, payload) =>
    (await api.post(`/admin/queries/${queryId}/publish-faq`, payload)).data
      .data,
  getPendingFAQs: async (params) =>
    (await api.get("/admin/faqs/pending", { params })).data.data,
  approveFAQ: async (id, sectionId) =>
    (await api.post(`/admin/faqs/${id}/approve`, { sectionId })).data.data,
  rejectFAQ: async (id, reason) =>
    (await api.delete(`/admin/faqs/${id}/reject`, { data: { reason } })).data,
  createDirectFAQ: async (payload) =>
    (await api.post("/admin/faqs", payload)).data.data,
  getUsers: async (params) => (await api.get("/admin/users", { params })).data,
  updateUserRole: async (userId, role) =>
    (await api.patch(`/admin/users/${userId}/role`, { role })).data.data,
};

export const notificationApi = {
  getAll: async (params) =>
    (await api.get("/notifications", { params })).data.data,
  markAllRead: async () => (await api.post("/notifications/read-all")).data,
  markRead: async (id) => (await api.patch(`/notifications/${id}/read`)).data,
};
