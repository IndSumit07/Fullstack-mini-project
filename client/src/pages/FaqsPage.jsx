import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { faqApi, CATEGORY_OPTIONS } from "@/services/api";
import { SearchBar, Pagination } from "@/components/ui/SearchBar";
import { CategoryBadge, EmptyState } from "@/components/ui/Alert";
import { useAuthStore } from "@/store/authStore";
import { ThumbsUp, ThumbsDown, BookOpen, Eye, ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";

const FaqsPage = () => {
  const { isAuthenticated } = useAuthStore();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["faqs", { searchQuery, category, page }],
    queryFn: async () => {
      if (searchQuery.length >= 2) {
        const res = await faqApi.search({ q: searchQuery, category: category || undefined, page, limit: 12 });
        return { items: res.data || [], pagination: res.pagination };
      }
      const res = await faqApi.getAll({ category: category || undefined, page, limit: 12 });
      return { items: res.data || [], pagination: res.pagination };
    },
  });

  const voteMutation = useMutation({
    mutationFn: ({ id, type }) => faqApi.vote(id, type),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["faqs"] });
      toast.success("Vote recorded");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Sign in to vote"),
  });

  const items = data?.items || [];
  const totalPages = data?.pagination?.totalPages || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Knowledge Base FAQs</h1>
          <p className="text-sm text-stone-500 mt-1">
            Community-verified answers on internships, placements, DSA, and resumes.
          </p>
        </div>
      </div>

      <div className="card space-y-4">
        <SearchBar
          placeholder="Search FAQs by keyword (e.g., resume, internship, DSA)..."
          onSearch={(val) => {
            setSearchQuery(val);
            setPage(1);
          }}
        />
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

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card skeleton h-24" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={BookOpen}
            title="No matching FAQs found"
            description="Try a different search term or ask our AI assistant to get help."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((faq) => {
            const isOpen = expandedId === faq._id;
            return (
              <div key={faq._id} className="card card-hover">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : faq._id)}
                  className="w-full text-left flex items-start justify-between gap-4"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CategoryBadge category={faq.category} />
                      {faq.section?.title && (
                        <span className="badge badge-slate">{faq.section.title}</span>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs text-stone-400">
                        <Eye className="w-3.5 h-3.5" /> {faq.views || 0}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-stone-900">{faq.title}</h3>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5 text-stone-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-stone-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-stone-100 space-y-4">
                    <p className="text-sm text-stone-700 whitespace-pre-line leading-relaxed">
                      {faq.answer}
                    </p>
                    <div className="flex items-center justify-between pt-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(faq.tags || []).map((tag) => (
                          <span key={tag} className="text-[11px] px-2 py-0.5 rounded bg-stone-100 text-stone-600">
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!isAuthenticated || voteMutation.isPending}
                          onClick={() => voteMutation.mutate({ id: faq._id, type: "up" })}
                          className="btn-ghost px-2.5 py-1 text-xs border border-stone-200"
                          title={isAuthenticated ? "Helpful" : "Sign in to vote"}
                        >
                          <ThumbsUp className="w-3.5 h-3.5 text-teal-600" />
                          {faq.upvotes || 0}
                        </button>
                        <button
                          type="button"
                          disabled={!isAuthenticated || voteMutation.isPending}
                          onClick={() => voteMutation.mutate({ id: faq._id, type: "down" })}
                          className="btn-ghost px-2.5 py-1 text-xs border border-stone-200"
                          title={isAuthenticated ? "Not helpful" : "Sign in to vote"}
                        >
                          <ThumbsDown className="w-3.5 h-3.5 text-stone-500" />
                          {faq.downvotes || 0}
                        </button>
                      </div>
                    </div>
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

export default FaqsPage;
