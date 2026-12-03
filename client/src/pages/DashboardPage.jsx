import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryApi } from "@/services/api";
import { useAuthStore } from "@/store/authStore";
import { StatusBadge, CategoryBadge, EmptyState } from "@/components/ui/Alert";
import { CountdownTimer } from "@/components/ui/CountdownTimer";
import { MessageSquare, Trophy, Zap, Trash2, Sparkles } from "lucide-react";
import toast from "react-hot-toast";

const DashboardPage = () => {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["my-queries"],
    queryFn: () => queryApi.getMyQueries({ limit: 15 }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => queryApi.deleteMyQuery(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-queries"] });
      toast.success("Query deleted");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Failed to delete query"),
  });

  const queries = data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">
            Welcome, {user?.name || "Student"}
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Track your submitted questions, reputation, and unlocked badges.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/ask" className="btn-primary text-sm">
            <Sparkles className="w-4 h-4" />
            Ask AI Assistant
          </Link>
          <Link to="/leaderboard" className="btn-ghost border border-stone-200 text-sm">
            <Trophy className="w-4 h-4 text-amber-500" />
            Leaderboard
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
            Reputation Points
          </p>
          <p className="text-3xl font-bold text-teal-600 mt-2">{user?.reputation || 0}</p>
        </div>
        <div className="card">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
            Answers Submitted
          </p>
          <p className="text-3xl font-bold text-stone-900 mt-2">{user?.totalAnswers || 0}</p>
        </div>
        <div className="card">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
            Earned Badges
          </p>
          <p className="text-3xl font-bold text-amber-600 mt-2">{user?.badges?.length || 0}</p>
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900">My Submitted Queries</h2>
          <Link to="/feed" className="text-xs font-semibold text-teal-600 hover:underline flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" /> Browse Live Feed
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="skeleton h-20 rounded-xl" />
            ))}
          </div>
        ) : queries.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No queries submitted yet"
            description="Try asking the AI assistant first, or escalate an unanswered question to contributors."
            action={
              <Link to="/ask" className="btn-primary inline-flex text-sm">
                Ask a Question
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {queries.map((q) => (
              <div key={q._id} className="p-4 rounded-xl border border-stone-200 bg-stone-50/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={q.status} />
                    <CategoryBadge category={q.category} />
                    {q.escalatedFromRag && (
                      <span className="badge badge-purple">Escalated from AI</span>
                    )}
                    {q.matchedExperts?.length > 0 && (
                      <span className="badge badge-green">
                        {q.matchedExperts.length} Expert{q.matchedExperts.length > 1 ? "s" : ""} Matched
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {["open", "in-progress"].includes(q.status) && q.deadline && (
                      <CountdownTimer deadline={q.deadline} compact />
                    )}
                    {!["processing", "completed"].includes(q.status) && (
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(q._id)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Delete query"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm font-semibold text-stone-900">{q.question}</p>

                {q.resolvedAnswer && (
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200/70 text-xs text-stone-700">
                    <span className="font-bold text-teal-700 block mb-1">Published Answer:</span>
                    {q.resolvedAnswer}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
