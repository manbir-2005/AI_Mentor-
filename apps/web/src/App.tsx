import { Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { MarketingLayout } from "./components/MarketingLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ClassroomPage } from "./pages/ClassroomPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LandingPage } from "./pages/LandingPage";
import { LessonPage } from "./pages/LessonPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { PathsPage } from "./pages/PathsPage";
import { PerformancePage } from "./pages/PerformancePage";
import { PracticePage } from "./pages/PracticePage";
import { QuizPage } from "./pages/QuizPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResourcesPage } from "./pages/ResourcesPage";
import { RolesPage } from "./pages/RolesPage";
import { SettingsPage } from "./pages/SettingsPage";

export function App() {
  return (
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
  );
}
