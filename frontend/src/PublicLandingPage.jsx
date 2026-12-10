import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { API_URL, api } from './api.js'
import { AppLogo, SectionEmblem } from './components.jsx'
import PortfolioQR from './components/PortfolioQR.jsx'
import './PublicLandingPage.css'

const studentAccessNotice = 'Student accounts are created by an administrator. Contact your administrator to request access, then sign in here.'

function getIpv4Parts(hostname) {
  const parts = hostname.split('.').map(Number)
  return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    ? parts
    : null
}

function isPrivateIpv4(hostname) {
  const parts = getIpv4Parts(hostname)
  if (!parts) return false
  return parts[0] === 10
    || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
    || (parts[0] === 192 && parts[1] === 168)
}

function isNonPublicIpv4(hostname) {
  const parts = getIpv4Parts(hostname)
  if (!parts) return false
  return isPrivateIpv4(hostname)
    || parts[0] === 0
    || parts[0] === 127
    || (parts[0] === 169 && parts[1] === 254)
    || (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127)
}

function isPreviewOrPlaceholder(hostname) {
  return hostname.split('.').some((label) => (
    /(^|[-])(example|test|validation|preview|staging|demo|invalid)([-]|$)/i.test(label)
  ))
    || (hostname.endsWith('.vercel.app') && (
      hostname.includes('-git-')
      || /-[a-z0-9]{6,}-[a-z0-9-]+\.vercel\.app$/i.test(hostname)
    ))
    || (hostname.endsWith('.netlify.app') && /deploy-(preview-)?\d+--/i.test(hostname))
}

function resolveApplicationUrl() {
  const isDevelopment = import.meta.env.DEV
  let configuredUrl = import.meta.env.VITE_PUBLIC_APP_URL?.trim()

  if (!configuredUrl && import.meta.env.PROD) configuredUrl = window.location.origin
  if (!configuredUrl && isDevelopment) {
    try {
      const currentUrl = new URL(window.location.origin)
      if (currentUrl.protocol === 'http:' && isPrivateIpv4(currentUrl.hostname)) {
        configuredUrl = currentUrl.origin
      }
    } catch {
      configuredUrl = ''
    }
  }

  if (!configuredUrl) {
    return {
      url: '',
      error: isDevelopment
        ? "Set VITE_PUBLIC_APP_URL to this computer's Wi-Fi/LAN address and Vite port to scan from a phone. Do not use localhost."
        : 'Set VITE_PUBLIC_APP_URL to the deployed HTTPS application URL.',
    }
  }

  let baseUrl
  try {
    baseUrl = new URL(configuredUrl)
  } catch {
    return { url: '', error: 'VITE_PUBLIC_APP_URL must be a valid application URL.' }
  }

  const hostname = baseUrl.hostname.toLowerCase()
  const isPrivateAddress = isPrivateIpv4(hostname)
  const isNonPublicAddress = isNonPublicIpv4(hostname)
  const isPrivateHostname = hostname === 'localhost'
    || hostname.endsWith('.localhost')
    || hostname.endsWith('.local')
    || hostname.endsWith('.internal')
    || hostname.endsWith('.lan')
    || hostname.endsWith('.home.arpa')
    || hostname.includes(':')
    || (!getIpv4Parts(hostname) && !hostname.includes('.'))
  const isPreview = isPreviewOrPlaceholder(hostname)
  const isDevelopmentLanUrl = isDevelopment
    && baseUrl.protocol === 'http:'
    && isPrivateAddress
  const isAllowedProductionUrl = baseUrl.protocol === 'https:'
    && !isPrivateHostname
    && !isNonPublicAddress
    && !isPreview

  if (
    baseUrl.username
    || baseUrl.password
    || !(isDevelopment ? isAllowedProductionUrl || isDevelopmentLanUrl : isAllowedProductionUrl)
  ) {
    return {
      url: '',
      error: isDevelopment
        ? 'Use a reachable Wi-Fi/LAN IPv4 address for development, or a public HTTPS URL. Localhost and preview URLs are not scannable.'
        : 'Use the canonical public HTTPS production URL, not a local, test, or preview URL.',
    }
  }

  return { url: new URL('/', baseUrl.origin).toString(), error: '' }
}

