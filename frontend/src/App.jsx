import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { Layout, Loading } from './components.jsx'
import { HomePage, AuthPage, DashboardPage, ProfilePage, ItemsPage, PublicPortfolioPage, DiscoveryPage, AdminPage, NotificationsPage, ResumePage, ForgotPasswordPage, ResetPasswordPage, JoinPage, ProfileWizardPage } from './pages.jsx'
import { PortfolioStudioPage } from './PortfolioStudioPage.jsx'
import { ContactCRMPage } from './ContactCRMPage.jsx'
import { OpportunitiesPage, LeaderboardPage, VerificationPage, TeamProjectsPage } from './IntelligencePage.jsx'
import AssessmentPage from './AssessmentPage.jsx'
import AdminControlCenter from './AdminControlCenter.jsx'
import AIPortfolioStudio from './AIPortfolioStudio.jsx'
import StartupIntro from './StartupIntro.jsx'

function Private({ children, admin = false, student = false }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (admin && user.role !== 'admin') return <Navigate to="/dashboard" replace />
  if (student && user.role !== 'student') return <Navigate to="/admin" replace />
  return children
}

export default function App() {
  return (
    <>
      <StartupIntro />
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/admin/login" element={<AuthPage mode="login" loginRole="admin" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/join/:code" element={<JoinPage />} />
          <Route path="/join/wizard" element={<Private student><ProfileWizardPage /></Private>} />
          <Route path="/discover" element={<DiscoveryPage />} />
          <Route path="/u/:slug" element={<PublicPortfolioPage />} />
          <Route path="/portfolio/:slug" element={<PublicPortfolioPage />} />
          <Route path="/dashboard" element={<Private student><DashboardPage /></Private>} />
          <Route path="/dashboard/admin" element={<Private student><DashboardPage /></Private>} />
          <Route path="/dashboard/studio" element={<Private student><PortfolioStudioPage /></Private>} />
          <Route path="/dashboard/crm" element={<Private student><ContactCRMPage /></Private>} />
          <Route path="/dashboard/profile" element={<Private student><ProfilePage /></Private>} />
          <Route path="/dashboard/notifications" element={<Private><NotificationsPage /></Private>} />
          <Route path="/dashboard/resume" element={<Private student><ResumePage /></Private>} />
          <Route path="/dashboard/opportunities" element={<Private student><OpportunitiesPage /></Private>} />
          <Route path="/dashboard/leaderboard" element={<Private student><LeaderboardPage /></Private>} />
          <Route path="/dashboard/verification" element={<Private student><VerificationPage /></Private>} />
          <Route path="/dashboard/team-projects" element={<Private student><TeamProjectsPage /></Private>} />
          <Route path="/dashboard/assessments" element={<Private student><AssessmentPage /></Private>} />
          <Route path="/ai-studio" element={<Private student><AIPortfolioStudio /></Private>} />
          <Route path="/ai-assistant" element={<Navigate to="/ai-studio" replace />} />
          <Route path="/admin/assessments" element={<Private admin><AssessmentPage admin /></Private>} />
          <Route path="/admin/opportunities" element={<Private admin><OpportunitiesPage admin /></Private>} />
          <Route path="/admin/leaderboard" element={<Private admin><LeaderboardPage admin /></Private>} />
          <Route path="/admin/verifications" element={<Private admin><VerificationPage admin /></Private>} />
          <Route path="/admin/control" element={<Private admin><AdminControlCenter page="overview" /></Private>} />
          <Route path="/admin/control/users" element={<Private admin><AdminControlCenter page="users" /></Private>} />
          <Route path="/admin/control/users/:userId" element={<Private admin><AdminControlCenter page="user" /></Private>} />
          <Route path="/admin/control/activity" element={<Private admin><AdminControlCenter page="activity" /></Private>} />
          <Route path="/admin/control/sessions" element={<Private admin><AdminControlCenter page="sessions" /></Private>} />
          <Route path="/admin/control/notifications" element={<Private admin><AdminControlCenter page="notifications" /></Private>} />
          <Route path="/admin/control/security" element={<Private admin><AdminControlCenter page="security" /></Private>} />
          <Route path="/admin/control/audit" element={<Private admin><AdminControlCenter page="audit" /></Private>} />
          <Route path="/admin/control/settings" element={<Private admin><AdminControlCenter page="settings" /></Private>} />
          <Route path="/dashboard/:type" element={<Private student><ItemsPage /></Private>} />
          <Route path="/admin" element={<Private admin><AdminPage /></Private>} />
          <Route path="*" element={<main className="container"><h1>Page not found</h1><a className="button" href="/">Go home</a></main>} />
        </Routes>
      </Layout>
    </>
  )
}
