import { Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { MarketingLayout } from "./components/MarketingLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { lazy, Suspense } from "react";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RegisterPage } from "./pages/RegisterPage";

// Route-based code splitting: a visitor downloads only the page they open; signed-in pages load on first visit.
const ClassroomPage = lazy(() => import("./pages/ClassroomPage").then((m) => ({ default: m.ClassroomPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const LessonPage = lazy(() => import("./pages/LessonPage").then((m) => ({ default: m.LessonPage })));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage })));
const PathsPage = lazy(() => import("./pages/PathsPage").then((m) => ({ default: m.PathsPage })));
const PerformancePage = lazy(() => import("./pages/PerformancePage").then((m) => ({ default: m.PerformancePage })));
const PracticePage = lazy(() => import("./pages/PracticePage").then((m) => ({ default: m.PracticePage })));
const QuizPage = lazy(() => import("./pages/QuizPage").then((m) => ({ default: m.QuizPage })));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage").then((m) => ({ default: m.ResourcesPage })));
const RolesPage = lazy(() => import("./pages/RolesPage").then((m) => ({ default: m.RolesPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));

export function App() {
  return (
    <Suspense fallback={<p className="page-loading" role="status">Loading…</p>}>
    <Routes>
      <Route element={<MarketingLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="courses" element={<PathsPage />} />
        <Route path="path" element={<PathsPage />} />
        <Route path="classroom" element={<ClassroomPage />} />
        <Route path="practice" element={<PracticePage />} />
        <Route path="performance" element={<PerformancePage />} />
        <Route path="resources" element={<ResourcesPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="onboarding" element={<OnboardingPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="quiz/:quizId" element={<QuizPage />} />
        <Route path="path/:pathId" element={<DashboardPage />} />
        <Route path="path/:pathId/lessons/:lessonId" element={<LessonPage />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
