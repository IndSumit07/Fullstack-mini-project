import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { AuthLayout } from "@/layouts/AuthLayout";
import { CATEGORY_OPTIONS } from "@/services/api";
import { UserPlus } from "lucide-react";
import toast from "react-hot-toast";

const RegisterPage = () => {
  const navigate = useNavigate();
  const { register, isLoading } = useAuthStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [expertise, setExpertise] = useState([]);
  const [error, setError] = useState("");

  const toggleExpertise = (value) => {
    setExpertise((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : prev.length < 5
          ? [...prev, value]
          : prev,
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const res = await register({ name, email, password, expertise });
    if (res.success) {
      toast.success("Account created!");
      navigate("/dashboard");
    } else {
      setError(res.message || "Registration failed");
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Select your expertise areas to receive matching student questions"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Full Name
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aarav Sharma"
            className="input-field"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Email Address
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@gla.ac.in"
            className="input-field"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Password (8+ chars, 1 uppercase, 1 number)
          </label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="StrongPass1"
            className="input-field"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-2">
            Areas of Expertise (optional, up to 5)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_OPTIONS.filter((c) => c.value !== "general").map((cat) => {
              const selected = expertise.includes(cat.value);
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => toggleExpertise(cat.value)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                    selected
                      ? "bg-teal-600 text-white border-teal-600"
                      : "bg-white text-slate-600 border-slate-200 hover:border-teal-400"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full justify-center py-2.5"
        >
          <UserPlus className="w-4 h-4" />
          {isLoading ? "Creating account..." : "Create Account"}
        </button>

        <p className="text-center text-xs text-slate-500 pt-2">
          Already registered?{" "}
          <Link to="/login" className="text-teal-600 font-semibold hover:underline">
            Sign In
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};

export default RegisterPage;
