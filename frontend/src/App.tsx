import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom"
import { lazy, Suspense } from "react"

import "./index.css"
import { ProtectedRoute } from "./routes/protected-route"
import { ToolRoute } from "./routes/tool-route"
import { DashboardLayout } from "./layouts/dashboard-layout"
import { isPilotMode } from "./config/pilot"
import { PageLoadingFallback } from "./components/page-loading-fallback"

const LoginPage = lazy(() => import("./pages/login-page").then((module) => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import("./pages/register-page").then((module) => ({ default: module.RegisterPage })))
const legalPages = import("./pages/legal-pages")
const PrivacyPage = lazy(() => legalPages.then((module) => ({ default: module.PrivacyPage })))
const TermsPage = lazy(() => legalPages.then((module) => ({ default: module.TermsPage })))
const DashboardPage = lazy(() => import("./pages/dashboard-page").then((module) => ({ default: module.DashboardPage })))
const ProfessionalGuidancePage = lazy(() => import("./pages/professional-guidance-page").then((module) => ({ default: module.ProfessionalGuidancePage })))
const StudentsPage = lazy(() => import("./features/students/pages/students-page").then((module) => ({ default: module.StudentsPage })))
const StudentProfilePage = lazy(() => import("./features/students/pages/student-profile-page").then((module) => ({ default: module.StudentProfilePage })))
const AppointmentsPage = lazy(() => import("./features/appointments/pages/appointments-page").then((module) => ({ default: module.AppointmentsPage })))
const SettingsPage = lazy(() => import("./pages/settings-page").then((module) => ({ default: module.SettingsPage })))
const PasswordResetPage = lazy(() => import("./pages/password-reset-page").then((module) => ({ default: module.PasswordResetPage })))
const modulePages = import("./pages/module-pages")
const BehaviorRecordsPage = lazy(() => modulePages.then((module) => ({ default: module.BehaviorRecordsPage })))
const AssessmentsPage = lazy(() => modulePages.then((module) => ({ default: module.AssessmentsPage })))
const InterviewsPage = lazy(() => modulePages.then((module) => ({ default: module.InterviewsPage })))
const GoalsPage = lazy(() => modulePages.then((module) => ({ default: module.GoalsPage })))
const CaseStudiesPage = lazy(() => modulePages.then((module) => ({ default: module.CaseStudiesPage })))
const ReportsPage = lazy(() => modulePages.then((module) => ({ default: module.ReportsPage })))
const AnalyticsPage = lazy(() => modulePages.then((module) => ({ default: module.AnalyticsPage })))
const PilotFeedbackPage = lazy(() => import("./features/pilot-feedback/pages/pilot-feedback-page").then((module) => ({ default: module.PilotFeedbackPage })))
const AdminActivityPage = lazy(() => import("./pages/admin-activity-page").then((module) => ({ default: module.AdminActivityPage })))
const CaseStudyTemplatePage = lazy(() => import("./pages/case-study-template-page").then((module) => ({ default: module.CaseStudyTemplatePage })))
const AdminProfessionalsPage = lazy(() => import("./pages/admin-professionals-page").then((module) => ({ default: module.AdminProfessionalsPage })))

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/forgot-password" element={<PasswordResetPage />} />
          <Route path="/reset-password" element={<PasswordResetPage />} />

          <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
            <Route index element={<ToolRoute tool="dashboard"><DashboardPage /></ToolRoute>} />
            <Route path="orientacoes" element={<ToolRoute tool="dashboard"><ProfessionalGuidancePage /></ToolRoute>} />
            <Route path="students" element={<ToolRoute tool="students"><StudentsPage /></ToolRoute>} />
            <Route path="students/:id" element={<ToolRoute tool="students"><StudentProfilePage /></ToolRoute>} />
            <Route path="appointments" element={<ToolRoute tool="appointments"><AppointmentsPage /></ToolRoute>} />
            <Route path="behavior-records" element={<ToolRoute tool="behavior_records"><BehaviorRecordsPage /></ToolRoute>} />
            <Route path="assessments" element={<ToolRoute tool="assessments"><AssessmentsPage /></ToolRoute>} />
            <Route path="interviews" element={<ToolRoute tool="interviews"><InterviewsPage /></ToolRoute>} />
            <Route path="goals" element={<ToolRoute tool="goals"><GoalsPage /></ToolRoute>} />
            <Route path="case-studies" element={<ToolRoute tool="ai_case_studies"><CaseStudiesPage /></ToolRoute>} />
            <Route path="case-studies/model" element={<ToolRoute tool="ai_case_studies"><CaseStudyTemplatePage /></ToolRoute>} />
            <Route path="reports" element={<ToolRoute tool="reports"><ReportsPage /></ToolRoute>} />
            <Route path="analytics" element={<ToolRoute tool="analytics"><AnalyticsPage /></ToolRoute>} />
            <Route path="admin/professionals" element={<ToolRoute tool="admin_professionals"><AdminProfessionalsPage /></ToolRoute>} />
            <Route path="admin/activity" element={<ToolRoute tool="admin_activity"><AdminActivityPage /></ToolRoute>} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="pilot-feedback" element={isPilotMode ? <ToolRoute tool="pilot_feedback"><PilotFeedbackPage /></ToolRoute> : <Navigate to="/" replace />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