const features = [
  {
    icon: 'about',
    title: 'Student Profile Management',
    description: 'Bring your background, education, and career story together in one professional profile.',
  },
  {
    icon: 'projects',
    title: 'Project Showcase',
    description: 'Present your projects, technologies, and the thinking behind the work you have built.',
  },
  {
    icon: 'skills',
    title: 'Technical Skills',
    description: 'Highlight your strengths with skills and verified evidence that reflects your abilities.',
  },
  {
    icon: 'certifications',
    title: 'Certificates & Achievements',
    description: 'Keep your learning milestones, certificates, and accomplishments organized.',
  },
  {
    icon: 'resume',
    title: 'Resume & Portfolio',
    description: 'Build your resume and connect it with a portfolio that tells your complete story.',
  },
  {
    icon: 'quick',
    title: 'Public Portfolio & QR',
    description: 'Share your approved portfolio through a permanent public link and scannable QR code.',
  },
]

function publicImageUrl(value) {
  if (!value) return ''
  if (value.startsWith('/api/media/')) return `${API_URL.replace(/\/api\/?$/, '')}${value}`
  return value
}

function LandingIllustration() {
  return (
    <div className="landing-illustration" aria-label="Illustration of a student portfolio workspace" role="img">
      <div className="landing-illustration__glow" />
      <div className="landing-illustration__orbit landing-illustration__orbit--one" />
      <div className="landing-illustration__orbit landing-illustration__orbit--two" />
      <div className="landing-illustration__window">
        <div className="landing-illustration__window-top"><i /><i /><i /><span>MY PORTFOLIO</span></div>
        <div className="landing-illustration__window-content">
          <div className="landing-illustration__profile">
            <div className="landing-illustration__avatar"><span>SP</span></div>
            <div><b /><i /><i /></div>
          </div>
          <div className="landing-illustration__label">FEATURED PROJECT</div>
          <div className="landing-illustration__project">
            <div className="landing-illustration__project-art"><span>&lt;/&gt;</span></div>
            <div className="landing-illustration__project-lines"><b /><i /><i /><div><span>REACT</span><span>DESIGN</span></div></div>
          </div>
          <div className="landing-illustration__skills"><span>UI DESIGN</span><span>JAVASCRIPT</span><span>PROBLEM SOLVING</span></div>
        </div>
      </div>
      <div className="landing-float-card landing-float-card--growth">
        <span className="landing-float-card__icon"><SectionEmblem name="achievements" /></span>
        <div><strong>Skills in action</strong><small>Show what you can do</small></div>
        <span className="landing-float-card__check">✓</span>
      </div>
      <div className="landing-float-card landing-float-card--career">
        <span className="landing-float-card__career-icon">↗</span>
        <div><strong>Ready for what's next</strong><small>Your work, made visible</small></div>
      </div>
    </div>
  )
}

