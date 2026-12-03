import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { contributorApi } from "@/services/api";
import { CategoryBadge, StatusBadge, EmptyState } from "@/components/ui/Alert";
import { MessageSquare, CheckCircle2, Send } from "lucide-react";
import toast from "react-hot-toast";

const ContributionsPage = () => {
  const queryClient = useQueryClient();
  const [draftAnswers, setDraftAnswers] = useState({});

  const { data: responses = [], isLoading } = useQuery({
    queryKey: ["my-responses"],
    queryFn: () => contributorApi.myResponses({ limit: 30 }),
  });

  const answerMutation = useMutation({
    mutationFn: ({ queryId, answer }) => contributorApi.answer(queryId, answer),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-responses"] });
      toast.success("Answer submitted! +5 reputation earned");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Failed to submit answer"),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">My Contributions</h1>
        <p className="text-sm text-stone-500 mt-1">
          Complete answers you accepted from the live feed and track accepted solutions.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card skeleton h-28" />)}
        </div>
      ) : responses.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={MessageSquare}
            title="No contributions yet"
            description="Accept open questions from the Live Feed to share your expertise and earn reputation."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {responses.map((item) => {
            const q = item.query;
            const queryId = q?._id || item.query;
            const needsAnswer = !item.answer && !item.skipped && q && !["completed", "expired", "rejected"].includes(q.status);
            return (
              <div key={item._id} className="card space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {q?.category && <CategoryBadge category={q.category} />}
                  {q?.status && <StatusBadge status={q.status} />}
                  {item.accepted && (
                    <span className="badge badge-green">
                      <CheckCircle2 className="w-3 h-3" /> Accepted (+10 rep)
                    </span>
                  )}
                  {item.skipped && <span className="badge badge-slate">Skipped</span>}
                </div>

                <h3 className="text-base font-semibold text-stone-900">
                  {q?.question || "Question unavailable"}
                </h3>

                {item.answer ? (
                  <p className="text-sm text-stone-700 bg-stone-50 p-3 rounded-lg border border-stone-200">
                    {item.answer}
                  </p>
                ) : needsAnswer ? (
                  <div className="space-y-2 pt-2">
                    <textarea
                      rows={3}
                      value={draftAnswers[queryId] || ""}
                      onChange={(e) =>
                        setDraftAnswers((prev) => ({ ...prev, [queryId]: e.target.value }))
                      }
                      placeholder="Write a clear, helpful answer (minimum 10 characters)..."
                      className="input-field"
                    />
                    <button
                      type="button"
                      disabled={
                        answerMutation.isPending ||
                        (draftAnswers[queryId] || "").trim().length < 10
                      }
                      onClick={() =>
                        answerMutation.mutate({
                          queryId,
                          answer: (draftAnswers[queryId] || "").trim(),
                        })
                      }
                      className="btn-primary text-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Submit Answer
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ContributionsPage;
