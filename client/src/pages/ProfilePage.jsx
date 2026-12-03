import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";
import { authApi, CATEGORY_OPTIONS } from "@/services/api";
import { RoleBadge } from "@/components/ui/Alert";
import { Award, Save, User } from "lucide-react";
import toast from "react-hot-toast";

const ProfilePage = () => {
  const { user, updateUser } = useAuthStore();
  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [expertise, setExpertise] = useState(user?.expertise || []);

  const updateMutation = useMutation({
    mutationFn: (payload) => authApi.updateProfile(payload),
    onSuccess: (updatedUser) => {
      updateUser(updatedUser);
      toast.success("Profile & expertise updated!");
    },
    onError: (err) => toast.error(err.response?.data?.message || "Failed to update profile"),
  });

  const toggleExpertise = (value) => {
    setExpertise((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : prev.length < 10
          ? [...prev, value]
          : prev,
    );
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
          <User className="w-6 h-6 text-teal-600" />
          Profile & Expertise
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Configure your domains of expertise to get notified when matching student queries arrive.
        </p>
      </div>

      {/* Stats & Badges */}
      <div className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-100 border border-teal-200 flex items-center justify-center text-lg font-bold text-teal-700">
              {user?.name?.[0]?.toUpperCase() || "U"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-stone-900">{user?.name}</h2>
                <RoleBadge role={user?.role || "user"} />
              </div>
              <p className="text-xs text-stone-500">{user?.email}</p>
            </div>
          </div>
          <div className="flex gap-5 text-xs">
            <div className="text-center">
              <p className="text-lg font-bold text-teal-600">{user?.reputation || 0}</p>
              <p className="text-stone-400">Reputation</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-stone-900">{user?.totalAnswers || 0}</p>
              <p className="text-stone-400">Answers</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-stone-900">{user?.totalAccepted || 0}</p>
              <p className="text-stone-400">Accepted</p>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-stone-100">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400 mb-2">
            Earned Badges ({user?.badges?.length || 0})
          </p>
          {user?.badges?.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {user.badges.map((b) => (
                <span
                  key={b.id}
                  title={b.description}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                >
                  <Award className="w-3.5 h-3.5 text-amber-600" />
                  {b.label}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              Answer questions or add 2+ expertise areas to unlock your first milestone badges.
            </p>
          )}
        </div>
      </div>

      {/* Edit Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate({ name, bio, expertise });
        }}
        className="card space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1.5">
            Display Name
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1.5">
            Short Bio
          </label>
          <textarea
            rows={3}
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your internship, placement, or technical background..."
            className="input-field"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-2">
            Matched Expertise Categories (used for query routing)
          </label>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_OPTIONS.filter((c) => c.value !== "general").map((opt) => {
              const active = expertise.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleExpertise(opt.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    active
                      ? "bg-teal-600 text-white border-teal-600"
                      : "bg-white text-stone-600 border-stone-200 hover:border-teal-400"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="btn-primary text-sm"
        >
          <Save className="w-4 h-4" />
          {updateMutation.isPending ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
};

export default ProfilePage;
