import { useEffect, useRef } from "react";
import { queryClient } from "@/lib/queryClient";
import {
  getSocket,
  SOCKET_EVENTS,
  joinContributorFeed,
  joinAdminRoom,
} from "@/lib/socket";
import { useAuthStore } from "@/store/authStore";
import { useNotificationStore } from "@/store/notificationStore";
import { useFeedStore } from "@/store/feedStore";
import toast from "react-hot-toast";

/**
 * Global socket event listener hook.
 * Mount once at app level (in AppLayout) to wire up all realtime events.
 */
export const useSocketEvents = () => {
  const { user, updateUser } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const { addQuery, updateQuery, removeQuery } = useFeedStore();
  const registered = useRef(false);

  useEffect(() => {
    if (!user || registered.current) return;

    const socket = getSocket();
    if (!socket) return;

    registered.current = true;

    // Join appropriate rooms
    joinContributorFeed();
    if (user.role === "admin") {
      joinAdminRoom();
    }

    // ─── Live query feed ──────────────────────────────────────────
    socket.on(SOCKET_EVENTS.NEW_QUERY, (data) => {
      addQuery(data);
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast.custom(
        (t) => (
          <div
            className={`glass rounded-lg p-3 max-w-sm flex items-start gap-3 ${t.visible ? "animate-fade-in" : "opacity-0"}`}
          >
            <span className="text-blue-400 text-lg">📋</span>
            <div>
              <p className="text-sm font-medium text-stone-900">
                New Query Available
              </p>
              <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">
                {data.question}
              </p>
            </div>
          </div>
        ),
        { duration: 4000, position: "bottom-right" },
      );
    });

    socket.on(SOCKET_EVENTS.EXPERT_MATCHED_QUERY, (data) => {
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      addNotification({
        type: "expert_match",
        message: data.message || `New ${data.category} question matches your expertise`,
        metadata: { queryId: data.queryId },
        read: false,
        createdAt: new Date().toISOString(),
      });
      toast.success(`🎯 ${data.message || "Query matched to your expertise!"}`, {
        duration: 6000,
      });
    });

    // Patch response count / status live — do NOT remove from feed yet
    socket.on(SOCKET_EVENTS.QUERY_UPDATED, (data) => {
      updateQuery(data.queryId, {
        ...(data.responseCount !== undefined && {
          responseCount: data.responseCount,
        }),
        ...(data.status && { status: data.status }),
      });
    });

    // Only remove from the live feed when the window truly closes
    socket.on(SOCKET_EVENTS.QUERY_EXPIRED, (data) => {
      removeQuery(data.queryId);
      toast(`⏰ Query closed: "${data.question?.slice(0, 50)}"`, {
        duration: 4000,
      });
    });

    socket.on(SOCKET_EVENTS.QUERY_COMPLETED, (data) => {
      removeQuery(data.queryId);
    });

    socket.on(SOCKET_EVENTS.QUERY_FLAGGED, (data) => {
      updateQuery(data.queryId, { flagCount: data.flagCount });
    });

    socket.on(SOCKET_EVENTS.QUERY_REMOVED, (data) => {
      removeQuery(data.queryId);
      toast("⚑ Query removed for receiving too many flags.", {
        duration: 4000,
      });
    });

    // ─── FAQ events ───────────────────────────────────────────────
    socket.on(SOCKET_EVENTS.FAQ_PUBLISHED, (data) => {
      toast.success(`📖 New FAQ published: "${data.title?.slice(0, 50)}..."`, {
        duration: 5000,
      });
    });

    socket.on(SOCKET_EVENTS.FAQ_PENDING_REVIEW, (data) => {
      if (user.role === "admin") {
        queryClient.invalidateQueries({ queryKey: ["pending-review-queries"] });
        queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
        addNotification({
          type: "faq_draft",
          message: `New FAQ draft ready: "${data.title?.slice(0, 60)}"`,
          metadata: { faqId: data.faqId },
          read: false,
          createdAt: new Date().toISOString(),
        });
        toast.custom(
          (t) => (
            <div
              className={`glass rounded-lg p-3 max-w-sm ${t.visible ? "animate-fade-in" : "opacity-0"}`}
            >
              <p className="text-sm font-medium text-white">
                🎯 FAQ Ready for Review
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {data.title?.slice(0, 60)}
              </p>
            </div>
          ),
          { duration: 6000, position: "top-right" },
        );
      }
    });

    // ─── Admin notifications ──────────────────────────────────────
    socket.on(SOCKET_EVENTS.ADMIN_NOTIFICATION, (data) => {
      if (user.role === "admin") {
        queryClient.invalidateQueries({ queryKey: ["pending-review-queries"] });
        queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
        addNotification({
          ...data,
          read: false,
          createdAt: new Date().toISOString(),
        });
      }
    });

    // ─── User notifications ───────────────────────────────────────
    socket.on(SOCKET_EVENTS.USER_NOTIFICATION, (data) => {
      addNotification({
        ...data,
        read: false,
        createdAt: new Date().toISOString(),
      });
      toast.success(data.message, { duration: 5000 });
    });

    socket.on(SOCKET_EVENTS.CONTRIBUTOR_ANSWER_ACCEPTED, (data) => {
      addNotification({
        ...data,
        read: false,
        createdAt: new Date().toISOString(),
      });
      if (user) {
        const gain = Number(data?.reputationGained ?? 10);
        updateUser({ reputation: (user.reputation || 0) + gain });
      }
      toast.success(data.message, {
        duration: 6000,
        icon: "🎉",
        style: {
          border: "1px solid #0D9488",
          padding: "16px",
          color: "#0D9488",
        },
      });
    });

    return () => {
      socket.off(SOCKET_EVENTS.NEW_QUERY);
      socket.off(SOCKET_EVENTS.EXPERT_MATCHED_QUERY);
      socket.off(SOCKET_EVENTS.QUERY_UPDATED);
      socket.off(SOCKET_EVENTS.QUERY_EXPIRED);
      socket.off(SOCKET_EVENTS.QUERY_COMPLETED);
      socket.off(SOCKET_EVENTS.QUERY_FLAGGED);
      socket.off(SOCKET_EVENTS.QUERY_REMOVED);
      socket.off(SOCKET_EVENTS.FAQ_PUBLISHED);
      socket.off(SOCKET_EVENTS.FAQ_PENDING_REVIEW);
      socket.off(SOCKET_EVENTS.ADMIN_NOTIFICATION);
      socket.off(SOCKET_EVENTS.USER_NOTIFICATION);
      socket.off(SOCKET_EVENTS.CONTRIBUTOR_ANSWER_ACCEPTED);
      registered.current = false;
    };
  }, [user]);
};
