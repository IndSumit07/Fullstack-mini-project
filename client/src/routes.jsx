import { Navigate, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { AppLayout } from "@/layouts/AppLayout";
import DashboardLayout from "@/components/layout/DashboardLayout";
import HomePage from "@/pages/HomePage";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import FaqsPage from "@/pages/FaqsPage";
import DashboardPage from "@/pages/DashboardPage";
import ContributionsPage from "@/pages/ContributionsPage";
import NotificationsPage from "@/pages/NotificationsPage";
import AdminPage from "@/pages/AdminPage";
import AskQueryPage from "@/pages/AskQueryPage";
import LeaderboardPage from "@/pages/LeaderboardPage";
import LiveFeedPage from "@/pages/LiveFeedPage";
import ProfilePage from "@/pages/ProfilePage";

const ProtectedRoute = ({ children, roles }) => {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <AppLayout>{children}</AppLayout>;
};

const PublicShell = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  if (isAuthenticated) {
    return <AppLayout>{children}</AppLayout>;
  }
  return children;
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        path="/faqs"
        element={
          <PublicShell>
            <FaqsPage />
          </PublicShell>
        }
      />
      <Route
        path="/ask"
        element={
          <PublicShell>
            <AskQueryPage />
          </PublicShell>
        }
      />
      <Route
        path="/feed"
        element={
          <PublicShell>
            <LiveFeedPage />
          </PublicShell>
        }
      />
      <Route
        path="/leaderboard"
        element={
          <PublicShell>
            <LeaderboardPage />
          </PublicShell>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/contributor"
        element={
          <ProtectedRoute>
            <ContributionsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/contributions"
        element={
          <ProtectedRoute>
            <ContributionsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["admin"]}>
            <AdminPage />
          </ProtectedRoute>
        }
      />

      <Route element={<DashboardLayout />}>
        <Route path="/overview" element={<Navigate to="/dashboard" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default AppRoutes;
