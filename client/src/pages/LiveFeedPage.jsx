import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryApi, contributorApi, CATEGORY_OPTIONS } from "@/services/api";
import { useAuthStore } from "@/store/authStore";
import { useFeedStore } from "@/store/feedStore";
import { CategoryBadge, StatusBadge, EmptyState } from "@/components/ui/Alert";
import { CountdownTimer } from "@/components/ui/CountdownTimer";
import { Pagination } from "@/components/ui/SearchBar";
import { Zap, Sparkles, Check, Send, Flag, SkipForward } from "lucide-react";
import toast from "react-hot-toast";

const LiveFeedPage = () => {
  const { user, isAuthenticated } = useAuthStore();
  const { queries: storeQueries, setQueries } = useFeedStore();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState("");
  const [matchedForMe, setMatchedForMe] = useState(false);
  const [page, setPage] = useState(1);
  const [answeringId, setAnsweringId] = useState(null);
  const [answerDraft, setAnswerDraft] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["feed", { category, matchedForMe, page }],
    queryFn: () =>
      queryApi.getFeed({
        category: category || undefined,
        matchedForMe: matchedForMe && isAuthenticated ? true : undefined,
        page,
        limit: 12,
      }),
  });

  useEffect(() => {
    if (data?.data) {
      setQueries(data.data);
    }
  }, [data, setQueries]);

  const acceptMutation = useMutation({
    mutationFn: (queryId) => contributorApi.accept(queryId),
    onSuccess: (_, queryId) => {
      setAnsweringId(queryId);
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast.success("Query accepted! Write your answer below.");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Could not accept query"),
  });

  const answerMutation = useMutation({
    mutationFn: ({ queryId, answer }) => contributorApi.answer(queryId, answer),
    onSuccess: () => {
      setAnsweringId(null);
      setAnswerDraft("");
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast.success("Answer submitted! +5 reputation earned.");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Could not submit answer"),
  });

  const skipMutation = useMutation({
    mutationFn: (queryId) => contributorApi.skip(queryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast("Query skipped");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Could not skip query"),
  });

  const flagMutation = useMutation({
    mutationFn: (queryId) => contributorApi.flag(queryId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      toast(res.flagged ? "Query flagged" : "Flag removed");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Could not flag query"),
  });

  const feedItems = storeQueries.length > 0 || !data?.data ? storeQueries : data.data;
  const totalPages = data?.pagination?.totalPages || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
            <Zap className="w-6 h-6 text-teal-600" />
            Live Contributor Feed
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Auto-categorized student questions routed to matching experts in real time.
          </p>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => {
              setMatchedForMe((prev) => !prev);
              setPage(1);
            }}
            className={`px-4 py-2 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-all self-start ${
              matchedForMe
                ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                : "bg-white text-stone-700 border-stone-200 hover:border-teal-400"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Matched to My Expertise
          </button>
        )}
      </div>

      {/* Category filters */}
      <div className="card">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setCategory(""); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
              category === ""
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-600 border-stone-200 hover:border-stone-300"
            }`}
          >
            All Categories
          </button>
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { setCategory(opt.value); setPage(1); }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                category === opt.value
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-stone-600 border-stone-200 hover:border-teal-400"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Feed Cards */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="card skeleton h-32" />)}
        </div>
      ) : feedItems.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Zap}
            title={matchedForMe ? "No matched queries right now" : "No open queries in the feed"}
            description={
              matchedForMe
                ? "Add more expertise tags in your Profile or switch to All Categories."
                : "New student questions appear here live as they are submitted."
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {feedItems.map((q) => {
            const qId = q._id || q.queryId;
            const creatorId = q.creator?._id || q.creator;
            const isOwn = user?.id && creatorId?.toString() === user.id;
            const isMatched =
              user?.id &&
              (q.matchedExperts || []).some(
                (exp) => (exp._id || exp)?.toString() === user.id,
              );
            const alreadyAccepted =
              user?.id &&
              (q.acceptedContributors || []).some(
                (id) => (id._id || id)?.toString() === user.id,
              );

            return (
              <div
                key={qId}
                className={`card space-y-3 ${
                  isMatched ? "border-teal-300 bg-teal-50/20" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={q.category} />
                    <StatusBadge status={q.status || "open"} />
                    {isMatched && (
                      <span className="badge badge-green">
                        <Sparkles className="w-3 h-3" /> Matched to You
                      </span>
                    )}
                    {q.escalatedFromRag && (
                      <span className="badge badge-purple">Escalated from AI</span>
                    )}
                    <span className="text-xs text-stone-400">
                      {q.responseCount || 0} response{(q.responseCount || 0) === 1 ? "" : "s"}
                    </span>
                  </div>
                  {q.deadline && <CountdownTimer deadline={q.deadline} compact />}
                </div>

                <h3 className="text-base font-semibold text-stone-900">{q.question}</h3>

                {isAuthenticated && !isOwn && (
                  <div className="pt-2 border-t border-stone-100 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {!alreadyAccepted && answeringId !== qId && (
                        <button
                          type="button"
                          disabled={acceptMutation.isPending}
                          onClick={() => acceptMutation.mutate(qId)}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept & Answer
                        </button>
                      )}
                      {(alreadyAccepted || answeringId === qId) && answeringId !== qId && (
                        <button
                          type="button"
                          onClick={() => setAnsweringId(qId)}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          Write Answer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => skipMutation.mutate(qId)}
                        className="btn-ghost py-1.5 px-2.5 text-xs border border-stone-200"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => flagMutation.mutate(qId)}
                        className="btn-ghost py-1.5 px-2.5 text-xs border border-stone-200 text-red-600 hover:bg-red-50"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Flag ({q.flagCount || 0})
                      </button>
                    </div>

                    {answeringId === qId && (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={answerDraft}
                          onChange={(e) => setAnswerDraft(e.target.value)}
                          placeholder="Share a clear, actionable answer (10+ characters)..."
                          className="input-field"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={answerDraft.trim().length < 10 || answerMutation.isPending}
                            onClick={() =>
                              answerMutation.mutate({ queryId: qId, answer: answerDraft.trim() })
                            }
                            className="btn-primary py-1.5 px-3 text-xs"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Submit Answer
                          </button>
                          <button
                            type="button"
                            onClick={() => { setAnsweringId(null); setAnswerDraft(""); }}
                            className="btn-ghost py-1.5 px-3 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
    </div>
  );
};

export default LiveFeedPage;
