import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.jsx'

const emblemShapes = {
  about: <><circle cx="24" cy="24" r="15" /><path d="M17 29c1.8-3.1 4.1-4.7 7-4.7s5.2 1.6 7 4.7M19 19a5 5 0 1 1 10 0" /></>,
  skills: <><path d="m24 5 5.3 10.7L41 17.4l-8.5 8.3 2 11.7L24 31.9l-10.5 5.5 2-11.7L7 17.4l11.7-1.7L24 5Z" /><circle cx="24" cy="23" r="4" /></>,
  projects: <><path d="M8 15h32v23H8zM15 15V9h18v6M8 23h32M20 22v4h8v-4" /><circle cx="14" cy="31" r="1" /><circle cx="34" cy="31" r="1" /></>,
  education: <><path d="m5 18 19-10 19 10-19 10L5 18Z" /><path d="M13 23v10c6.8 5.4 15.2 5.4 22 0V23M43 18v12" /></>,
  resume: <><path d="M13 6h15l8 8v28H13zM28 6v9h8M19 23h11M19 29h11M19 35h8" /></>,
  experience: <><rect x="7" y="13" width="34" height="27" rx="4" /><path d="M17 13V8h14v5M7 23h34M20 22v5h8v-5" /></>,
  internship: <><path d="M9 17h30l-3 23H12zM16 17v-6a8 8 0 0 1 16 0v6" /><path d="m24 22 2 4 4 .6-3 3 .7 4.4-3.7-2-3.7 2 .7-4.4-3-3 4-.6 2-4Z" /></>,
  fellowship: <><path d="M24 6c3.4 4.4 7.7 5.2 12.5 4.2-.3 5.5 2.2 9.1 6.5 12-4.3 2.9-6.8 6.5-6.5 12C31.7 33.2 27.4 34 24 38c-3.4-4-7.7-4.8-12.5-3.8.3-5.5-2.2-9.1-6.5-12 4.3-2.9 6.8-6.5 6.5-12C16.3 11.2 20.6 10.4 24 6Z" /><circle cx="24" cy="22" r="6" /><path d="m19 34-2 8 7-3 7 3-2-8" /></>,
  certifications: <><circle cx="24" cy="19" r="12" /><path d="m17 29-2 14 9-5 9 5-2-14M20 19l3 3 6-7" /></>,
  verification: <><path d="m24 5 15 6v11c0 10-6 16-15 21C15 38 9 32 9 22V11z" /><path d="m17 24 5 5 10-12" /><circle cx="24" cy="21" r="2" /></>,
  'code-example': <><path d="m17 14-9 10 9 10M31 14l9 10-9 10M28 9l-8 30" /><circle cx="24" cy="24" r="20" /></>,
  'interview-question': <><path d="M8 9h32v24H23l-9 8v-8H8z" /><path d="M20 18a4 4 0 1 1 7 3c-2 2-3 2-3 5M24 30v.2" /></>,
  achievements: <><path d="m24 5 5.6 11.3L42 18.1l-9 8.8 2.1 12.4L24 33.4l-11.1 5.9L15 26.9l-9-8.8 12.4-1.8L24 5Z" /></>,
  'social-link': <><circle cx="13" cy="24" r="6" /><circle cx="35" cy="13" r="6" /><circle cx="35" cy="35" r="6" /><path d="m18 21 11-6M18 27l11 6" /></>,
  'career-preference': <><circle cx="24" cy="24" r="17" /><circle cx="24" cy="24" r="9" /><circle cx="24" cy="24" r="2" /><path d="m28 20 12-12M33 8h7v7" /></>,
  learning: <><path d="M8 10h13a7 7 0 0 1 7 7v22a7 7 0 0 0-7-7H8zM40 10H27M40 10v22h-6M13 17h8M13 23h8" /><circle cx="35" cy="35" r="6" /><path d="m32 35 2 2 4-5" /></>,
  timeline: <><path d="M12 9v30M12 14h9M12 25h17M12 36h12" /><circle cx="12" cy="9" r="3" /><circle cx="21" cy="14" r="3" /><circle cx="29" cy="25" r="3" /><circle cx="24" cy="36" r="3" /></>,
  overview: <><rect x="7" y="7" width="14" height="14" rx="3" /><rect x="27" y="7" width="14" height="9" rx="3" /><rect x="27" y="22" width="14" height="19" rx="3" /><rect x="7" y="27" width="14" height="14" rx="3" /></>,
  search: <><circle cx="21" cy="21" r="12" /><path d="m30 30 10 10M16 21h10M21 16v10" /></>,
  notifications: <><path d="M10 19a14 14 0 0 1 28 0c0 12 4 13 4 16H6c0-3 4-4 4-16ZM20 41h8" /><path d="M38 7 42 3" /></>,
  quick: <><path d="M24 6v36M6 24h36" /><circle cx="24" cy="24" r="17" /></>,
  blog: <><path d="M10 7h28v34H10zM16 15h16M16 21h16M16 27h11M16 34h16" /><path d="m31 27 3 3 6-7" /></>,
  testimonials: <><path d="M8 10h32v24H23l-9 8v-8H8z" /><path d="M16 19h2M23 19h2M30 19h2M16 26h16" /></>,
  contact: <><rect x="6" y="11" width="36" height="26" rx="4" /><path d="m8 14 16 13 16-13" /></>,
  changelog: <><path d="M10 12h28M10 24h21M10 36h14" /><circle cx="36" cy="24" r="6" /><path d="m33 24 2 2 4-5" /></>,
}

