import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.jsx'

export function Layout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const signOut = () => {
    logout()
    navigate('/')
  }
  return (
    <>
      <header className="topbar">
        <Link className="brand" to="/"><span className="brand-mark">H</span> HELPORA</Link>
        <nav className="main-nav">
          <NavLink to="/discover">Discover</NavLink>
          {user ? <NavLink to="/dashboard">Dashboard</NavLink> : null}
          {user ? <NavLink to="/dashboard/notifications">Updates</NavLink> : null}
          {user?.role === 'admin' ? <NavLink to="/admin">Admin</NavLink> : null}
        </nav>
        <div className="account-nav">
          {user ? <><span className="account-name">{user.name}</span><button className="button button-outline small" onClick={signOut}>Log out</button></> : <><Link to="/login">Log in</Link><Link className="button small" to="/register">Get started</Link></>}
        </div>
      </header>
      {children}
      <footer className="footer">© {new Date().getFullYear()} Helpora · Built for your next opportunity</footer>
    </>
  )
}

export function Loading() {
  return <div className="container center"><div className="spinner" /><p>Loading Helpora…</p></div>
}

export function Notice({ children, error = false }) {
  if (!children) return null
  return <p className={error ? 'notice error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>
}

export function SectionTitle({ eyebrow, title, description }) {
  return <div className="section-title">{eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}<h1>{title}</h1>{description ? <p className="muted">{description}</p> : null}</div>
}
