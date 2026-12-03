import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { notificationApi } from "@/services/api";
import { useNotificationStore } from "@/store/notificationStore";
import { EmptyState } from "@/components/ui/Alert";
import { Bell, CheckCheck, Sparkles } from "lucide-react";
import toast from "react-hot-toast";

const NotificationsPage = () => {
  const queryClient = useQueryClient();
  const { setNotifications, markAllRead: markStoreAllRead } = useNotificationStore();

  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationApi.getAll({ limit: 30 }),
  });

  useEffect(() => {
    if (data?.notifications) {
      setNotifications(data.notifications, data.unreadCount || 0);
    }
  }, [data, setNotifications]);

  const markAllMutation = useMutation({
    mutationFn: notificationApi.markAllRead,
    onSuccess: () => {
      markStoreAllRead();
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("All notifications marked as read");
    },
  });

  const markOneMutation = useMutation({
    mutationFn: (id) => notificationApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const notifications = data?.notifications || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Notifications</h1>
          <p className="text-sm text-stone-500 mt-1">
            Expertise-matched queries, accepted answers, and FAQ updates.
          </p>
        </div>
        {notifications.some((n) => !n.read) && (
          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending}
            className="btn-ghost border border-stone-200 text-xs"
          >
            <CheckCheck className="w-4 h-4 text-teal-600" />
            Mark all read
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card skeleton h-20" />)}
        </div>
      ) : notifications.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Bell}
            title="You're all caught up"
            description="Notifications for matched questions and published answers will appear here."
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n._id}
              onClick={() => !n.read && markOneMutation.mutate(n._id)}
              className={`card cursor-pointer transition-all ${
                n.read ? "bg-white" : "bg-teal-50/50 border-teal-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {n.type === "expert_match" && (
                      <span className="badge badge-green">
                        <Sparkles className="w-3 h-3" /> Expertise Match
                      </span>
                    )}
                    <span className="text-[11px] uppercase font-semibold text-stone-400">
                      {n.type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-stone-800">{n.message}</p>
                </div>
                {!n.read && <span className="w-2.5 h-2.5 rounded-full bg-teal-600 shrink-0 mt-1.5" />}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
