import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { Layout, Loading } from './components.jsx'
import { HomePage, AuthPage, DashboardPage, ProfilePage, ItemsPage, PublicPortfolioPage, DiscoveryPage, AdminPage, NotificationsPage, ResumePage, ForgotPasswordPage, ResetPasswordPage } from './pages.jsx'
import { PortfolioStudioPage } from './PortfolioStudioPage.jsx'
import { ContactCRMPage } from './ContactCRMPage.jsx'

function Private({ children, admin = false, student = false }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (admin && !['admin', 'owner'].includes(user.role)) return <Navigate to="/dashboard/admin" replace />
  if (student && user.role !== 'student') return <Navigate to="/admin" replace />
  return children
}

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/discover" element={<DiscoveryPage />} />
        <Route path="/u/:slug" element={<PublicPortfolioPage />} />
        <Route path="/portfolio/:slug" element={<PublicPortfolioPage />} />
        <Route path="/dashboard" element={<Private><DashboardPage /></Private>} />
        <Route path="/dashboard/admin" element={<Private><DashboardPage /></Private>} />
        <Route path="/dashboard/studio" element={<Private student><PortfolioStudioPage /></Private>} />
        <Route path="/dashboard/crm" element={<Private student><ContactCRMPage /></Private>} />
        <Route path="/dashboard/profile" element={<Private><ProfilePage /></Private>} />
        <Route path="/dashboard/notifications" element={<Private><NotificationsPage /></Private>} />
        <Route path="/dashboard/resume" element={<Private><ResumePage /></Private>} />
        <Route path="/dashboard/:type" element={<Private><ItemsPage /></Private>} />
        <Route path="/admin" element={<Private admin><AdminPage /></Private>} />
        <Route path="*" element={<main className="container"><h1>Page not found</h1><a className="button" href="/">Go home</a></main>} />
      </Routes>
    </Layout>
  )
}