export default function PublicLandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [applicationUrl] = useState(resolveApplicationUrl)

  useEffect(() => {
    let active = true
    api('/discovery?sort=recent&page=1&limit=6')
      .then((result) => {
        if (active) setStudents(result.items || [])
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="public-landing">
      <header className="landing-header">
        <div className="landing-header__inner">
          <Link className="landing-brand" to="/" aria-label="Students Portfolio home" onClick={closeMenu}>
            <AppLogo />
          </Link>
          <button
            type="button"
            className={`landing-menu-toggle${menuOpen ? ' is-open' : ''}`}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="landing-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span /><span /><span />
          </button>
          <nav id="landing-navigation" className={`landing-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
            <NavLink to="/" end onClick={closeMenu}>Home</NavLink>
            <NavLink to="/discover" onClick={closeMenu}>Explore Portfolios</NavLink>
            <a href="#landing-about" onClick={closeMenu}>About</a>
            <div className="landing-nav__mobile-actions">
              <Link className="landing-nav__login" to="/login" onClick={closeMenu}>Login</Link>
              <Link className="landing-button landing-button--small" to="/login" state={{ notice: studentAccessNotice }} onClick={closeMenu}>Get Started</Link>
            </div>
          </nav>
          <div className="landing-header__actions">
            <Link className="landing-nav__login" to="/login">Login</Link>
            <Link className="landing-button landing-button--small" to="/login" state={{ notice: studentAccessNotice }}>Get Started</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero__inner">
            <div className="landing-hero__copy">
              <span className="landing-eyebrow"><i /> YOUR NEXT CHAPTER STARTS HERE</span>
              <h1>Showcase Your Skills.<br /><span>Build Your Future.</span></h1>
              <p>Create your professional student portfolio, showcase your projects, highlight your skills, and share your achievements with the world.</p>
              <div className="landing-hero__actions">
                <Link className="landing-button" to="/login" state={{ notice: studentAccessNotice }}>Get Started <span aria-hidden="true">→</span></Link>
                <Link className="landing-button landing-button--outline" to="/discover"><span className="landing-button__play" aria-hidden="true">⌕</span> Explore Portfolios</Link>
              </div>
              <div className="landing-hero__proof">
                <span><b>✓</b> Your work, all in one place</span>
                <span><b>✓</b> Shareable and career-ready</span>
              </div>
            </div>
            <LandingIllustration />
          </div>
          <div className="landing-hero__bottom">
            <span>BUILT FOR AMBITIOUS STUDENTS</span><span className="landing-hero__bottom-line" /><span>CREATE · SHOWCASE · GROW</span>
          </div>
        </section>

        <section className="landing-section landing-features" id="landing-about">
          <div className="landing-section__heading">
            <span className="landing-eyebrow">ONE PLATFORM. YOUR WHOLE STORY.</span>
            <h2>Everything you need to <span>stand out.</span></h2>
            <p>Turn your learning and experience into a professional identity you can confidently share.</p>
          </div>
          <div className="landing-feature-grid">
            {features.map((feature, index) => (
              <article className="landing-feature-card" key={feature.title}>
                <div className="landing-feature-card__top"><span className="landing-feature-card__icon"><SectionEmblem name={feature.icon} /></span><span className="landing-feature-card__number">0{index + 1}</span></div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <Link to="/login" state={{ notice: studentAccessNotice }} aria-label={`Get started with ${feature.title}`}>Get started <span aria-hidden="true">↗</span></Link>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-students" id="landing-students">
          <div className="landing-section landing-students__inner">
            <div className="landing-section__heading landing-section__heading--row">
              <div><span className="landing-eyebrow">REAL WORK. REAL POTENTIAL.</span><h2>Meet the student community.</h2><p>Explore approved portfolios and see what students are building.</p></div>
              <Link className="landing-text-link" to="/discover">Explore all portfolios <span aria-hidden="true">→</span></Link>
            </div>
            {error ? <div className="landing-empty-state landing-empty-state--error"><strong>Portfolios are unavailable right now.</strong><p>{error}</p><Link to="/discover">Try Explore Portfolios</Link></div>
              : loading ? <div className="landing-student-grid" aria-busy="true" aria-label="Loading student portfolios">{[0, 1, 2].map((item) => <div className="landing-student-skeleton" key={item}><span /><i /><i /></div>)}</div>
                : students.length ? <div className="landing-student-grid">
                  {students.map((student) => (
                    <article className="landing-student-card" key={student.slug}>
                      <div className="landing-student-card__identity">
                        <div className="landing-student-avatar">
                          {student.profileImageUrl
                            ? <img src={publicImageUrl(student.profileImageUrl)} alt={`${student.name} profile`} loading="lazy" />
                            : <span>{student.name?.trim()?.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'S'}</span>}
                        </div>
                        <div><span className="landing-student-card__label">STUDENT PORTFOLIO</span><h3>{student.name}</h3></div>
                      </div>
                      {student.department ? <p className="landing-student-card__department">{student.department}</p> : null}
                      {student.headline ? <p className="landing-student-card__headline">{student.headline}</p> : null}
                      {student.skills?.length ? <div className="landing-student-card__skills">{student.skills.slice(0, 4).map((skill) => <span key={skill}>{skill}</span>)}</div> : <div className="landing-student-card__skills landing-student-card__skills--empty"><span>Explore their portfolio</span></div>}
                      <Link className="landing-student-card__link" to={`/portfolio/${encodeURIComponent(student.slug)}`}>View Portfolio <span aria-hidden="true">↗</span></Link>
                    </article>
                  ))}
                </div> : <div className="landing-empty-state">
                  <div className="landing-empty-state__icon"><SectionEmblem name="projects" /></div>
                  <strong>The next great portfolio could be yours.</strong>
                  <p>Student portfolios will appear here as they are approved and published.</p>
                  <Link className="landing-button landing-button--small" to="/login" state={{ notice: studentAccessNotice }}>Get Started</Link>
                </div>}
          </div>
        </section>

        <section className="landing-section landing-app-qr" aria-labelledby="landing-app-qr-title">
          <div className="landing-app-qr__copy">
            <span className="landing-eyebrow">STUDENTS PORTFOLIO</span>
            <h2 id="landing-app-qr-title">SCAN ME!</h2>
            <p className="landing-app-qr__subtitle">Create Your Professional Portfolio</p>
            <p>Scan to open Students Portfolio and explore student work. Student accounts are created by an administrator; use Login to access your own workspace.</p>
          </div>
          <div className="landing-app-qr__code">
            {applicationUrl.url
              ? <PortfolioQR
                value="/"
                baseUrlOverride={applicationUrl.url}
                filename="students-portfolio-application"
                resourceLabel="application"
                sectionLabel="Students Portfolio application QR code"
                codeLabel="Scannable Students Portfolio application QR code"
                downloadLabel="Download QR"
                copyLabel="Copy Application Link"
              />
              : <div className="portfolio-qr-card landing-app-qr__unavailable" aria-label="Students Portfolio application QR code">
                <div className="landing-app-qr__placeholder" role="status">
                  <strong>Application QR will appear here</strong>
                  <p>{applicationUrl.error}</p>
                </div>
                <div className="portfolio-qr-card__actions">
                  <button className="button button-outline small" type="button" disabled>Download QR</button>
                  <button className="button button-outline small" type="button" disabled>Copy Application Link</button>
                </div>
              </div>}
          </div>
        </section>

        <section className="landing-section landing-how">
          <div className="landing-section__heading">
            <span className="landing-eyebrow">SIMPLE BY DESIGN</span>
            <h2>Your story, in <span>three steps.</span></h2>
            <p>Start with what you have. Build something you are proud to share.</p>
          </div>
          <div className="landing-steps">
            {[
              ['about', 'Get Student Access', 'Your administrator creates your account. Then sign in to complete your professional student profile.'],
              ['projects', 'Build Your Portfolio', 'Add projects, skills, education, and achievements as you grow.'],
              ['quick', 'Share Your Achievements', 'Publish your approved portfolio and share your link or QR code.'],
            ].map(([icon, title, description], index) => (
              <article className="landing-step" key={title}>
                <div className="landing-step__number">0{index + 1}</div>
                <div className="landing-step__icon"><SectionEmblem name={icon} /></div>
                <h3>{title}</h3>
                <p>{description}</p>
                {index < 2 ? <span className="landing-step__connector" aria-hidden="true">→</span> : null}
              </article>
            ))}
          </div>
        </section>

        <section className="landing-cta">
          <div className="landing-cta__inner">
            <div><span className="landing-eyebrow">MAKE YOUR NEXT MOVE</span><h2>Your Skills Deserve to Be Seen.</h2><p>Start building your professional identity and showcase your journey.</p></div>
            <Link className="landing-button landing-button--light" to="/login" state={{ notice: studentAccessNotice }}>Get Started <span aria-hidden="true">→</span></Link>
            <div className="landing-cta__decoration" aria-hidden="true"><span /><span /><span /></div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer__inner">
          <Link className="landing-brand" to="/" aria-label="Students Portfolio home"><AppLogo /></Link>
          <p>Make your learning, work, and next opportunity easier to see.</p>
          <nav aria-label="Footer navigation">
            <Link to="/">Home</Link>
            <Link to="/discover">Explore Portfolios</Link>
            <Link to="/login">Login</Link>
            <Link to="/login" state={{ notice: studentAccessNotice }}>Get Started</Link>
          </nav>
          <div className="landing-footer__bottom"><span>© {new Date().getFullYear()} Students Portfolio</span><span>Created for the next generation of professionals.</span></div>
        </div>
      </footer>
    </div>
  )
}
