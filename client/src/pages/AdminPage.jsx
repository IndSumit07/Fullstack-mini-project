import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi, faqApi } from "@/services/api";
import { CategoryBadge, EmptyState, RoleBadge } from "@/components/ui/Alert";
import { ShieldCheck, Check, Users } from "lucide-react";
import toast from "react-hot-toast";

const AdminPage = () => {
  const queryClient = useQueryClient();
  const [selectedSections, setSelectedSections] = useState({});
  const [editedAnswers, setEditedAnswers] = useState({});

  const { data: statsData } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: adminApi.getStats,
  });

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: faqApi.getSections,
  });

  const { data: pendingData, isLoading: loadingPending } = useQuery({
    queryKey: ["pending-review-queries"],
    queryFn: () => adminApi.getPendingReviewQueries({ limit: 20 }),
  });

  const { data: usersData } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminApi.getUsers({ limit: 20 }),
  });

  const publishMutation = useMutation({
    mutationFn: ({ queryId, payload }) => adminApi.publishQueryToFAQ(queryId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pending-review-queries"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast.success("Published to FAQ knowledge base!");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Failed to publish FAQ"),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }) => adminApi.updateUserRole(userId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("User role updated");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Failed to update role"),
  });

  const pendingQueries = pendingData?.queries || [];
  const users = usersData?.data || [];
  const defaultSectionId = sections[0]?._id || "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Admin Review & Management</h1>
        <p className="text-sm text-stone-500 mt-1">
          Review expired/answered queries, publish verified FAQs, and manage contributor roles.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-xs font-semibold uppercase text-stone-400">Published FAQs</p>
          <p className="text-3xl font-bold text-teal-600 mt-2">
            {statsData?.faqs?.published ?? 0}
          </p>
        </div>
        <div className="card">
          <p className="text-xs font-semibold uppercase text-stone-400">Pending Review</p>
          <p className="text-3xl font-bold text-amber-600 mt-2">
            {pendingQueries.length}
          </p>
        </div>
        <div className="card">
          <p className="text-xs font-semibold uppercase text-stone-400">Active Users</p>
          <p className="text-3xl font-bold text-stone-900 mt-2">{users.length}</p>
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-teal-600" />
          Pending Review Queue
        </h2>

        {loadingPending ? (
          <div className="skeleton h-28 rounded-xl" />
        ) : pendingQueries.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No queries waiting for review"
            description="Expired queries with contributor answers will appear here for FAQ publishing."
          />
        ) : (
          <div className="space-y-4">
            {pendingQueries.map((q) => {
              const draft = editedAnswers[q._id] ?? q.aiSynthesizedAnswer ?? q.answers?.[0]?.answer ?? "";
              const sectionId = selectedSections[q._id] || defaultSectionId;
              return (
                <div key={q._id} className="p-4 rounded-xl border border-stone-200 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={q.category} />
                    <span className="badge badge-slate">
                      {q.answers?.length || 0} response(s)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-stone-900">{q.question}</h3>
                  <textarea
                    rows={3}
                    value={draft}
                    onChange={(e) =>
                      setEditedAnswers((prev) => ({ ...prev, [q._id]: e.target.value }))
                    }
                    className="input-field"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <select
                      value={sectionId}
                      onChange={(e) =>
                        setSelectedSections((prev) => ({ ...prev, [q._id]: e.target.value }))
                      }
                      className="input-field max-w-xs"
                    >
                      {sections.map((sec) => (
                        <option key={sec._id} value={sec._id}>
                          {sec.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!sectionId || draft.trim().length < 20 || publishMutation.isPending}
                      onClick={() =>
                        publishMutation.mutate({
                          queryId: q._id,
                          payload: {
                            answer: draft.trim(),
                            category: q.category,
                            sectionId,
                            responseId: q.answers?.[0]?._id || null,
                          },
                        })
                      }
                      className="btn-primary text-xs"
                    >
                      <Check className="w-4 h-4" />
                      Publish as FAQ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
          <Users className="w-5 h-5 text-teal-600" />
          User Role Management
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-stone-200 text-xs text-stone-400 uppercase">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Rep</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="py-2.5 pr-4 font-medium text-stone-800">{u.name}</td>
                  <td className="py-2.5 pr-4"><RoleBadge role={u.role} /></td>
                  <td className="py-2.5 pr-4 text-stone-600">{u.reputation || 0}</td>
                  <td className="py-2.5">
                    <select
                      value={u.role}
                      onChange={(e) => roleMutation.mutate({ userId: u._id, role: e.target.value })}
                      className="input-field py-1 px-2 text-xs max-w-[140px]"
                    >
                      <option value="user">user</option>
                      <option value="contributor">contributor</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminPage;