export function SectionEmblem({ name, className = '' }) {
  const shape = emblemShapes[name] || emblemShapes.projects
  return <span className={`section-emblem section-emblem--${name} ${className}`} aria-hidden="true">
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shape}</svg>
  </span>
}

export function Layout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isHomePage = pathname === '/'
  const isDiscoveryPage = pathname === '/discover'
  const isPublicPortfolioPage = /^\/(portfolio|u)\//.test(pathname)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  useEffect(() => setMobileMenuOpen(false), [pathname])
  const signOut = () => {
    logout()
    navigate('/')
  }
  return (
    <>
      <header className={`topbar${isDiscoveryPage ? ' topbar--light' : ''}${isPublicPortfolioPage || isHomePage ? ' topbar--portfolio' : ''}`}>
        {isPublicPortfolioPage ? <a className="portfolio-code-brand" href="#portfolio-top" aria-label="Portfolio home">&lt;/&gt;</a> : isHomePage ? <a className="portfolio-code-brand" href="#home-top" aria-label="Home">&lt;/&gt;</a> : <Link className="portfolio-code-brand" to="/" aria-label="Portfolio home">&lt;/&gt;</Link>}
        <button className={`mobile-nav-toggle${mobileMenuOpen ? ' is-open' : ''}`} type="button" aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileMenuOpen} aria-controls="primary-navigation" onClick={() => setMobileMenuOpen((open) => !open)}><span /><span /><span /></button>
        <nav className={`main-nav${mobileMenuOpen ? ' main-nav--open' : ''}`} id="primary-navigation" aria-label="Main navigation">
          {isHomePage ? <>
            <a href="#home-top" onClick={() => setMobileMenuOpen(false)}>Home</a>
            <a href="#home-about" onClick={() => setMobileMenuOpen(false)}>About</a>
            <a href="#home-skills" onClick={() => setMobileMenuOpen(false)}>Skills</a>
            <a href="#home-projects" onClick={() => setMobileMenuOpen(false)}>Projects</a>
            <a href="#home-contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
          </> : isPublicPortfolioPage ? <>
            <a href="#portfolio-top" onClick={() => setMobileMenuOpen(false)}>Home</a>
            <a href="#section-about" onClick={() => setMobileMenuOpen(false)}>About</a>
            <a href="#section-skills" onClick={() => setMobileMenuOpen(false)}>Skills</a>
            <a href="#section-projects" onClick={() => setMobileMenuOpen(false)}>Projects</a>
            <a href="#section-contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
          </> : <>
            <NavLink to="/discover" onClick={() => setMobileMenuOpen(false)}>Discover</NavLink>
            {user?.role === 'student' ? <NavLink to="/dashboard/admin" onClick={() => setMobileMenuOpen(false)}>Dashboard</NavLink> : null}
            {user?.role === 'student' ? <NavLink to="/dashboard/studio" onClick={() => setMobileMenuOpen(false)}>Portfolio studio</NavLink> : null}
            {user?.role === 'student' ? <NavLink to="/dashboard/crm" onClick={() => setMobileMenuOpen(false)}>Contact CRM</NavLink> : null}
            {user ? <NavLink to="/dashboard/notifications" onClick={() => setMobileMenuOpen(false)}>Updates</NavLink> : null}
            {['admin', 'owner'].includes(user?.role) ? <NavLink to="/admin" onClick={() => setMobileMenuOpen(false)}>{user.role === 'owner' ? 'Control room' : 'Admin'}</NavLink> : null}
          </>}
        </nav>
        <div className="account-nav">
          {user ? <>{isHomePage ? <Link className="button button-outline small" to={['owner', 'admin'].includes(user.role) ? '/admin' : '/dashboard'}>Dashboard</Link> : null}<span className="account-name">{user.name}</span><button className="button button-outline small" onClick={signOut}>Log out</button></> : <><Link to="/login">Log in</Link><Link className="button small" to="/register">Get started</Link></>}
        </div>
      </header>
      <div className="route-stage" key={pathname}>{children}</div>
      {!isPublicPortfolioPage && !isHomePage ? <footer className="footer">
        <div className="footer-content">
          <p>Make your learning, work, and next opportunity easier to see.</p>
          <nav aria-label="Footer navigation"><Link to="/discover">Discover students</Link>{user?.role === 'student' ? <Link to="/dashboard/admin">My dashboard</Link> : null}{!user ? <Link to="/register">Create a portfolio</Link> : null}</nav>
        </div>
        <div className="footer-bottom"><span>Built for your next opportunity</span></div>
      </footer> : null}
    </>
  )
}

export function Loading() {
  return <div className="container center loading-state" role="status" aria-live="polite"><div className="loading-skeleton" aria-hidden="true"><span /><span /><span /></div><div className="spinner" aria-hidden="true" /><p>Loading your workspace…</p></div>
}

export function Notice({ children, error = false }) {
  if (!children) return null
  return <p className={error ? 'notice error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>
}

export function SectionTitle({ eyebrow, title, description }) {
  return <div className="section-title">{eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}<h1>{title}</h1>{description ? <p className="muted">{description}</p> : null}</div>
}
