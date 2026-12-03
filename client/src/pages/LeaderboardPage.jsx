import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { contributorApi, CATEGORY_OPTIONS } from "@/services/api";
import { Pagination } from "@/components/ui/SearchBar";
import { EmptyState, RoleBadge } from "@/components/ui/Alert";
import { Trophy, Award, Medal, Star } from "lucide-react";

const TIER_STYLES = {
  platinum: "bg-indigo-50 text-indigo-700 border-indigo-200",
  gold: "bg-amber-50 text-amber-700 border-amber-200",
  silver: "bg-slate-100 text-slate-700 border-slate-300",
  bronze: "bg-orange-50 text-orange-700 border-orange-200",
};

const LeaderboardPage = () => {
  const [expertise, setExpertise] = useState("");
  const [page, setPage] = useState(1);

  const { data: leaderboardRes, isLoading } = useQuery({
    queryKey: ["leaderboard", { expertise, page }],
    queryFn: () =>
      contributorApi.getLeaderboard({
        expertise: expertise || undefined,
        page,
        limit: 15,
      }),
  });

  const { data: badgeCatalog = [] } = useQuery({
    queryKey: ["badge-catalog"],
    queryFn: contributorApi.getBadges,
  });

  const contributors = leaderboardRes?.data || [];
  const totalPages = leaderboardRes?.pagination?.totalPages || 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
          <Trophy className="w-6 h-6 text-amber-500" />
          Contributor Leaderboard
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Top domain experts ranked by reputation, accepted FAQ solutions, and milestone badges.
        </p>
      </div>

      {/* Expertise filter */}
      <div className="card">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => { setExpertise(""); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
              expertise === ""
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-600 border-stone-200 hover:border-stone-300"
            }`}
          >
            All Domains
          </button>
          {CATEGORY_OPTIONS.filter((c) => c.value !== "general").map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { setExpertise(opt.value); setPage(1); }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                expertise === opt.value
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-stone-600 border-stone-200 hover:border-teal-400"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rankings */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => <div key={i} className="card skeleton h-20" />)}
        </div>
      ) : contributors.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Trophy}
            title="No ranked contributors yet"
            description="Submit helpful answers in the Live Feed to climb the leaderboard and unlock badges."
          />
        </div>
      ) : (
        <div className="space-y-3">
          {contributors.map((person) => {
            const isTop3 = person.rank <= 3;
            return (
              <div
                key={person._id}
                className={`card card-hover flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  person.rank === 1 ? "border-amber-300 bg-amber-50/20" : ""
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                      person.rank === 1
                        ? "bg-amber-100 text-amber-700 border border-amber-300"
                        : person.rank === 2
                          ? "bg-slate-100 text-slate-700 border border-slate-300"
                          : person.rank === 3
                            ? "bg-orange-100 text-orange-700 border border-orange-300"
                            : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {isTop3 ? <Medal className="w-5 h-5" /> : `#${person.rank}`}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-stone-900">{person.name}</span>
                      <RoleBadge role={person.role} />
                      <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                        {person.reputation || 0} rep
                      </span>
                    </div>
                    {person.expertise?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {person.expertise.map((exp) => (
                          <span
                            key={exp}
                            className="text-[11px] font-medium px-2 py-0.5 rounded bg-stone-100 text-stone-600"
                          >
                            {exp}
                          </span>
                        ))}
                      </div>
                    )}
                    {person.badges?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {person.badges.map((badge) => (
                          <span
                            key={badge.id}
                            title={badge.description}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              TIER_STYLES[badge.tier] || TIER_STYLES.bronze
                            }`}
                          >
                            <Award className="w-3 h-3" />
                            {badge.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-6 text-xs text-stone-600 shrink-0 border-t md:border-t-0 pt-3 md:pt-0">
                  <div className="text-center">
                    <p className="font-bold text-base text-stone-900">{person.totalAnswers || 0}</p>
                    <p className="text-stone-400">Answers</p>
                  </div>
                  <div className="text-center">
                    <p className="font-bold text-base text-teal-600">{person.totalAccepted || 0}</p>
                    <p className="text-stone-400">Accepted</p>
                  </div>
                  <div className="text-center">
                    <p className="font-bold text-base text-stone-900">{person.acceptanceRate || 0}%</p>
                    <p className="text-stone-400">Accept Rate</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />

      {/* Milestone Badge Catalog */}
      {badgeCatalog.length > 0 && (
        <div className="card space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Star className="w-4 h-4 text-teal-600" />
            Available Milestone Badges
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {badgeCatalog.map((b) => (
              <div key={b.id} className="p-3 rounded-xl border border-stone-200 bg-stone-50/70 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-900">{b.label}</span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                      TIER_STYLES[b.tier] || TIER_STYLES.bronze
                    }`}
                  >
                    {b.tier}
                  </span>
                </div>
                <p className="text-xs text-stone-500">{b.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default LeaderboardPage;
