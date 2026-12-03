import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { AuthLayout } from "@/layouts/AuthLayout";
import { LogIn } from "lucide-react";
import toast from "react-hot-toast";

const LoginPage = () => {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const res = await login({ email, password });
    if (res.success) {
      toast.success("Welcome back!");
      const currentUser = useAuthStore.getState().user;
      navigate(currentUser?.role === "admin" ? "/admin" : "/dashboard");
    } else {
      setError(res.message || "Invalid credentials");
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to ask questions, contribute answers, and track badges"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
            {error}
          </div>
        )}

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
            Password
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="input-field"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full justify-center py-2.5"
        >
          <LogIn className="w-4 h-4" />
          {isLoading ? "Signing in..." : "Sign In"}
        </button>

        <p className="text-center text-xs text-slate-500 pt-2">
          New to CSFAQs?{" "}
          <Link to="/register" className="text-teal-600 font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};

export default LoginPage;
