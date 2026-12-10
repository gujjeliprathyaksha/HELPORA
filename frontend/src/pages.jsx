import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { API_URL, api, downloadApiFile, jsonBody } from './api.js'
import { useAuth } from './auth.jsx'
import { AppLogo, Loading, Notice, SectionEmblem, SectionTitle } from './components.jsx'
import PublicLandingPage from './PublicLandingPage.jsx'
import PortfolioQRCode from './PortfolioQRCode.jsx'
import ResumeBuilder from './ResumeBuilder.jsx'
import Prism from 'prismjs'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-json'

const resourceTypes = [
  ['skill', 'Skills'], ['project', 'Projects'], ['education', 'Education'],
  ['certification', 'Certifications'], ['experience', 'Experience'],
  ['internship', 'Internships'], ['fellowship', 'Fellowships'], ['achievement', 'Achievements'], ['social-link', 'Social links'],
  ['career-preference', 'Career preferences'], ['blog', 'Blog articles'], ['testimonial', 'Testimonials'], ['learning', 'Learning journey'],
  ['code-example', 'Code examples'], ['interview-question', 'Interview prep'],
]
const portfolioSectionNames = {
  skill: 'skills', project: 'projects', education: 'education', certification: 'certifications',
  experience: 'experience', internship: 'internships', fellowship: 'fellowships', achievement: 'achievements',
  'social-link': 'social-links', 'career-preference': 'career-preferences', blog: 'blog',
  testimonial: 'testimonials', learning: 'learning-journey',
}

function resolveAssetUrl(value) {
  if (!value) return ''
  if (value.startsWith('/api/media/')) return `${API_URL.replace(/\/api\/?$/, '')}${value}`
  return value
}

const itemFields = {
  skill: [['name', 'Skill name', 'text', true], ['category', 'Category', 'text', true], ['level', 'Proficiency (0–100)', 'number']],
  project: [['title', 'Project title', 'text', true], ['category', 'Category', 'text'], ['description', 'Description', 'textarea'], ['problem', 'Problem statement', 'textarea'], ['solution', 'Solution', 'textarea'], ['architecture', 'Architecture', 'textarea'], ['architectureNodes', 'Architecture nodes (JSON)', 'json'], ['architectureEdges', 'Architecture connections (JSON)', 'json'], ['results', 'Results', 'textarea'], ['technologies', 'Technologies (comma separated)', 'list'], ['url', 'Live project URL', 'url'], ['repositoryUrl', 'Repository URL', 'url']],
  education: [['institution', 'Institution', 'text', true], ['degree', 'Degree', 'text'], ['department', 'Department', 'text'], ['startYear', 'Start year', 'number'], ['endYear', 'End year', 'number'], ['description', 'Description', 'textarea']],
  certification: [['name', 'Certificate name', 'text', true], ['issuer', 'Issuer', 'text'], ['category', 'Category', 'text'], ['issueDate', 'Issue date', 'date'], ['credentialUrl', 'Credential URL', 'url']],
  experience: [['role', 'Role', 'text', true], ['organization', 'Organization', 'text'], ['type', 'Type', 'text'], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['description', 'Description', 'textarea']],
  internship: [['role', 'Role', 'text', true], ['organization', 'Company', 'text', true], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['description', 'Description', 'textarea'], ['skills', 'Skills used (comma separated)', 'list']],
  fellowship: [['name', 'Fellowship name', 'text', true], ['organization', 'Organization', 'text'], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['description', 'Description', 'textarea'], ['documentUrl', 'Supporting document URL', 'url']],
  achievement: [['title', 'Achievement', 'text', true], ['type', 'Type', 'text'], ['organization', 'Organization', 'text'], ['date', 'Date', 'date'], ['description', 'Description', 'textarea']],
  'social-link': [['platform', 'Platform', 'text', true], ['label', 'Label', 'text'], ['url', 'URL', 'url', true]],
  'career-preference': [['jobTitle', 'Preferred role', 'text'], ['location', 'Preferred location', 'text'], ['employmentType', 'Employment type', 'text'], ['remote', 'Remote work preferred', 'checkbox']],
  blog: [['title', 'Article title', 'text', true], ['category', 'Category', 'text'], ['excerpt', 'Short excerpt', 'textarea'], ['content', 'Article content', 'textarea', true], ['tags', 'Tags (comma separated)', 'list'], ['featuredImage', 'Featured image URL', 'url'], ['status', 'Publishing status', 'select']],
  testimonial: [['name', 'Recommender name', 'text', true], ['role', 'Role', 'text'], ['organization', 'Organization', 'text'], ['quote', 'Recommendation', 'textarea', true], ['date', 'Date', 'date']],
  learning: [['title', 'Learning goal', 'text', true], ['skill', 'Skill focus', 'text'], ['goal', 'Goal details', 'textarea'], ['milestone', 'Milestone', 'text'], ['activity', 'Recent activity', 'textarea'], ['progress', 'Progress (0–100)', 'number'], ['practicedAt', 'Last practiced', 'date'], ['notes', 'Notes', 'textarea']],
  'code-example': [['title', 'Example title', 'text', true], ['language', 'Language', 'language', true], ['description', 'Description', 'textarea'], ['code', 'Code', 'textarea', true], ['category', 'Category', 'text'], ['tags', 'Tags (comma separated)', 'list']],
  'interview-question': [['question', 'Question', 'textarea', true], ['answer', 'Answer', 'textarea', true], ['explanation', 'Explanation', 'textarea'], ['category', 'Technology', 'text', true], ['difficulty', 'Difficulty', 'difficulty', true], ['challenge', 'Practice challenge', 'textarea'], ['tags', 'Tags (comma separated)', 'list']],
}
function Card({ children, className = '', id, ...props }) {
  return <section id={id} className={`card ${className}`} {...props}>{children}</section>
}

function SocialIcon({ platform = '' }) {
  const name = String(platform).toLowerCase()
  if (name.includes('linkedin')) return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8.5H2V22h3V8.5ZM3.5 2A1.8 1.8 0 1 0 3.5 5.6 1.8 1.8 0 0 0 3.5 2ZM22 13.8c0-4.1-2.2-6-5.2-6a4.5 4.5 0 0 0-4 2.2V8.5h-3V22h3v-7.5c0-2 1-3.2 2.8-3.2s2.4 1.2 2.4 3.2V22h3v-8.2Z" /></svg>
  if (name.includes('youtube')) return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 7.1a3 3 0 0 0-2.1-2.2C19 4.4 12 4.4 12 4.4s-7 0-8.9.5A3 3 0 0 0 1 7.1 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.9 3 3 0 0 0 2.1 2.2c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.2 31 31 0 0 0 .5-4.9 31 31 0 0 0-.5-4.9ZM9.7 15.6V8.4l6.2 3.6-6.2 3.6Z" /></svg>
  if (name.includes('github')) return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .8a11.2 11.2 0 0 0-3.5 21.8c.6.1.8-.2.8-.6v-2.1c-3.1.7-3.8-1.3-3.8-1.3-.5-1.3-1.2-1.6-1.2-1.6-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 .1.7 2.2 3.2 1.7.1-.7.4-1.2.7-1.5-2.5-.3-5.1-1.2-5.1-5.5 0-1.2.4-2.1 1.1-2.8-.1-.3-.5-1.4.1-2.8 0 0 .9-.3 2.9 1.1a10 10 0 0 1 5.3 0c2-1.4 2.9-1.1 2.9-1.1.6 1.4.2 2.5.1 2.8.7.7 1.1 1.6 1.1 2.8 0 4.3-2.6 5.2-5.1 5.5.4.4.8 1 .8 2v3c0 .4.2.7.8.6A11.2 11.2 0 0 0 12 .8Z" /></svg>
  if (name === 'x' || name.includes('twitter')) return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.7 5.7 22H2.5l7.3-8.4L1.8 2h6.5l4.4 6.7L18.9 2Zm-1.1 18h1.7L7.3 3.9H5.5L17.8 20Z" /></svg>
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 16 16 8M9 8h7v7" /></svg>
}

export function StudentHomeDashboard({ user }) {
  const [profile, setProfile] = useState(null)
  const [overview, setOverview] = useState(null)
  const [projects, setProjects] = useState([])
  const [certificates, setCertificates] = useState([])
  const [skills, setSkills] = useState([])
  const [achievements, setAchievements] = useState([])
  const [learning, setLearning] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      api('/profile'),
      api('/dashboard/overview'),
      api('/items/project'),
      api('/items/certification'),
      api('/items/skill'),
      api('/items/achievement'),
      api('/items/learning'),
    ]).then(([profileResult, overviewResult, projectResult, certificateResult, skillResult, achievementResult, learningResult]) => {
      if (!active) return
      setProfile(profileResult.profile)
      setOverview(overviewResult)
      setProjects(projectResult.items || [])
      setCertificates(certificateResult.items || [])
      setSkills(skillResult.items || [])
      setAchievements(achievementResult.items || [])
      setLearning(learningResult.items || [])
    }).catch((requestError) => {
      if (active) setError(requestError.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  if (loading) return <main className="student-home"><Loading /></main>
  if (error) return <main className="student-home"><Notice error>{error}</Notice></main>

  const completionFields = [
    profile?.headline,
    profile?.about,
    profile?.college,
    profile?.department,
    profile?.phone,
    profile?.gender,
    profile?.dateOfBirth,
    profile?.rollNumber,
  ]
  const completion = Number.isFinite(profile?.profileCompletion)
    ? profile.profileCompletion
    : Math.round(completionFields.filter(Boolean).length / completionFields.length * 100)
  const published = profile?.isPublished && profile?.approvalStatus === 'approved'
  const profileImage = profile?.brandKit?.profileImageUrl
    ? resolveAssetUrl(profile.brandKit.profileImageUrl)
    : ''
  const stats = [
    ['Total Projects', projects.length, 'projects'],
    ['Certificates', certificates.length, 'certifications'],
    ['Skills', skills.length, 'skills'],
    ['Achievements', achievements.length, 'achievements'],
  ]
  const quickActions = [
    ['Add Project', 'projects', '/dashboard/project'],
    ['Build Resume', 'resume', '/dashboard/resume'],
    ['Upload Certificate', 'certifications', '/dashboard/certification'],
    ['Skill Assessment', 'skills', '/dashboard/assessments'],
  ]

  return (
    <main className="student-home" id="home-top">
      <section className="student-welcome">
        <div className="student-welcome__identity">
          <div className="student-avatar" aria-label={`${user.name} profile image`}>
            {profileImage
              ? <img src={profileImage} alt={`${user.name} profile`} />
              : <span>{user.name?.trim()?.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'SP'}</span>}
          </div>
          <div>
            <p className="student-kicker">STUDENT WORKSPACE</p>
            <h1>Welcome back, {user.name}</h1>
            <p>{profile?.headline || 'Build your professional story and share your best work.'}</p>
          </div>
        </div>
        <div className="student-welcome__completion">
          <div className="completion-ring" style={{ '--completion': `${completion * 3.6}deg` }} aria-label={`Profile ${completion}% complete`}>
            <span>{completion}%</span>
          </div>
          <div>
            <strong>Profile completion</strong>
            <small>{completion >= 100 ? 'Your profile is complete' : 'Complete your profile details'}</small>
            <Link to="/dashboard/profile">Update profile <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>

      <section className="student-stat-grid" aria-label="Portfolio overview">
        {stats.map(([label, value, icon]) => (
          <Card className="student-stat-card" key={label}>
            <SectionEmblem name={icon} />
            <div><span>{label}</span><strong>{value}</strong></div>
          </Card>
        ))}
      </section>

      <div className="student-home-grid">
        <div className="student-home-main">
          <Card className="student-section-card">
            <div className="student-section-heading">
              <div><p className="student-kicker">CREATE</p><h2>Quick Actions</h2></div>
            </div>
            <div className="student-quick-grid">
              {quickActions.map(([label, icon, to]) => (
                <Link className="student-quick-action" to={to} key={label}>
                  <SectionEmblem name={icon} /><span>{label}</span><b aria-hidden="true">→</b>
                </Link>
              ))}
              <a className="student-quick-action" href="#student-public-qr">
                <SectionEmblem name="quick" /><span>Generate QR Code</span><b aria-hidden="true">→</b>
              </a>
              <Link className="student-quick-action" to={published ? `/portfolio/${profile.publicId || profile.slug}` : '/dashboard/profile'}>
                <SectionEmblem name="overview" /><span>View Public Portfolio</span><b aria-hidden="true">→</b>
              </Link>
            </div>
          </Card>

          <Card className="student-section-card student-projects-card">
            <div className="student-section-heading">
              <div><p className="student-kicker">WORK</p><h2>Recent Projects</h2></div>
              <Link className="student-text-link" to="/dashboard/project">View all <span aria-hidden="true">→</span></Link>
            </div>
            {projects.length ? (
              <div className="student-project-grid">
                {projects.slice(0, 3).map((project, index) => {
                  const image = project.featuredImage || project.screenshots?.[0] || project.payload?.featuredImage
                  const technologies = project.technologies || project.payload?.technologies || []
                  return (
                    <article className="student-project-card" key={project.id || index}>
                      <Link className="student-project-card__image" to="/dashboard/project" aria-label={`Open ${project.title}`}>
                        {image
                          ? <img src={resolveAssetUrl(image)} alt={`${project.title} preview`} loading="lazy" />
                          : <div className="student-project-placeholder"><span>&lt;/&gt;</span></div>}
                        <span className={`student-project-status ${project.isPublic === false ? 'draft' : ''}`}>{project.isPublic === false ? 'Draft' : 'Published'}</span>
                      </Link>
                      <div className="student-project-card__body">
                        <h3>{project.title}</h3>
                        <p>{project.description || 'No description added yet.'}</p>
                        {technologies.length ? <div className="student-tech-tags">{technologies.slice(0, 4).map((technology) => <span key={technology}>{technology}</span>)}</div> : null}
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="student-empty-state">
                <SectionEmblem name="projects" />
                <div><strong>No projects yet</strong><p>Add a project to showcase your work and skills.</p></div>
                <Link className="button button-outline small" to="/dashboard/project">Add Project</Link>
              </div>
            )}
          </Card>

          <Card className="student-section-card">
            <div className="student-section-heading">
              <div><p className="student-kicker">GROWTH</p><h2>Learning Progress</h2></div>
              <Link className="student-text-link" to="/dashboard/learning">Manage <span aria-hidden="true">→</span></Link>
            </div>
            {learning.length ? (
              <div className="student-progress-list">
                {learning.slice(0, 5).map((item, index) => (
                  <div className="student-progress-row" key={item.id || index}>
                    <div><strong>{item.title || item.skill || 'Learning goal'}</strong><span>{item.skill || item.milestone || 'In progress'}</span></div>
                    <div className="student-progress-track" aria-label={`${item.progress || 0}% complete`}><span style={{ width: `${Math.min(100, Number(item.progress) || 0)}%` }} /></div>
                    <strong>{Number(item.progress) || 0}%</strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="student-empty-state compact">
                <SectionEmblem name="learning" />
                <div><strong>No learning goals yet</strong><p>Set milestones and track your progress.</p></div>
                <Link className="button button-outline small" to="/dashboard/learning">Add goal</Link>
              </div>
            )}
          </Card>
        </div>

        <aside className="student-home-aside">
          <Card className="student-section-card">
            <div className="student-section-heading">
              <div><p className="student-kicker">EXPERTISE</p><h2>Skills</h2></div>
              <Link className="student-text-link" to="/dashboard/skill">Manage</Link>
            </div>
            {skills.length ? (
              <div className="student-skills-list">
                {skills.slice(0, 6).map((skill, index) => (
                  <div className="student-skill-row" key={skill.id || index}>
                    <div><strong>{skill.name}</strong><span>{skill.category || 'Skill'}</span></div>
                    <div className="student-progress-track" aria-label={`${Number(skill.level) || 0}% proficiency`}><span style={{ width: `${Math.min(100, Number(skill.level) || 0)}%` }} /></div>
                    <strong>{Number(skill.level) || 0}%</strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="student-empty-state compact">
                <SectionEmblem name="skills" />
                <div><strong>No skills added</strong><p>Add skills to improve your portfolio.</p></div>
              </div>
            )}
          </Card>

          {overview?.recentActivities?.length ? (
            <Card className="student-section-card">
              <div className="student-section-heading"><div><p className="student-kicker">ACTIVITY</p><h2>Recent Updates</h2></div></div>
              <div className="student-update-list">
                {overview.recentActivities.slice(0, 4).map((activity) => (
                  <div className="student-update" key={activity._id}><span /><div><strong>{activity.title}</strong><p>{activity.message}</p></div></div>
                ))}
              </div>
            </Card>
          ) : null}
        </aside>
      </div>
      <footer className="student-home-footer">
        <div><strong>Students Portfolio</strong><span>Your work. Your growth. Your future.</span></div>
        <nav aria-label="Student footer navigation">
          <Link to="/dashboard/profile">Profile</Link>
          <Link to="/discover">Discover</Link>
          <Link to="/dashboard/notifications">Notifications</Link>
        </nav>
        <span>© {new Date().getFullYear()} Students Portfolio</span>
      </footer>
    </main>
  )
}

export function HomePage() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (user?.role === 'student') return <StudentHomeDashboard user={user} />
  if (user?.role === 'admin') return <LegacyHomePage />
  return <PublicLandingPage />
}

function LegacyHomePage() {
  const { user } = useAuth()
  const [announcement, setAnnouncement] = useState('')
  const [configError, setConfigError] = useState('')
  const [discovery, setDiscovery] = useState(null)
  const [discoveryLoading, setDiscoveryLoading] = useState(true)
  const [discoveryError, setDiscoveryError] = useState('')
  const [spotlight, setSpotlight] = useState(null)
  const [spotlightLoading, setSpotlightLoading] = useState(false)
  const [spotlightError, setSpotlightError] = useState('')
  useEffect(() => {
    api('/config/public').then((result) => {
      setAnnouncement(result.announcements?.[0] || '')
    }).catch((requestError) => setConfigError(requestError.message))
  }, [])
  useEffect(() => {
    let active = true
    api('/discovery?sort=recent&limit=3')
      .then((result) => { if (active) setDiscovery(result) })
      .catch((requestError) => { if (active) setDiscoveryError(requestError.message) })
      .finally(() => { if (active) setDiscoveryLoading(false) })
    return () => { active = false }
  }, [])
  const featuredProfile = discovery?.featured?.[0] || discovery?.recent?.[0] || discovery?.items?.[0] || null
  useEffect(() => {
    if (!featuredProfile?.slug) {
      setSpotlight(null)
      setSpotlightLoading(false)
      return undefined
    }
    let active = true
    setSpotlightLoading(true)
    setSpotlightError('')
    api(`/public/${encodeURIComponent(featuredProfile.slug)}?lang=en`)
      .then((result) => { if (active) setSpotlight(result.profile) })
      .catch((requestError) => { if (active) setSpotlightError(requestError.message) })
      .finally(() => { if (active) setSpotlightLoading(false) })
    return () => { active = false }
  }, [featuredProfile?.slug])
  const portfolio = spotlight || featuredProfile
  const projects = spotlight
    ? spotlight.items.filter((item) => item.type === 'project')
    : featuredProfile?.projects || []
  const socialLinks = spotlight?.items.filter((item) => item.type === 'social-link' && item.url) || []
  const isLoading = discoveryLoading || spotlightLoading
  const dashboardPath = user?.role === 'admin' ? '/admin' : '/dashboard'
  const profileLink = portfolio?.slug ? `/portfolio/${encodeURIComponent(portfolio.slug)}` : ''
  return (
    <main className="home-showcase">
      {announcement || configError ? <div className="home-announcements">{announcement ? <p>{announcement}</p> : null}{configError ? <Notice error>{configError}</Notice> : null}</div> : null}
      <section className="home-showcase-hero" id="home-top">
        <div className="home-showcase-hero__inner">
          <div className="home-showcase-copy">
            {portfolio ? <><p className="home-eyebrow">PUBLIC STUDENT PORTFOLIO</p><p className="home-hello">Hello,</p><h1>I'm <span>{portfolio.name}</span></h1><p className="home-headline">{portfolio.headline || 'Building my next opportunity'}</p><p className="home-profile-meta">{[portfolio.department, portfolio.college, portfolio.graduationYear, portfolio.location].filter(Boolean).join(' · ')}</p></> : <><p className="home-eyebrow">YOUR CAREER. YOUR SKILLS. YOUR PORTFOLIO.</p><p className="home-hello">Hello,</p><h1>Show the work that <span>moves you forward.</span></h1><p className="home-headline">Build a professional portfolio from your real skills, projects, and experience.</p></>}
            <div className="home-hero-actions">
              {projects.length ? <a className="home-button home-button--primary" href="#home-projects">View Projects <span aria-hidden="true">→</span></a> : <Link className="home-button home-button--primary" to={user ? dashboardPath : '/register'}>{user ? 'Open Dashboard' : 'Create Portfolio'} <span aria-hidden="true">→</span></Link>}
              {profileLink ? <Link className="home-button home-button--outline" to={`${profileLink}#section-contact`}>Contact Me</Link> : <Link className="home-button home-button--outline" to="/discover">Explore Portfolios</Link>}
              {spotlight?.resume ? <a className="home-button home-button--outline" href={`${API_URL}/public/${encodeURIComponent(spotlight.slug)}/resume`} target="_blank" rel="noreferrer">Download CV <span aria-hidden="true">↓</span></a> : null}
            </div>
            {socialLinks.length ? <div className="home-social-links" aria-label="Public social links">{socialLinks.map((item) => <a href={item.url} key={item.id} target="_blank" rel="noreferrer" aria-label={item.label || item.platform}><SocialIcon platform={item.platform} />{item.label || item.platform || 'Social'}</a>)}</div> : null}
            {spotlightError ? <p className="home-data-note" role="status">Some portfolio details could not be loaded.</p> : null}
          </div>
          <div className="home-showcase-art" aria-hidden="true">
            <svg viewBox="0 0 520 340" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs><linearGradient id="home-screen" x1="140" y1="62" x2="370" y2="250" gradientUnits="userSpaceOnUse"><stop stopColor="#0E7278" /><stop offset="1" stopColor="#063D49" /></linearGradient><linearGradient id="home-lid" x1="110" y1="214" x2="400" y2="302" gradientUnits="userSpaceOnUse"><stop stopColor="#D7F3F0" /><stop offset="1" stopColor="#7DCFC8" /></linearGradient><filter id="home-glow" x="30" y="12" width="460" height="320" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="18" /></filter></defs>
              <ellipse cx="268" cy="271" rx="184" ry="25" fill="#13D6CF" fillOpacity=".25" filter="url(#home-glow)" />
              <path d="M142 62c0-9 7-16 16-16h203c9 0 16 7 16 16v150H142V62Z" fill="#092E3C" stroke="#79E3DC" strokeOpacity=".7" strokeWidth="3" />
              <path d="M154 64c0-4 3-7 7-7h196c4 0 7 3 7 7v130H154V64Z" fill="url(#home-screen)" />
              <path d="m178 91 12 9-12 9M199 109h46M178 130l12 9-12 9M199 148h80M178 169l12 9-12 9M199 187h37" stroke="#64E8DD" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
              <path d="m111 211 304 0-35 77H145l-34-77Z" fill="url(#home-lid)" stroke="#B9F4EE" strokeWidth="3" />
              <path d="M239 220h48l12 37h-72l12-37Z" fill="#55B9B5" fillOpacity=".65" />
              <path d="M190 238h24M305 238h24M181 251h29M313 251h29" stroke="#398D91" strokeLinecap="round" strokeWidth="3" />
              <circle cx="105" cy="88" r="37" fill="#0C5E66" stroke="#1BD1CA" strokeOpacity=".7" strokeWidth="2" /><path d="m94 88 8 8 16-18" stroke="#8AF2E9" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
              <circle cx="412" cy="140" r="29" fill="#0C5E66" stroke="#1BD1CA" strokeOpacity=".7" strokeWidth="2" /><path d="m402 132-10 8v14h20v-14l-10-8Zm-5 22v-8h10v8" stroke="#8AF2E9" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
              <circle cx="385" cy="58" r="3" fill="#75F3E9" /><circle cx="404" cy="42" r="2" fill="#75F3E9" /><circle cx="425" cy="61" r="2.5" fill="#75F3E9" />
            </svg>
          </div>
        </div>
      </section>
      <div className="home-showcase-content">
        <section className="home-projects" id="home-projects" aria-labelledby="home-projects-title">
          <div className="home-section-heading"><div><p className="home-section-kicker">SELECTED WORK</p><h2 id="home-projects-title">My Projects</h2></div>{projects.length ? <Link to={`${profileLink}#section-projects`} className="home-view-all">View All Projects <span aria-hidden="true">→</span></Link> : <Link to="/discover" className="home-view-all">Explore Portfolios <span aria-hidden="true">→</span></Link>}</div>
          {isLoading ? <div className="home-project-grid" aria-busy="true" aria-label="Loading public projects">{[0, 1, 2].map((item) => <div className="home-project-skeleton" key={item} />)}</div> : projects.length ? <div className="home-project-grid">{projects.slice(0, 3).map((project, index) => {
            const title = project.title || project.name || 'Project'
            const projectAnchor = project.id ? `#project-${project.id}` : '#section-projects'
            return <Link className="home-project-card" to={`${profileLink}${projectAnchor}`} key={project.id || `${title}-${index}`} aria-label={`View details for ${title}`}>
              <div className="home-project-media">{project.featuredImage ? <img src={resolveAssetUrl(project.featuredImage)} alt={`${title} project preview`} loading="lazy" /> : <div className="home-project-art" aria-hidden="true"><span>&lt;/&gt;</span><i /><i /><i /></div>}<span className="home-project-arrow" aria-hidden="true">↗</span></div>
              <div className="home-project-copy"><h3>{title}</h3>{project.description || project.category ? <p>{project.description || project.category}</p> : null}{project.technologies?.length ? <div className="home-project-tags">{project.technologies.slice(0, 4).map((technology) => <span key={technology}>{technology}</span>)}</div> : null}</div>
            </Link>
          })}</div> : <div className="home-project-empty">{discoveryError ? <Notice error>{discoveryError}</Notice> : <p>{portfolio ? 'No public projects are listed in this portfolio yet.' : 'Approved and published projects will appear here.'}</p>}<Link to="/discover" className="home-empty-link">Explore student portfolios ↗</Link></div>}
        </section>
      </div>
      <footer className="home-footer" id="home-contact">
        <div className="home-footer-inner">
          <div className="home-footer-contact">{portfolio?.name ? <strong>{portfolio.name}</strong> : null}{spotlight?.email ? <a href={`mailto:${spotlight.email}`}>{spotlight.email}</a> : null}{spotlight?.phone ? <a href={`tel:${spotlight.phone}`}>{spotlight.phone}</a> : null}{spotlight?.location ? <span>{spotlight.location}</span> : null}</div>
          {socialLinks.length ? <nav className="home-footer-social" aria-label="Public social profiles">{socialLinks.map((item) => <a href={item.url} key={item.id} target="_blank" rel="noreferrer" aria-label={item.label || item.platform}><SocialIcon platform={item.platform} /></a>)}</nav> : null}
          <div className="home-footer-bottom"><span>© {new Date().getFullYear()} Students Portfolio</span><Link to="/discover">Discover portfolios</Link></div>
        </div>
      </footer>
    </main>
  )
}

export function AuthPage({ mode, loginRole = 'student' }) {
  const isRegister = mode === 'register'
  const loginRoleLabel = loginRole === 'admin' ? 'Admin' : 'Student'
  const { authenticate, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onboardingCode = location.state?.onboardingCode || sessionStorage.getItem('helpora_onboarding_code') || ''
  const submit = async (event) => {
    event.preventDefault()
    if (isRegister && form.password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await authenticate(mode, onboardingCode ? { ...form, onboardingCode } : form, rememberMe)
      if (!isRegister && result.user.role !== loginRole) {
        logout()
        setError(`This account uses the ${result.user.role} login. Select that option and try again.`)
        return
      }
      navigate(isRegister || result.user.role === 'student'
        ? onboardingCode ? '/join/wizard' : '/dashboard'
        : '/admin', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="container auth-layout">
      <div className="auth-aside">
        <Link className="auth-brand" to="/" aria-label="Students Portfolio home"><AppLogo /></Link>
        <p className="eyebrow">STUDENT PORTFOLIO MANAGEMENT</p>
        <h1>Your next opportunity starts with a clearer story.</h1>
        <p className="muted">Keep your achievements in one place. Make your work easy to explore.</p>
        <div className="auth-aside-proof"><span>One trusted space for your work</span><span>Private by default. Ready to share.</span></div>
        <div className="auth-illustration" aria-hidden="true">
          <svg viewBox="0 0 460 210" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="34" y="24" width="270" height="158" rx="18" fill="#FBF8F1" stroke="#D8D0C2" />
            <rect x="50" y="40" width="66" height="66" rx="16" fill="#DDF1EF" />
            <circle cx="83" cy="68" r="13" fill="#0B6D73" />
            <path d="M62 98c3-13 12-19 21-19s18 6 21 19" fill="#18C9C4" />
            <rect x="130" y="48" width="122" height="10" rx="5" fill="#17434A" />
            <rect x="130" y="67" width="88" height="7" rx="3.5" fill="#B5C9C5" />
            <rect x="130" y="82" width="104" height="7" rx="3.5" fill="#B5C9C5" />
            <rect x="50" y="122" width="220" height="42" rx="11" fill="#F0EEE6" />
            <rect x="64" y="136" width="54" height="8" rx="4" fill="#95B9B5" />
            <rect x="64" y="150" width="106" height="5" rx="2.5" fill="#C5D2CE" />
            <rect x="292" y="88" width="132" height="90" rx="16" fill="#06464F" />
            <path d="m316 145 22-21 17 13 27-29" stroke="#43E0D7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="316" cy="145" r="4" fill="#E8FFFF" />
            <circle cx="338" cy="124" r="4" fill="#E8FFFF" />
            <circle cx="355" cy="137" r="4" fill="#E8FFFF" />
            <circle cx="382" cy="108" r="4" fill="#E8FFFF" />
            <path d="m370 108 12-1-1 12" stroke="#E8FFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="392" cy="48" r="20" fill="#E8643A" />
            <path d="m383 48 6 6 12-13" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <Card className="auth-card">
        {!isRegister
          ? <nav className="auth-role-switch" aria-label="Choose sign-in type">
            <Link to="/login" aria-current={loginRole === 'student' ? 'page' : undefined} className={loginRole === 'student' ? 'is-active' : ''}>Student</Link>
            <Link to="/admin/login" aria-current={loginRole === 'admin' ? 'page' : undefined} className={loginRole === 'admin' ? 'is-active' : ''}>Admin</Link>
          </nav>
          : onboardingCode ? <p className="auth-register-label">STUDENT ACCOUNT</p> : null}
        <SectionTitle
          eyebrow={isRegister ? 'STUDENT ACCESS' : `${loginRole.toUpperCase()} SIGN IN`}
          title={isRegister ? onboardingCode ? 'Create your account' : 'Student access is admin-managed' : `Welcome back, ${loginRoleLabel}`}
          description={isRegister
            ? onboardingCode ? 'Start building your professional profile.' : 'Student accounts are created by an administrator. Contact them to request access.'
            : 'Sign in to continue to your workspace.'}
        />
        {isRegister && !onboardingCode
          ? <Link className="button full" to="/login">Go to student login</Link>
          : <>
            {location.state?.notice ? <Notice>{location.state.notice}</Notice> : null}
            <form onSubmit={submit} className="form-stack">
              {isRegister ? <label>Full name<input required minLength="2" maxLength="120" autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label> : null}
              <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
              <label>Password<div className="password-input"><input required type={showPassword ? 'text' : 'password'} minLength={isRegister ? 8 : 1} autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button></div><small>{isRegister ? 'Use at least 8 characters.' : 'Your account credentials are private.'}</small></label>
              {isRegister ? <label>Confirm password<div className="password-input"><input required type={showConfirmPassword ? 'text' : 'password'} minLength="8" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /><button type="button" className="password-toggle" aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? 'Hide' : 'Show'}</button></div></label> : null}
              {!isRegister ? <div className="auth-login-options"><label className="check auth-remember"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />Remember me</label><Link to="/forgot-password">Forgot password?</Link></div> : null}
              <Notice error>{error}</Notice>
              <button className="button full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : `Log in as ${loginRoleLabel}`}</button>
            </form>
            <p className="form-switch">{isRegister
              ? <>Already have an account? <Link to="/login" state={onboardingCode ? { onboardingCode } : undefined}>Log in</Link></>
              : loginRole === 'student'
                ? onboardingCode
                  ? <>New here? <Link to="/register" state={{ onboardingCode }}>Create an account with this invitation</Link></>
                  : <>Need an account? Contact your administrator to request access.</>
                : <>Student? <Link to="/login">Use student sign in</Link></>}</p>
          </>}
      </Card>
    </main>
  )
}

export function JoinPage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [onboarding, setOnboarding] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api(`/onboarding/${encodeURIComponent(code)}`)
      .then((result) => {
        sessionStorage.setItem('helpora_onboarding_code', code)
        setOnboarding(result.onboarding)
      })
      .catch((requestError) => setError(requestError.message))
  }, [code])
  useEffect(() => {
    if (!loading && user?.role === 'student' && onboarding) navigate('/join/wizard', { replace: true })
  }, [loading, user, onboarding, navigate])
  if (loading) return <main className="container"><Loading /></main>
  if (error) return <main className="container"><Card><SectionTitle eyebrow="ONBOARDING" title="Unable to join" description={error} /><Link className="button button-outline" to="/discover">Explore portfolios</Link></Card></main>
  if (!onboarding) return <main className="container"><Loading /></main>
  return (
    <main className="container auth-layout">
      <Card className="auth-card">
        <SectionTitle eyebrow="STUDENT ONBOARDING" title={onboarding.label} description={onboarding.batchTag ? `Batch / branch: ${onboarding.batchTag}` : 'Complete your student portfolio.'} />
        <div className="join-options">
          <button className="button" onClick={() => navigate('/register', { state: { onboardingCode: code } })}>Create student account</button>
          <button className="button button-outline" onClick={() => navigate('/login', { state: { onboardingCode: code } })}>Log in</button>
        </div>
      </Card>
    </main>
  )
}

export function ProfileWizardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState(null)
  const [items, setItems] = useState({})
  const [draft, setDraft] = useState({
    phone: '', gender: '', dateOfBirth: '', college: '', degree: '', department: '', rollNumber: '',
    yearOfStudy: '', cgpa: '', headline: '', about: '', careerObjective: '', languages: '',
  })
  const [project, setProject] = useState({ title: '', description: '', technologies: '', repositoryUrl: '', url: '' })
  const [certification, setCertification] = useState({ name: '', issuer: '', issueDate: '', credentialUrl: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    Promise.all([
      api('/profile'),
      api('/items/project'),
      api('/items/certification'),
      api('/items/social-link'),
      api('/items/skill'),
    ]).then(([profileResult, projects, certifications, links, skills]) => {
      const saved = profileResult.profile
      setProfile(saved)
      setDraft({
        phone: saved.phone || '', gender: saved.gender || '', dateOfBirth: saved.dateOfBirth ? saved.dateOfBirth.slice(0, 10) : '',
        college: saved.college || '', degree: saved.degree || '', department: saved.department || '',
        rollNumber: saved.rollNumber || '', yearOfStudy: saved.yearOfStudy || '',
        cgpa: saved.cgpa || '', headline: saved.headline || '', about: saved.about || '',
        careerObjective: saved.careerObjective || '', languages: (saved.languages || []).join(', '),
      })
      setItems({ projects: projects.items, certifications: certifications.items, links: links.items, skills: skills.items })
    }).catch((requestError) => setError(requestError.message))
  }, [])
  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }))
  const saveDraft = async (advance = true) => {
    if (!profile) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await api('/profile', {
        method: 'PATCH',
        body: jsonBody({
          headline: draft.headline,
          about: draft.about,
          careerObjective: draft.careerObjective,
          phone: draft.phone,
          gender: draft.gender,
          dateOfBirth: draft.dateOfBirth || null,
          college: draft.college,
          degree: draft.degree,
          department: draft.department,
          rollNumber: draft.rollNumber,
          yearOfStudy: draft.yearOfStudy,
          cgpa: draft.cgpa ? Number(draft.cgpa) : null,
          languages: draft.languages.split(',').map((value) => value.trim()).filter(Boolean),
        }),
      })
      setProfile(result.profile)
      setNotice('Draft saved.')
      if (advance) setStep((current) => Math.min(6, current + 1))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  const createProject = async () => {
    if (!project.title.trim()) return setError('Enter a project title.')
    setBusy(true)
    try {
      await api('/items/project', { method: 'POST', body: jsonBody({ payload: { title: project.title, description: project.description, technologies: project.technologies.split(',').map((value) => value.trim()).filter(Boolean), repositoryUrl: project.repositoryUrl, url: project.url }, isPublic: true }) })
      setProject({ title: '', description: '', technologies: '', repositoryUrl: '', url: '' })
      setNotice('Project saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  const createCertification = async () => {
    if (!certification.name.trim()) return setError('Enter a certification name.')
    setBusy(true)
    try {
      await api('/items/certification', { method: 'POST', body: jsonBody({ payload: { name: certification.name, issuer: certification.issuer, issueDate: certification.issueDate || null, credentialUrl: certification.credentialUrl }, isPublic: true }) })
      setCertification({ name: '', issuer: '', issueDate: '', credentialUrl: '' })
      setNotice('Certification saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  const publish = async () => {
    setBusy(true)
    setError('')
    try {
      await saveDraft(false)
      await api('/profile/submit', { method: 'POST' })
      setNotice('Your portfolio was submitted for administrator review.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  const titles = ['Basic', 'Academic', 'Skills', 'Projects', 'Certifications', 'Links & Resume', 'Preview']
  const completionValues = [draft.headline, draft.phone, draft.gender, draft.dateOfBirth, draft.college, draft.degree, draft.department, draft.rollNumber, draft.about]
  const completion = Math.round(completionValues.filter(Boolean).length / completionValues.length * 100)
  if (!profile) return <main className="container"><Loading /></main>
  return (
    <main className="container wizard-page">
      <Card>
        <div className="wizard-header"><div><p className="eyebrow">WELCOME, {user?.name}</p><h1>Complete your portfolio</h1></div><strong>{completion}% complete</strong></div>
        <div className="progress" aria-label={`Profile ${completion}% complete`}><span style={{ width: `${completion}%` }} /></div>
        <nav className="wizard-steps" aria-label="Profile completion steps">{titles.map((title, index) => <button key={title} type="button" className={index === step ? 'active' : index < step ? 'done' : ''} onClick={() => setStep(index)}>{index + 1}. {title}</button>)}</nav>
        <div className="wizard-content">
          {step === 0 ? <div className="form-grid">
            <label>Full name<input value={user?.name || ''} disabled /></label>
            <label>Phone<input type="tel" value={draft.phone} onChange={(event) => update('phone', event.target.value)} placeholder="+91 99999 99999" /></label>
            <label>Gender<select value={draft.gender} onChange={(event) => update('gender', event.target.value)}><option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="non-binary">Non-binary</option><option value="prefer-not-to-say">Prefer not to say</option></select></label>
            <label>Date of birth<input type="date" value={draft.dateOfBirth} onChange={(event) => update('dateOfBirth', event.target.value)} /></label>
            <label className="span-two">Professional headline<input maxLength="180" value={draft.headline} onChange={(event) => update('headline', event.target.value)} /></label>
            <label className="span-two">About<textarea rows="4" maxLength="5000" value={draft.about} onChange={(event) => update('about', event.target.value)} /></label>
            <label className="span-two">Career objective<textarea rows="3" maxLength="3000" value={draft.careerObjective} onChange={(event) => update('careerObjective', event.target.value)} /></label>
          </div> : null}
          {step === 1 ? <div className="form-grid">
            <label>College / university<input value={draft.college} onChange={(event) => update('college', event.target.value)} /></label>
            <label>Degree<input value={draft.degree} onChange={(event) => update('degree', event.target.value)} /></label>
            <label>Branch / department<input value={draft.department} onChange={(event) => update('department', event.target.value)} /></label>
            <label>Roll number<input value={draft.rollNumber} onChange={(event) => update('rollNumber', event.target.value)} /></label>
            <label>Year of study<input value={draft.yearOfStudy} onChange={(event) => update('yearOfStudy', event.target.value)} /></label>
            <label>CGPA<input type="number" min="0" max="10" step="0.01" value={draft.cgpa} onChange={(event) => update('cgpa', event.target.value)} /></label>
          </div> : null}
          {step === 2 ? <div className="form-stack">
            <label>Languages known (comma separated)<input value={draft.languages} onChange={(event) => update('languages', event.target.value)} placeholder="English, Telugu, Hindi" /></label>
            <p className="muted">Technical and soft skills can be managed below. Existing saved skills are pre-filled from your portfolio.</p>
            <div className="wizard-item-list">{(items.skills || []).map((skill) => <span key={skill.id}>{skill.name}</span>)}</div>
            <Link className="text-link" to="/dashboard/skill">Add or edit skills ↗</Link>
          </div> : null}
          {step === 3 ? <div className="form-stack">
            <div className="form-grid">
              <label>Project title<input value={project.title} onChange={(event) => setProject({ ...project, title: event.target.value })} /></label>
              <label>Tech stack<input value={project.technologies} onChange={(event) => setProject({ ...project, technologies: event.target.value })} placeholder="React, Node.js" /></label>
              <label className="span-two">Description<textarea rows="3" value={project.description} onChange={(event) => setProject({ ...project, description: event.target.value })} /></label>
              <label>GitHub link<input type="url" value={project.repositoryUrl} onChange={(event) => setProject({ ...project, repositoryUrl: event.target.value })} /></label>
              <label>Live link<input type="url" value={project.url} onChange={(event) => setProject({ ...project, url: event.target.value })} /></label>
            </div>
            <button type="button" className="button button-outline" disabled={busy} onClick={createProject}>Save project</button>
            <div className="wizard-item-list">{(items.projects || []).map((item) => <span key={item.id}>{item.title}</span>)}</div>
          </div> : null}
          {step === 4 ? <div className="form-stack">
            <div className="form-grid">
              <label>Certification name<input value={certification.name} onChange={(event) => setCertification({ ...certification, name: event.target.value })} /></label>
              <label>Issuer<input value={certification.issuer} onChange={(event) => setCertification({ ...certification, issuer: event.target.value })} /></label>
              <label>Year<input type="date" value={certification.issueDate} onChange={(event) => setCertification({ ...certification, issueDate: event.target.value })} /></label>
              <label>Certificate link<input type="url" value={certification.credentialUrl} onChange={(event) => setCertification({ ...certification, credentialUrl: event.target.value })} /></label>
            </div>
            <button type="button" className="button button-outline" disabled={busy} onClick={createCertification}>Save certification</button>
            <div className="wizard-item-list">{(items.certifications || []).map((item) => <span key={item.id}>{item.name}</span>)}</div>
          </div> : null}
          {step === 5 ? <div className="form-stack">
            <p className="muted">Add GitHub, LinkedIn, website, and resume links from the existing profile and resume areas.</p>
            <Link className="button button-outline" to="/dashboard/profile">Open profile links & photo</Link>
            <Link className="button button-outline" to="/dashboard/resume">Upload resume PDF</Link>
          </div> : null}
          {step === 6 ? <div className="wizard-preview">
            <h2>{user?.name}</h2><p>{draft.headline || 'Professional student portfolio'}</p>
            <p><strong>{draft.college || 'College'}</strong>{draft.department ? ` · ${draft.department}` : ''}</p>
            <p>{draft.about || 'Add an About section in step 1.'}</p>
            <p className="muted">{completion}% complete · {profile.approvalStatus || 'draft'}</p>
          </div> : null}
        </div>
        <Notice>{notice}</Notice><Notice error>{error}</Notice>
        <div className="wizard-actions">
          <button className="button button-outline" type="button" disabled={step === 0 || busy} onClick={() => setStep((current) => current - 1)}>Back</button>
          {step < 6
            ? <button className="button" type="button" disabled={busy} onClick={() => saveDraft(true)}>{busy ? 'Saving…' : 'Save & continue'}</button>
            : <button className="button" type="button" disabled={busy} onClick={publish}>{busy ? 'Publishing…' : 'Submit for review'}</button>}
        </div>
      </Card>
    </main>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await api('/auth/forgot-password', { method: 'POST', body: jsonBody({ email }) })
      setNotice(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  return <main className="container auth-layout"><div className="auth-aside"><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Get back to your portfolio.</h1><p className="muted">We will email a time-limited password reset link if the account is eligible.</p></div><Card className="auth-card"><SectionTitle title="Reset your password" description="Enter the email address associated with your account." /><form className="form-stack" onSubmit={submit}><label>Email address<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><Notice>{notice}</Notice><Notice error>{error}</Notice><button className="button full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></form><p className="form-switch"><Link to="/login">Back to login</Link></p></Card></main>
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true); setError('')
    try {
      const result = await api('/auth/reset-password', { method: 'POST', body: jsonBody({ token, password }) })
      navigate('/login', { state: { notice: result.message } })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  return <main className="container dashboard narrow"><SectionTitle eyebrow="ACCOUNT RECOVERY" title="Choose a new password" description="Reset links expire after 20 minutes and can only be used once." /><Card><form className="form-stack" onSubmit={submit}><label>New password<div className="password-input"><input required type={showPassword ? 'text' : 'password'} minLength="8" maxLength="128" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button></div></label><label>Re-enter new password<div className="password-input"><input required type={showConfirmPassword ? 'text' : 'password'} minLength="8" maxLength="128" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /><button type="button" className="password-toggle" aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? 'Hide' : 'Show'}</button></div></label><Notice error>{error}</Notice><button className="button" disabled={busy || !token}>{busy ? 'Updating…' : 'Update password'}</button>{!token ? <Notice error>This reset link is missing its token.</Notice> : null}</form></Card></main>
}

export function DashboardPage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState(null)
  const [counts, setCounts] = useState({})
  const [overview, setOverview] = useState(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    Promise.all([api('/profile'), ...resourceTypes.map(([type]) => api(`/items/${type}`)), api('/dashboard/overview')])
      .then(([profileResult, ...results]) => {
        if (active) {
          setProfile(profileResult.profile)
          const overviewResult = results.pop()
          setCounts(Object.fromEntries(resourceTypes.map(([type], index) => [type, results[index].items.length])))
          setOverview(overviewResult)
        }
      }).catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  if (loading) return <main className="container dashboard"><Loading /></main>
  if (error) return <main className="container dashboard"><SectionTitle eyebrow="PORTFOLIO WORKSPACE" title="Overview unavailable" /><Notice error>{error}</Notice><button className="button button-outline" onClick={() => window.location.reload()}>Retry</button></main>
  if (!profile || !overview) return <main className="container dashboard"><Notice error>Dashboard data is unavailable.</Notice></main>
  const completionFields = [profile.headline, profile.about, profile.college, profile.degree, profile.department, profile.graduationYear]
  const completion = Math.round(completionFields.filter(Boolean).length / completionFields.length * 100)
  const visibleResources = resourceTypes.filter(([, label]) => label.toLowerCase().includes(search.trim().toLowerCase()))
  const statusLabel = profile.approvalStatus === 'approved' && profile.isPublished
    ? 'Published'
    : profile.approvalStatus === 'pending'
      ? 'In review'
      : profile.approvalStatus === 'rejected'
        ? 'Changes requested'
        : 'Private draft'
  const stats = [
    ['Total Projects', overview.stats.totalProjects, 'projects'],
    ['Total Skills', overview.stats.totalSkills, 'skills'],
    ['Achievements', counts.achievement, 'achievements'],
    ['Overall Progress', `${completion}%`, 'overview'],
    ['Published Articles', overview.stats.publishedArticles, 'blog'],
    ['Portfolio Status', statusLabel, 'timeline'],
  ]
  const moduleIcon = (type) => type === 'certification' ? 'certifications'
    : type === 'achievement' ? 'achievements'
      : type === 'career-preference' ? 'career-preference'
        : type === 'testimonial' ? 'testimonials' : type
  return (
    <main className="container dashboard dashboard-control-room">
      <div className="control-layout">
        <aside className="workspace-sidebar">
          <div className="workspace-brand"><span className="workspace-brand-mark">&lt;/&gt;</span><span>PORTFOLIO<br /><strong>WORKSPACE</strong></span></div>
          <nav aria-label="Portfolio dashboard navigation">
            <p className="sidebar-label">WORKSPACE</p>
            <Link className="workspace-nav-link active" to="/dashboard/admin"><SectionEmblem name="overview" />Overview</Link>
            <Link className="workspace-nav-link" to="/dashboard/studio"><SectionEmblem name="quick" />Portfolio Studio</Link>
            <Link className="workspace-nav-link" to="/dashboard/crm"><SectionEmblem name="contact" />Contact CRM</Link>
            <Link className="workspace-nav-link" to="/dashboard/profile"><SectionEmblem name="about" />Profile settings</Link>
            <Link className="workspace-nav-link" to="/dashboard/resume"><SectionEmblem name="resume" />Resume center</Link>
            <Link className="workspace-nav-link" to="/dashboard/notifications"><SectionEmblem name="notifications" />Notifications</Link>
            <Link className="workspace-nav-link" to="/dashboard/opportunities"><SectionEmblem name="career-preference" />Career opportunities</Link>
            <Link className="workspace-nav-link" to="/dashboard/leaderboard"><SectionEmblem name="achievements" />Leaderboard</Link>
            <Link className="workspace-nav-link" to="/dashboard/assessments"><SectionEmblem name="skills" />Assessments</Link>
            <Link className="workspace-nav-link" to="/dashboard/verification"><SectionEmblem name="certifications" />Verification</Link>
            <Link className="workspace-nav-link" to="/dashboard/team-projects"><SectionEmblem name="projects" />Team projects</Link>
            <p className="sidebar-label">PORTFOLIO MODULES</p>
            {resourceTypes.map(([type, label]) => <Link className="workspace-nav-link" key={type} to={`/dashboard/${type}`}><SectionEmblem name={moduleIcon(type)} />{label}</Link>)}
          </nav>
          <div className="sidebar-footnote"><span className="status-orb" /> Your workspace is private</div>
        </aside>
        <div className="workspace-main">
          <header className="workspace-topbar">
            <div className="workspace-heading"><p className="eyebrow">PORTFOLIO CONTROL CENTER</p><h1>Overview</h1></div>
            <div className="workspace-tools">
              <label className="workspace-search"><SectionEmblem name="search" /><input type="search" aria-label="Search portfolio modules" placeholder="Search modules..." value={search} onChange={(event) => setSearch(event.target.value)} /></label>
              <Link className="workspace-icon-link" to="/dashboard/notifications" aria-label="Open notifications"><SectionEmblem name="notifications" /></Link>
              <Link className="workspace-owner" to="/dashboard/profile"><span className="owner-avatar">{user?.name?.trim()?.[0]?.toUpperCase() || 'O'}</span><span><strong>{user?.name}</strong><small>Portfolio owner</small></span></Link>
            </div>
          </header>
          <section className="overview-stats" aria-label="Portfolio statistics">
            {stats.map(([label, value, icon]) => <article className={`overview-stat overview-stat--${icon}`} key={label}><div className="overview-stat-top"><SectionEmblem name={icon} /><span className="stat-context">{label === 'Portfolio Status' ? 'STATUS' : 'ALL TIME'}</span></div><p>{label}</p><strong>{value}</strong></article>)}
          </section>
          <div className="workspace-columns">
            <section className="workspace-primary">
              <div className="workspace-section-heading"><div><p className="eyebrow"><SectionEmblem name="quick" />QUICK ACTIONS</p><h2>Pick up where you left off</h2></div></div>
              <div className="quick-actions">
                {[['project', 'Create project', 'Document a new piece of work'], ['skills', 'Add a skill', 'Highlight your strengths'], ['resume', 'Upload resume', 'Keep your PDF current'], ['blog', 'Write an article', 'Share a published insight'], ['profile', 'Share portfolio', 'Open your QR code and public link']].map(([destination, label, description]) => <Link className={`quick-action quick-action--${destination}`} key={destination} to={destination === 'resume' ? '/dashboard/resume' : `/dashboard/${destination === 'skills' ? 'skill' : destination}`}><SectionEmblem name={destination === 'skills' ? 'skills' : destination === 'profile' ? 'quick' : destination} /><span><strong>{label}</strong><small>{description}</small></span><b aria-hidden="true">↗</b></Link>)}
              </div>
              <div className="workspace-section-heading modules-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2>Portfolio modules</h2><p className="muted">Manage content and choose what appears on your public profile.</p></div><span className="module-count">{visibleResources.length} sections</span></div>
              <div className="resource-grid workspace-resource-grid">{visibleResources.map(([type, label]) => <Link className={`resource-card resource-card--${type}`} key={type} to={`/dashboard/${type}`}><SectionEmblem name={moduleIcon(type)} /><span className="resource-copy"><strong>{label}</strong><small>{counts[type] ?? 0} saved</small></span><span className="arrow">↗</span></Link>)}</div>
              {visibleResources.length === 0 ? <div className="workspace-empty"><SectionEmblem name="search" /><p>No modules match “{search}”.</p><button className="button button-outline small" onClick={() => setSearch('')}>Clear search</button></div> : null}
            </section>
            <aside className="workspace-aside">
              <Card className="portfolio-health">
                <div className="card-heading"><div><p className="eyebrow">PROFILE HEALTH</p><h2>{completion}% complete</h2></div><Link className="text-link" to="/dashboard/profile">Edit ↗</Link></div>
                <div className="progress"><span style={{ width: `${completion}%` }} /></div>
                <div className="health-status"><span className={`status-pill ${profile.approvalStatus === 'approved' && profile.isPublished ? 'live' : ''}`}>{statusLabel}</span>{profile.approvalStatus === 'approved' && profile.isPublished ? <Link to={`/portfolio/${profile.slug}`}>View live portfolio</Link> : <Link to="/dashboard/profile">Review publishing settings</Link>}</div>
              </Card>
              <Card className="recent-activity">
                <div className="card-heading"><div><p className="eyebrow"><SectionEmblem name="changelog" />ACTIVITY</p><h2>Recent activity</h2></div><Link className="text-link" to="/dashboard/notifications">All updates</Link></div>
                {overview.recentActivities.length ? <div className="owner-activity-list">{overview.recentActivities.map((activity) => <article className="owner-activity" key={activity._id}><span className="activity-dot" /><div><strong>{activity.title}</strong><p>{activity.message}</p><time>{new Date(activity.createdAt).toLocaleString()}</time></div></article>)}</div> : <div className="workspace-empty compact"><SectionEmblem name="changelog" /><p>No activity recorded yet.</p><small>Your portfolio updates will appear here.</small></div>}
              </Card>
            </aside>
          </div>
        </div>
      </div>
    </main>
  )
}

export function ProfilePage() {
  const [profile, setProfile] = useState(null)
  const [academicRecord, setAcademicRecord] = useState(null)
  const [translationLanguage, setTranslationLanguage] = useState('te')
  const [profileImageFile, setProfileImageFile] = useState(null)
  const [profileImagePreview, setProfileImagePreview] = useState('')
  const [profileImageBusy, setProfileImageBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  useEffect(() => {
    Promise.all([api('/profile'), api('/profile/academic-record')])
      .then(([result, academicResult]) => {
        setProfile(result.profile)
        setAcademicRecord(academicResult.record)
      })
      .catch((requestError) => setError(requestError.message))
  }, [])
  useEffect(() => {
    if (!profileImageFile) {
      setProfileImagePreview('')
      return undefined
    }
    const previewUrl = URL.createObjectURL(profileImageFile)
    setProfileImagePreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [profileImageFile])
  const update = (key, value) => setProfile((current) => ({ ...current, [key]: value }))
  const updateTranslation = (key, value) => setProfile((current) => ({
    ...current,
    translations: {
      ...(current.translations || {}),
      [translationLanguage]: {
        ...(current.translations?.[translationLanguage] || {}),
        [key]: value,
      },
    },
  }))
  const submitForReview = async () => {
    setSubmitting(true)
    setNotice('')
    setError('')
    try {
      await api('/profile/submit', { method: 'POST' })
      const result = await api('/profile')
      setProfile(result.profile)
      setNotice('Your portfolio was submitted for administrator review.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }
  const uploadProfileImage = async () => {
    if (!profileImageFile) {
      setError('Choose a PNG, JPEG, or WebP image first.')
      return
    }
    setProfileImageBusy(true)
    setError('')
    setNotice('')
    try {
      const body = new FormData()
      body.append('image', profileImageFile)
      const result = await api('/profile/image', { method: 'POST', body })
      setProfile((current) => ({
        ...current,
        brandKit: { ...current.brandKit, profileImageUrl: result.imageUrl },
        approvalStatus: result.approvalStatus,
        isPublished: result.isPublished,
      }))
      setProfileImageFile(null)
      setNotice('Profile image uploaded and saved. Submit the updated portfolio for approval before it appears publicly.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setProfileImageBusy(false)
    }
  }
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const result = await api('/profile', { method: 'PATCH', body: jsonBody(profile) })
      setProfile((current) => ({ ...current, ...result.profile, name: current.name, email: current.email }))
      setNotice('Your profile was saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  if (error && !profile) return <main className="container"><Notice error>{error}</Notice></main>
  if (!profile) return <Loading />
  return (
    <main className="container dashboard narrow">
      <SectionTitle eyebrow="PROFILE SETTINGS" title="Tell your story" description="Your contact details stay private unless you choose to show them." />
      <div className="profile-save-bar"><p className="muted">Profile details save here; Discover fields are search filters only.</p><button className="button" type="submit" form="profile-settings-form" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div>
      <form id="profile-settings-form" className="form-stack" onSubmit={save}>
        <Card className="form-grid">
          <label>Public profile URL<input value={`/portfolio/${encodeURIComponent(profile.publicId || profile.slug)}`} disabled /><small>This link becomes public after administrator approval.</small></label>
          <label>Profile address<input required minLength="3" maxLength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" value={profile.slug} onChange={(event) => update('slug', event.target.value)} /><small>Lowercase letters, numbers, and hyphens.</small></label>
          <label>Professional headline<input maxLength="180" value={profile.headline || ''} onChange={(event) => update('headline', event.target.value)} placeholder="e.g. Computer Science student & frontend developer" /></label>
          <label>Location<input maxLength="200" value={profile.location || ''} onChange={(event) => update('location', event.target.value)} /></label>
          <label>College / university<input maxLength="200" value={profile.college || ''} onChange={(event) => update('college', event.target.value)} /></label>
          <label>Degree<input maxLength="150" value={profile.degree || ''} onChange={(event) => update('degree', event.target.value)} /></label>
          <label>Department<input maxLength="150" value={profile.department || ''} onChange={(event) => update('department', event.target.value)} /></label>
          <label>Graduation year<input type="number" min="1900" max="2200" value={profile.graduationYear || ''} onChange={(event) => update('graduationYear', event.target.value ? Number(event.target.value) : null)} /></label>
          <label className="span-two">About me<textarea rows="5" maxLength="5000" value={profile.about || ''} onChange={(event) => update('about', event.target.value)} /></label>
          <label className="span-two">Career objective<textarea rows="3" maxLength="3000" value={profile.careerObjective || ''} onChange={(event) => update('careerObjective', event.target.value)} /></label>
          <label>Phone<input maxLength="40" value={profile.phone || ''} onChange={(event) => update('phone', event.target.value)} /></label>
          <div className="privacy-options"><label className="check"><input type="checkbox" checked={Boolean(profile.emailPublic)} onChange={(event) => update('emailPublic', event.target.checked)} />Show my email publicly</label><label className="check"><input type="checkbox" checked={Boolean(profile.phonePublic)} onChange={(event) => update('phonePublic', event.target.checked)} />Show my phone publicly</label></div>
        </Card>
        <Card className="academic-record-card">
          <p className="eyebrow">ACADEMIC RECORD</p>
          <h2>Official enrollment</h2>
          {academicRecord
            ? <div className="form-grid">{[['Department', academicRecord.department], ['Course', academicRecord.course], ['Year', academicRecord.year], ['Batch', academicRecord.batch], ['Semester', academicRecord.semester]].map(([label, value]) => <p key={label}><strong>{label}:</strong> {value || '—'}</p>)}</div>
            : <p className="muted">Your academic enrollment details have not been assigned yet.</p>}
          <p className="muted small-text">These private records are maintained by an administrator and are not shown on your public portfolio.</p>
        </Card>
        <Card><p className="eyebrow">PORTFOLIO SECTIONS</p><div className="privacy-options">{['about', 'objective', 'skills', 'education', 'projects', 'certifications', 'experience', 'internships', 'fellowships', 'achievements', 'social-links', 'career-preferences', 'blog', 'testimonials', 'learning-journey', 'resume'].map((section) => <label key={section} className="check"><input type="checkbox" checked={profile.sectionVisibility?.[section] !== false} onChange={(event) => update('sectionVisibility', { ...(profile.sectionVisibility || {}), [section]: event.target.checked })} />Show {section.replace(/-/g, ' ')}</label>)}</div></Card>
        <Card><p className="eyebrow">PORTFOLIO APPEARANCE</p><div className="form-grid">
          <label>Layout<select value={profile.theme?.layout || 'modern'} onChange={(event) => update('theme', { ...profile.theme, layout: event.target.value })}><option value="modern">Modern</option><option value="minimal">Minimal</option><option value="developer">Developer</option><option value="creative">Creative</option></select></label>
          <label>Primary color<input type="color" value={profile.theme?.primaryColor || '#18C9C4'} onChange={(event) => update('theme', { ...profile.theme, primaryColor: event.target.value })} /></label>
          <label>Secondary color<input type="color" value={profile.theme?.secondaryColor || '#07515B'} onChange={(event) => update('theme', { ...profile.theme, secondaryColor: event.target.value })} /></label>
          <label>Background color<input type="color" value={profile.theme?.backgroundColor || '#F5FAF9'} onChange={(event) => update('theme', { ...profile.theme, backgroundColor: event.target.value })} /></label>
          <label>Gradient start<input type="color" value={profile.theme?.gradientStart || profile.theme?.primaryColor || '#18C9C4'} onChange={(event) => update('theme', { ...profile.theme, gradientStart: event.target.value })} /></label>
          <label>Gradient end<input type="color" value={profile.theme?.gradientEnd || profile.theme?.secondaryColor || '#07515B'} onChange={(event) => update('theme', { ...profile.theme, gradientEnd: event.target.value })} /></label>
          <label>Font<select value={profile.theme?.font || 'system'} onChange={(event) => update('theme', { ...profile.theme, font: event.target.value })}><option value="system">System</option><option value="serif">Serif</option><option value="sans">Sans</option></select></label>
          <label className="check"><input type="checkbox" checked={profile.theme?.animationEnabled !== false} onChange={(event) => update('theme', { ...profile.theme, animationEnabled: event.target.checked })} />Enable subtle motion</label>
        </div></Card>
        <div className="theme-live-preview" style={{ '--preview-start': profile.theme?.gradientStart || '#18C9C4', '--preview-end': profile.theme?.gradientEnd || '#07515B', '--preview-background': profile.theme?.backgroundColor || '#F5FAF9' }}>{profileImagePreview || profile.brandKit?.profileImageUrl ? <img className="profile-image-preview" src={profileImagePreview || resolveAssetUrl(profile.brandKit.profileImageUrl)} alt="Profile image preview" /> : <span className="preview-monogram">{profile.brandKit?.monogram || profile.name.slice(0, 2).toUpperCase()}</span>}<strong>{profile.name}</strong><span>{profile.headline || 'Your professional headline'}</span><span>Live preview · Save profile to publish changes</span></div>
        <Card><div className="card-heading"><div><p className="eyebrow">VISUAL BRAND KIT</p><h2>Identity & assets</h2></div><span className="status-pill">Saved with profile</span></div><div className="form-grid">
          <label>Monogram<input maxLength="5" value={profile.brandKit?.monogram || ''} onChange={(event) => update('brandKit', { ...profile.brandKit, monogram: event.target.value })} /></label>
          <label>Logo image URL<input type="url" maxLength="2048" value={profile.brandKit?.logoUrl || ''} onChange={(event) => update('brandKit', { ...profile.brandKit, logoUrl: event.target.value })} /></label>
          <label>Profile image URL<input type="text" maxLength="2048" value={profile.brandKit?.profileImageUrl || ''} onChange={(event) => update('brandKit', { ...profile.brandKit, profileImageUrl: event.target.value })} /></label>
          <label>Banner image URL<input type="url" maxLength="2048" value={profile.brandKit?.bannerUrl || ''} onChange={(event) => update('brandKit', { ...profile.brandKit, bannerUrl: event.target.value })} /></label>
          <label>Brand accent<input type="color" value={profile.brandKit?.accentColor || '#18C9C4'} onChange={(event) => update('brandKit', { ...profile.brandKit, accentColor: event.target.value })} /></label>
          <label>Brand secondary<input type="color" value={profile.brandKit?.secondaryColor || '#07515B'} onChange={(event) => update('brandKit', { ...profile.brandKit, secondaryColor: event.target.value })} /></label>
        </div><div className="profile-image-upload"><div>{profileImagePreview || profile.brandKit?.profileImageUrl ? <img src={profileImagePreview || resolveAssetUrl(profile.brandKit.profileImageUrl)} alt="Selected profile image" /> : <span className="preview-monogram">{profile.brandKit?.monogram || profile.name.slice(0, 2).toUpperCase()}</span>}<p className="muted small-text">PNG, JPEG, or WebP · up to 3 MB</p></div><label>Choose profile image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setProfileImageFile(event.target.files?.[0] || null)} /></label><button className="button button-outline small" type="button" disabled={!profileImageFile || profileImageBusy} onClick={uploadProfileImage}>{profileImageBusy ? 'Uploading…' : 'Upload and save image'}</button></div><p className="muted small-text">Uploaded profile images are stored securely with a random filename. External logo and banner URLs must use HTTP or HTTPS.</p></Card>
        <Card><div className="card-heading"><div><p className="eyebrow">LOCALIZED PORTFOLIO</p><h2>English · తెలుగు · हिन्दी</h2></div><label>Language<select value={translationLanguage} onChange={(event) => setTranslationLanguage(event.target.value)}><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select></label></div><div className="form-grid">
          <label className="span-two">Translated headline<input maxLength="180" value={profile.translations?.[translationLanguage]?.headline || ''} onChange={(event) => updateTranslation('headline', event.target.value)} /></label>
          <label className="span-two">Translated About<textarea rows="4" maxLength="5000" value={profile.translations?.[translationLanguage]?.about || ''} onChange={(event) => updateTranslation('about', event.target.value)} /></label>
          <label className="span-two">Translated career objective<textarea rows="3" maxLength="3000" value={profile.translations?.[translationLanguage]?.careerObjective || ''} onChange={(event) => updateTranslation('careerObjective', event.target.value)} /></label>
          <label>Localized SEO title<input maxLength="180" value={profile.translations?.[translationLanguage]?.metaTitle || ''} onChange={(event) => updateTranslation('metaTitle', event.target.value)} /></label>
          <label>Localized SEO description<input maxLength="300" value={profile.translations?.[translationLanguage]?.metaDescription || ''} onChange={(event) => updateTranslation('metaDescription', event.target.value)} /></label>
        </div><p className="muted small-text">Translations are stored in MongoDB with your profile and selected on the public portfolio URL using `?lang=en`, `?lang=te`, or `?lang=hi`.</p></Card>
        <Card><p className="eyebrow">PORTFOLIO APPROVAL</p><p><strong>Status:</strong> {profile.approvalStatus || 'draft'}</p>{profile.approvalStatus === 'rejected' ? <p className="notice error">Admin feedback: {profile.rejectionReason}</p> : null}<p className="muted small-text">Save your changes, then submit your portfolio for review. Only public items appear after approval. Editing an approved portfolio makes it private until it is approved again.</p></Card>
        <Card className="profile-qr-panel"><div className="card-heading"><div><p className="eyebrow">PORTFOLIO SHARING</p><h2>Your portfolio QR code</h2></div><SectionEmblem name="quick" /></div>
          {profile.approvalStatus === 'approved' && profile.isPublished
            ? <><p className="muted small-text">Permanent public URL: /portfolio/{encodeURIComponent(profile.publicId || profile.slug)}</p><p className="muted small-text">This QR code contains only your unique public portfolio link. Scanning it opens the portfolio with your current visibility settings.</p><PortfolioQRCode url={`/portfolio/${encodeURIComponent(profile.publicId || profile.slug)}`} filename={`${profile.name || 'student'}-${profile.publicId || profile.slug}-portfolio`} triggerLabel="View QR Code" /></>
            : <p className="muted small-text">Your QR code becomes available after your portfolio is approved and published.</p>}
        </Card>
        <Notice>{notice}</Notice><Notice error>{error}</Notice><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
        <button type="button" className="button button-outline" disabled={submitting || busy || profile.approvalStatus === 'pending'} onClick={submitForReview}>{submitting ? 'Submitting…' : profile.approvalStatus === 'pending' ? 'Awaiting review' : 'Submit portfolio for review'}</button>
      </form>
    </main>
  )
}

export function ItemsPage() {
  const { type } = useParams()
  const config = resourceTypes.find(([value]) => value === type)
  const [items, setItems] = useState([])
  const [form, setForm] = useState({})
  const [editing, setEditing] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [categories, setCategories] = useState({})
  const [search, setSearch] = useState('')
  const [visibility, setVisibility] = useState('all')
  const [sortOrder, setSortOrder] = useState('newest')
  const [previewId, setPreviewId] = useState('')
  const [visibleAnswers, setVisibleAnswers] = useState({})
  const fields = itemFields[type]
  const privateOnly = ['code-example', 'interview-question'].includes(type)
  const refresh = () => api(`/items/${type}`).then((result) => setItems(result.items))
  useEffect(() => {
    if (config) Promise.all([refresh(), api('/config/public').then((result) => setCategories(result.categories || {}))])
      .catch((requestError) => setError(requestError.message))
  }, [type])
  const reset = () => { setEditing(''); setForm({}); setNotice('') }
  if (!config || !fields) return <main className="container"><SectionTitle title="Section not found" /><Link to="/dashboard">Back to dashboard</Link></main>
  const save = async (event) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    const payload = { ...form }
    for (const [key, , kind] of fields) {
      if (kind === 'number' && payload[key] !== '' && payload[key] !== undefined) payload[key] = Number(payload[key])
      if (kind === 'list' && typeof payload[key] === 'string') payload[key] = payload[key].split(',').map((item) => item.trim()).filter(Boolean)
      if (kind === 'checkbox') payload[key] = Boolean(payload[key])
      if (kind === 'json' && typeof payload[key] === 'string') {
        try {
          payload[key] = payload[key].trim() ? JSON.parse(payload[key]) : []
        } catch {
          setError(`${key} must contain valid JSON.`)
          setBusy(false)
          return
        }
      }
    }
    try {
      await api(`/items/${type}${editing ? `/${editing}` : ''}`, { method: editing ? 'PATCH' : 'POST', body: jsonBody({ payload, isPublic: form.isPublic !== false }) })
      await refresh()
      reset()
      setNotice(`${config[1].slice(0, -1)} ${editing ? 'updated' : 'added'}.`)
    } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }
  const edit = (item) => {
    const next = { ...item, isPublic: item.isPublic !== false }
    if (Array.isArray(next.technologies)) next.technologies = next.technologies.join(', ')
    for (const key of ['architectureNodes', 'architectureEdges']) {
      if (Array.isArray(next[key])) next[key] = JSON.stringify(next[key], null, 2)
    }
    setForm(next)
    setEditing(item.id)
    setError('')
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    window.scrollTo({ top: 0, behavior })
  }
  const remove = async (id) => {
    if (!window.confirm('Delete this item? This cannot be undone.')) return
    try {
      await api(`/items/${type}/${id}`, { method: 'DELETE' })
      await refresh()
      setNotice('Item deleted.')
      if (editing === id) reset()
    } catch (requestError) { setError(requestError.message) }
  }
  const updateQuestionProgress = async (item, changes) => {
    const payload = Object.fromEntries(fields.map(([key]) => [key, item[key]]))
    payload.attempts = (Number(item.attempts) || 0) + (changes.practice ? 1 : 0)
    payload.mastered = changes.mastered === undefined ? Boolean(item.mastered) : changes.mastered
    payload.lastPracticedAt = changes.practice ? new Date().toISOString() : item.lastPracticedAt || null
    try {
      await api(`/items/interview-question/${item.id}`, { method: 'PATCH', body: jsonBody({ payload }) })
      await refresh()
      setNotice(changes.practice ? 'Practice progress saved.' : 'Question progress updated.')
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  const visibleItems = useMemo(() => items
    .filter((item) => visibility === 'all' || (visibility === 'public' ? item.isPublic : !item.isPublic))
    .filter((item) => JSON.stringify(item).toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => {
      if (sortOrder === 'name') return String(a.name || a.title || a.role || a.institution || '').localeCompare(String(b.name || b.title || b.role || b.institution || ''))
      const firstDate = new Date(a.updatedAt || a.createdAt || 0).getTime()
      const secondDate = new Date(b.updatedAt || b.createdAt || 0).getTime()
      return sortOrder === 'oldest' ? firstDate - secondDate : secondDate - firstDate
    }), [items, search, visibility, sortOrder])
  return (
    <main className="container dashboard">
      <SectionTitle eyebrow="PORTFOLIO CONTENT" title={config[1]} description="Add, update, and choose which items appear on your public portfolio." />
      <div className="content-layout">
        <Card><h2>{editing ? 'Edit item' : `Add ${config[1].replace(/s$/, '').toLowerCase()}`}</h2><form onSubmit={save} className="form-stack">
          {fields.map(([key, label, kind, required]) => {
            const taxonomy = key === 'category'
              ? ({ skill: 'skills', project: 'projects', certification: 'certificates', education: 'education', achievement: 'achievements', 'career-preference': 'career' }[type])
              : key === 'type' && type === 'experience' ? 'career' : null
            const choices = taxonomy ? categories[taxonomy] || [] : []
            return <label key={key}>{label}{kind === 'textarea' || kind === 'json' ? <textarea required={required} rows={kind === 'json' ? 8 : key === 'content' || key === 'quote' || key === 'code' || key === 'answer' ? '8' : '4'} value={form[key] || ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} placeholder={kind === 'json' ? (key === 'architectureNodes' ? '[{\"id\":\"frontend\",\"label\":\"React UI\",\"category\":\"frontend\"}]' : '[{\"from\":\"frontend\",\"to\":\"api\",\"label\":\"HTTP\"}]') : undefined} /> : kind === 'checkbox' ? <span className="check"><input type="checkbox" checked={Boolean(form[key])} onChange={(event) => setForm({ ...form, [key]: event.target.checked })} /> Yes</span> : ['select', 'language', 'difficulty'].includes(kind) ? <select required={required} value={form[key] || (kind === 'language' ? 'javascript' : kind === 'difficulty' ? 'intermediate' : 'draft')} onChange={(event) => setForm({ ...form, [key]: event.target.value })}>{(kind === 'language' ? ['javascript', 'jsx', 'json'] : kind === 'difficulty' ? ['beginner', 'intermediate', 'advanced'] : ['draft', 'published']).map((choice) => <option key={choice} value={choice}>{choice[0].toUpperCase() + choice.slice(1)}</option>)}</select> : taxonomy && choices.length ? <select required={required} value={form[key] || ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })}><option value="">Select</option>{choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}</select> : <input required={required} type={kind === 'list' ? 'text' : kind} min={kind === 'number' && key === 'level' ? '0' : undefined} max={kind === 'number' && key === 'level' ? '100' : undefined} value={form[key] ?? ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />}</label>
          })}
          {!privateOnly ? <label className="check"><input type="checkbox" checked={form.isPublic !== false} onChange={(event) => setForm({ ...form, isPublic: event.target.checked })} />Show this item publicly</label> : <p className="muted small-text">This owner-only content is never published to your portfolio.</p>}
          <Notice>{notice}</Notice><Notice error>{error}</Notice>
          <div className="actions"><button className="button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Update item' : 'Add item'}</button>{editing ? <button className="button button-outline" type="button" onClick={reset}>Cancel</button> : null}</div>
        </form></Card>
        <div className="item-list">
          <Card className="item-tools">
            <label>Search {config[1].toLowerCase()}<input className="search-input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search saved content" /></label>
            <label>Visibility<select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="all">All items</option><option value="public">Public</option><option value="private">Private</option></select></label>
            <label>Sort<select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option value="newest">Recently updated</option><option value="oldest">Oldest updated</option><option value="name">Name</option></select></label>
          </Card>
          {visibleItems.map((item) => <Card key={item.id}>
            <div className="card-heading"><div><h3>{item.name || item.title || item.role || item.institution || item.platform || item.jobTitle || 'Portfolio item'}</h3><p className="muted">{item.category || item.organization || item.degree || item.label || item.type || 'Saved item'}</p></div><span className={item.isPublic ? 'status-pill live' : 'status-pill'}>{item.type === 'blog' && item.status === 'draft' ? 'Draft' : item.isPublic ? 'Public' : 'Private'}</span></div>
            {type === 'code-example' ? <div className="code-example-preview"><p className="muted">{item.description || 'Saved syntax-highlighted example'} · {item.language}</p><pre><code dangerouslySetInnerHTML={{ __html: Prism.highlight(item.code || '', Prism.languages[item.language] || Prism.languages.javascript, item.language || 'javascript') }} /></pre><p className="muted small-text">Execution is disabled. Code is displayed only and is never run by the API.</p></div> : null}
            {type === 'interview-question' ? <div className="interview-question-card"><div className="card-heading"><span className="status-pill">{item.difficulty}</span><span className="muted">{item.attempts || 0} practice attempts</span></div><p>{item.question}</p>{visibleAnswers[item.id] ? <div className="interview-answer"><strong>Suggested answer</strong><p>{item.answer}</p>{item.explanation ? <><strong>Explanation</strong><p>{item.explanation}</p></> : null}{item.challenge ? <><strong>Try it</strong><p>{item.challenge}</p></> : null}</div> : null}<div className="actions"><button className="button button-outline small" onClick={() => setVisibleAnswers((current) => ({ ...current, [item.id]: !current[item.id] }))}>{visibleAnswers[item.id] ? 'Hide answer' : 'Reveal answer'}</button><button className="button button-outline small" onClick={() => updateQuestionProgress(item, { practice: true })}>Mark practiced</button><button className="button button-outline small" onClick={() => updateQuestionProgress(item, { mastered: !item.mastered })}>{item.mastered ? 'Unmark mastered' : 'Mark mastered'}</button></div></div> : null}
            {previewId === item.id && type !== 'code-example' ? <div className="item-preview"><p className="eyebrow">CONTENT PREVIEW</p><pre>{JSON.stringify(item, null, 2)}</pre></div> : null}
            <div className="actions">{type !== 'code-example' ? <button className="button button-outline small" onClick={() => setPreviewId(previewId === item.id ? '' : item.id)}>{previewId === item.id ? 'Close preview' : 'Preview'}</button> : null}<button className="button button-outline small" onClick={() => edit(item)}>Edit</button><button className="button button-danger small" onClick={() => remove(item.id)}>Delete</button></div>
          </Card>)}
          {items.length === 0 ? <Card><h3>No {config[1].toLowerCase()} yet</h3><p className="muted">Use the form to add your first one.</p></Card> : null}
          {items.length > 0 && visibleItems.length === 0 ? <Card><h3>No matching items</h3><p className="muted">Try another search or visibility filter.</p></Card> : null}
        </div>
      </div>
    </main>
  )
}

export function ResumePage() {
  const [resume, setResume] = useState(null)
  const [file, setFile] = useState(null)
  const [isPublic, setIsPublic] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const refresh = () => api('/resume').then((result) => {
    setResume(result.resume)
    setIsPublic(Boolean(result.resume?.isPublic))
  })
  useEffect(() => {
    refresh().catch((requestError) => setError(requestError.message)).finally(() => setLoading(false))
  }, [])
  const upload = async (event) => {
    event.preventDefault()
    if (!file) return setError('Select a PDF file first.')
    setBusy(true); setError(''); setNotice('')
    try {
      const body = new FormData()
      body.append('resume', file)
      body.append('isPublic', String(isPublic))
      await api('/resume', { method: 'POST', body })
      await refresh()
      setFile(null)
      event.target.reset()
      setNotice('Resume uploaded. Portfolio approval is required before it can appear publicly.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  const changeVisibility = async (value) => {
    setIsPublic(value)
    setError(''); setNotice('')
    try {
      const result = await api('/resume/visibility', { method: 'PATCH', body: jsonBody({ isPublic: value }) })
      setResume(result.resume)
      setNotice(value ? 'Resume visibility enabled; approval is required before it is public.' : 'Resume is private.')
    } catch (requestError) {
      setIsPublic(Boolean(resume?.isPublic))
      setError(requestError.message)
    }
  }
  const remove = async () => {
    if (!window.confirm('Delete your saved resume?')) return
    setBusy(true); setError(''); setNotice('')
    try {
      await api('/resume', { method: 'DELETE' })
      setResume(null); setIsPublic(false)
      setNotice('Resume deleted.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  const download = async () => {
    setError('')
    try {
      await downloadApiFile('/resume/download', resume.originalName)
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  return <main className="container dashboard resume-dashboard">
    <SectionTitle eyebrow="RESUME CENTER" title="Build and manage your resume" description="Create a profile-backed resume, save versions, export a PDF, or manage an existing private PDF upload." />
    <ResumeBuilder />
    {loading ? <Loading /> : <Card>
      {resume ? <><div className="card-heading"><div><p className="eyebrow">SAVED RESUME</p><h2>{resume.originalName}</h2><p className="muted">{(resume.size / 1024).toFixed(0)} KB · Updated {new Date(resume.updatedAt).toLocaleDateString()} · {resume.downloadCount || 0} downloads</p></div><span className={resume.isPublic ? 'status-pill live' : 'status-pill'}>{resume.isPublic ? 'Public after approval' : 'Private'}</span></div><div className="actions"><button type="button" className="button button-outline" onClick={download}>Download PDF</button><button type="button" className="button button-danger" disabled={busy} onClick={remove}>Delete resume</button></div><label className="check"><input type="checkbox" checked={isPublic} onChange={(event) => changeVisibility(event.target.checked)} />Allow the resume to appear on my approved portfolio</label></> : <p className="muted">No resume uploaded yet.</p>}
      <form className="form-stack resume-upload" onSubmit={upload}><label>{resume ? 'Replace PDF resume' : 'Upload PDF resume'}<input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>{!resume ? <label className="check"><input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />Allow the resume to appear on my approved portfolio</label> : null}<button className="button" disabled={busy || !file}>{busy ? 'Uploading…' : resume ? 'Replace resume' : 'Upload resume'}</button></form>
    </Card>}
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
  </main>
}

export function PublicPortfolioPage({ slugOverride = '', previewMode = false, trackingEnabled = true, showControls = true }) {
  const { slug: routeSlug } = useParams()
  const slug = slugOverride || routeSlug
  const [searchParams, setSearchParams] = useSearchParams()
  const language = ['en', 'te', 'hi'].includes(searchParams.get('lang')) ? searchParams.get('lang') : 'en'
  const recruiterMode = searchParams.get('mode') === 'recruiter'
  const [profile, setProfile] = useState(null)
  const [enabledSections, setEnabledSections] = useState(null)
  const [error, setError] = useState('')
  const [trackingError, setTrackingError] = useState('')
  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' })
  const [contactBusy, setContactBusy] = useState(false)
  const [contactNotice, setContactNotice] = useState('')
  const [contactError, setContactError] = useState('')
  const [previewDevice, setPreviewDevice] = useState('desktop')
  const [presentation, setPresentation] = useState(false)
  const [presentationIndex, setPresentationIndex] = useState(0)
  const [scrollRevealEnabled, setScrollRevealEnabled] = useState(false)
  const portfolioRootRef = useRef(null)
  useEffect(() => {
    Promise.all([
    previewMode ? api(`/portfolio-tools/preview?lang=${language}`) : api(`/public/${encodeURIComponent(slug)}?lang=${language}`),
      api('/config/public'),
    ]).then(([portfolio, config]) => {
      setProfile(portfolio.profile)
      setEnabledSections(config.sections || [])
    }).catch((requestError) => setError(requestError.message))
  }, [slug, language])
  useEffect(() => {
    if (!profile || previewMode) return undefined
    const title = `${profile.metaTitle || `${profile.name} — Portfolio`} | Students Portfolio`
    const description = String(profile.metaDescription || profile.about || profile.headline || 'Explore this professional portfolio.').replace(/\s+/g, ' ').slice(0, 160)
    document.title = title
    const setMeta = (selector, attribute, value) => {
      let tag = document.head.querySelector(selector)
      if (!tag) {
        tag = document.createElement('meta')
        tag.setAttribute(attribute, selector.includes('property=') ? selector.match(/property="([^"]+)"/)[1] : selector.match(/name="([^"]+)"/)[1])
        document.head.appendChild(tag)
      }
      tag.content = value
    }
    setMeta('meta[name="description"]', 'name', description)
    setMeta('meta[property="og:title"]', 'property', title)
    setMeta('meta[property="og:description"]', 'property', description)
    return () => {
      document.title = 'Students Portfolio'
      document.head.querySelector('meta[name="description"]')?.setAttribute('content', 'Build and share a professional portfolio of your skills, projects, and experience.')
      document.head.querySelector('meta[property="og:title"]')?.remove()
      document.head.querySelector('meta[property="og:description"]')?.remove()
    }
  }, [profile, previewMode])
  useEffect(() => {
    if (!profile || !trackingEnabled || previewMode) return undefined
    const key = `helpora_journey_${slug}`
    let sessionId = sessionStorage.getItem(key)
    if (!sessionId) {
      sessionId = crypto.randomUUID()
      sessionStorage.setItem(key, sessionId)
    }
    let active = true
    const record = (eventType, target) => api(`/portfolio-tools/public/${encodeURIComponent(slug)}/journey`, {
      method: 'POST',
      body: jsonBody({ eventType, sessionId, target }),
    }).catch((requestError) => { if (active) setTrackingError(`Visitor tracking unavailable: ${requestError.message}`) })
    record('page', 'portfolio')
    const seen = new Set()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const { journeyTarget, journeyEvent } = entry.target.dataset
        if (!journeyTarget || seen.has(journeyTarget)) continue
        seen.add(journeyTarget)
        record(journeyEvent || 'section', journeyTarget)
      }
    }, { threshold: 0.35 })
    document.querySelectorAll('[data-journey-target]').forEach((section) => observer.observe(section))
    return () => { active = false; observer.disconnect() }
  }, [profile, slug, trackingEnabled, previewMode])
  useEffect(() => {
    const root = portfolioRootRef.current
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!profile || !root || profile.theme?.animationEnabled === false || prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      setScrollRevealEnabled(false)
      return undefined
    }
    const targets = root.querySelectorAll('[data-scroll-reveal]')
    if (!targets.length) {
      setScrollRevealEnabled(false)
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-revealed')
        observer.unobserve(entry.target)
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' })
    targets.forEach((target) => observer.observe(target))
    setScrollRevealEnabled(true)
    return () => observer.disconnect()
  }, [profile])
  const presentationGroups = profile
    ? resourceTypes.filter(([type]) => profile.items.some((item) => item.type === type)
      && (!recruiterMode || ['skill', 'project', 'education', 'certification', 'experience', 'internship', 'fellowship', 'achievement'].includes(type)))
    : []
  const hasCareerSlide = Boolean(profile?.items.some((item) => item.date || item.issueDate || item.endDate || item.startDate || item.practicedAt || item.endYear || item.startYear))
  const presentationSlides = profile ? [
    { key: 'hero', selector: '.public-hero' },
    ...(profile.about ? [{ key: 'about', selector: '.public-about' }] : []),
    ...(profile.careerObjective ? [{ key: 'objective', selector: '.public-objective' }] : []),
    ...(hasCareerSlide ? [{ key: 'career', selector: '.career-map' }] : []),
    ...(profile.resume ? [{ key: 'resume', selector: '#section-resume' }] : []),
    ...presentationGroups.map(([type]) => ({ key: type, selector: `[data-journey-target="${portfolioSectionNames[type] || type}"]` })),
    { key: 'contact', selector: '#section-contact' },
  ] : []
  useEffect(() => {
    if (!presentation) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setPresentation(false)
      else if (event.key === 'ArrowRight' || event.key === ' ') setPresentationIndex((index) => Math.min(presentationSlides.length - 1, index + 1))
      else if (event.key === 'ArrowLeft') setPresentationIndex((index) => Math.max(0, index - 1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [presentation, presentationSlides.length])
  useEffect(() => {
    if (!presentation) return
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    document.querySelector(presentationSlides[presentationIndex]?.selector)?.scrollIntoView({ behavior, block: 'center' })
  }, [presentation, presentationIndex, presentationSlides])
  const PublicRoot = previewMode ? 'div' : 'main'
  if (error) return <PublicRoot className="container"><SectionTitle title="Portfolio unavailable" description={error} /><Link to="/discover" className="button">Discover other students</Link></PublicRoot>
  if (!profile) return <Loading />
  const sectionTranslations = {
    en: { about: 'ABOUT', objective: 'CAREER OBJECTIVE', career: 'CAREER MAP', skill: 'SKILLS', project: 'PROJECTS', education: 'EDUCATION', certification: 'CERTIFICATIONS', experience: 'EXPERIENCE', internship: 'INTERNSHIPS', fellowship: 'FELLOWSHIPS', achievement: 'ACHIEVEMENTS', 'social-link': 'SOCIAL LINKS', 'career-preference': 'CAREER PREFERENCES', blog: 'BLOG ARTICLES', testimonial: 'TESTIMONIALS', learning: 'LEARNING JOURNEY' },
    te: { about: 'నా గురించి', objective: 'వృత్తి లక్ష్యం', career: 'కెరీర్ మ్యాప్', skill: 'నైపుణ్యాలు', project: 'ప్రాజెక్టులు', education: 'విద్య', certification: 'ధృవపత్రాలు', experience: 'అనుభవం', internship: 'ఇంటర్న్‌షిప్‌లు', fellowship: 'ఫెలోషిప్‌లు', achievement: 'విజయాలు', 'social-link': 'సామాజిక లింకులు', 'career-preference': 'వృత్తి అభిరుచులు', blog: 'వ్యాసాలు', testimonial: 'సిఫార్సులు', learning: 'అభ్యాస ప్రయాణం' },
    hi: { about: 'परिचय', objective: 'करियर उद्देश्य', career: 'करियर मानचित्र', skill: 'कौशल', project: 'परियोजनाएँ', education: 'शिक्षा', certification: 'प्रमाणपत्र', experience: 'अनुभव', internship: 'इंटर्नशिप', fellowship: 'फेलोशिप', achievement: 'उपलब्धियाँ', 'social-link': 'सोशल लिंक', 'career-preference': 'करियर प्राथमिकताएँ', blog: 'लेख', testimonial: 'प्रशंसापत्र', learning: 'सीखने की यात्रा' },
  }
  const groups = resourceTypes.filter(([type]) => profile.items.some((item) => item.type === type))
  const recruiterTypes = new Set(['skill', 'project', 'education', 'certification', 'experience', 'internship', 'fellowship', 'achievement'])
  const visibleGroups = recruiterMode ? groups.filter(([type]) => recruiterTypes.has(type)) : groups
  const changeLanguage = (value) => {
    const next = new URLSearchParams(searchParams)
    next.set('lang', value)
    setSearchParams(next)
  }
  const submitContact = async (event) => {
    event.preventDefault()
    setContactBusy(true)
    setContactError('')
    setContactNotice('')
    try {
      const result = await api(`/crm/contact/${encodeURIComponent(slug)}`, {
        method: 'POST',
        body: jsonBody(contactForm),
      })
      setContactNotice(result.message)
      setContactForm({ name: '', email: '', message: '' })
    } catch (requestError) {
      setContactError(requestError.message)
    } finally {
      setContactBusy(false)
    }
  }
  const showSlide = (key) => !presentation || presentationSlides[presentationIndex]?.key === key
  const share = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href)
        .then(() => window.alert('Portfolio link copied'))
        .catch(() => window.prompt('Copy your portfolio link', window.location.href))
    } else {
      window.prompt('Copy your portfolio link', window.location.href)
    }
  }
  const sectionName = (type) => portfolioSectionNames[type] || type
  const isSectionVisible = (key) => enabledSections.includes(key) && profile.sectionVisibility?.[key] !== false
  const careerEvents = profile.items.map((item) => {
    const date = item.date || item.issueDate || item.endDate || item.startDate || item.practicedAt || item.endYear || item.startYear
    return date ? { item, date, title: item.name || item.title || item.role || item.institution || item.organization || item.type } : null
  }).filter(Boolean).sort((a, b) => String(b.date).localeCompare(String(a.date)))
  const calendarToday = new Date()
  const calendarYear = calendarToday.getFullYear()
  const calendarMonth = calendarToday.getMonth()
  const calendarDays = Array.from({ length: new Date(calendarYear, calendarMonth + 1, 0).getDate() }, (_, index) => index + 1)
  const calendarOffset = new Date(calendarYear, calendarMonth, 1).getDay()
  const practicedDays = new Set(profile.items.filter((item) => item.type === 'learning' && item.practicedAt).map((item) => {
    const date = new Date(item.practicedAt)
    return date.getFullYear() === calendarYear && date.getMonth() === calendarMonth ? date.getDate() : null
  }).filter(Boolean))
  const portfolioTheme = profile.theme || {}
  const showcaseLayout = !portfolioTheme.layout || portfolioTheme.layout === 'modern'
  const portfolioBackground = portfolioTheme.backgroundColor || '#F5FAF9'
  const portfolioGradient = portfolioTheme.gradientStart || portfolioTheme.gradientEnd
    ? `linear-gradient(135deg, ${portfolioTheme.gradientStart || portfolioTheme.primaryColor || '#18C9C4'} 0%, transparent 34%), linear-gradient(315deg, ${portfolioTheme.gradientEnd || portfolioTheme.secondaryColor || '#07515B'} 0%, ${portfolioBackground} 72%)`
    : 'none'
  const sectionSkills = profile.items.filter((item) => item.type === 'skill' && isSectionVisible('skills'))
  const sectionProjects = profile.items.filter((item) => item.type === 'project' && isSectionVisible('projects'))
  const portfolioStats = [
    ['Skills', sectionSkills.length],
    ['Projects', sectionProjects.length],
    ['Experience', profile.items.filter((item) => item.type === 'experience' && isSectionVisible('experience')).length],
  ].filter(([, count]) => count > 0)
  const publicSocialLinks = profile.items.filter((item) => item.type === 'social-link' && item.url)
  const hasOverviewPair = Boolean(profile.about && isSectionVisible('about') && sectionSkills.length)
  const greeting = { en: 'Hello,', te: 'నమస్కారం,', hi: 'नमस्ते,' }[language]
  return <PublicRoot ref={portfolioRootRef} className={`public-portfolio theme-${portfolioTheme.layout || 'modern'} ${showcaseLayout ? 'portfolio-showcase' : ''} device-preview--${previewDevice} ${portfolioTheme.animationEnabled === false ? 'motion-disabled' : ''} ${scrollRevealEnabled ? 'scroll-motion-enabled' : ''} ${presentation ? 'presentation-mode' : ''}`} style={{ '--portfolio-accent': portfolioTheme.primaryColor || '#18C9C4', '--portfolio-secondary': portfolioTheme.secondaryColor || '#07515B', backgroundColor: portfolioBackground, backgroundImage: portfolioGradient, fontFamily: portfolioTheme.font === 'serif' ? '"Instrument Serif", Georgia, serif' : portfolioTheme.font === 'sans' ? 'Inter, sans-serif' : undefined }}>
    {!presentation && showControls ? <div className="public-view-controls container">
      <label>Language<select aria-label="Portfolio language" value={language} onChange={(event) => changeLanguage(event.target.value)}><option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option></select></label>
      <div className="device-switcher" aria-label="Live device preview">{[['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Mobile']].map(([device, label]) => <button type="button" key={device} aria-pressed={previewDevice === device} onClick={() => setPreviewDevice(device)}>{label}</button>)}</div>
      <button className="button button-outline small" type="button" onClick={() => { setPresentationIndex(0); setPresentation(true) }}>Presentation mode</button>
      {!recruiterMode ? <button className="button button-outline small" type="button" onClick={() => { const next = new URLSearchParams(searchParams); next.set('mode', 'recruiter'); setSearchParams(next) }}>Recruiter view</button> : <button className="button button-outline small" type="button" onClick={() => { const next = new URLSearchParams(searchParams); next.delete('mode'); setSearchParams(next) }}>Full portfolio</button>}
    </div> : presentation ? <div className="presentation-controls"><span>{presentationIndex + 1} / {presentationSlides.length}</span><button type="button" onClick={() => setPresentationIndex((index) => Math.max(0, index - 1))}>Previous</button><button type="button" onClick={() => setPresentationIndex((index) => Math.min(presentationSlides.length - 1, index + 1))}>Next</button><button type="button" onClick={() => setPresentation(false)}>Exit</button></div> : null}
    <Notice error>{trackingError}</Notice>
    <section className={`public-hero container${showcaseLayout ? ' portfolio-hero' : ''}`} id="portfolio-top" hidden={!showSlide('hero')}>
      {showcaseLayout ? <>
        <div className="portfolio-hero__copy" data-scroll-reveal="up">
          <p className="portfolio-hello">{greeting}</p>
          <h1>I'm <span>{profile.name}</span></h1>
          {profile.verified ? <span className="public-verified-badge">✓ Verified student</span> : null}
          <p className="public-headline">{profile.headline || 'Building my next opportunity'}</p>
          <p className="portfolio-hero__meta">{[profile.college, profile.department, profile.graduationYear, profile.location].filter(Boolean).join(' · ')}</p>
          <div className="actions">
            {sectionProjects.length ? <a className="button" href="#section-projects">View my projects <span aria-hidden="true">→</span></a> : null}
            <a className="button button-outline" href="#section-contact">Contact me</a>
            <button className="button button-outline portfolio-share" type="button" onClick={share}>Share portfolio</button>
            {profile.resume && isSectionVisible('resume') ? <a className="button button-resume" href={`${API_URL}/public/${encodeURIComponent(slug)}/resume`} target="_blank" rel="noreferrer">Download CV <span aria-hidden="true">↓</span></a> : null}
          </div>
          {publicSocialLinks.length ? <div className="portfolio-social-links">{publicSocialLinks.map((item) => <a href={item.url} key={item.id} target="_blank" rel="noreferrer" aria-label={item.label || item.platform}>{item.label || item.platform || 'Social'} <span aria-hidden="true">↗</span></a>)}</div> : null}
        </div>
        <div className="portfolio-hero__art" data-scroll-reveal="right" aria-hidden="true">
          <svg viewBox="0 0 520 340" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs><linearGradient id="portfolio-screen" x1="140" y1="62" x2="370" y2="250" gradientUnits="userSpaceOnUse"><stop stopColor="#0E7278" /><stop offset="1" stopColor="#063D49" /></linearGradient><linearGradient id="portfolio-lid" x1="110" y1="214" x2="400" y2="302" gradientUnits="userSpaceOnUse"><stop stopColor="#D7F3F0" /><stop offset="1" stopColor="#7DCFC8" /></linearGradient><filter id="portfolio-glow" x="30" y="12" width="460" height="320" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="18" /></filter></defs>
            <ellipse cx="268" cy="271" rx="184" ry="25" fill="#13D6CF" fillOpacity=".25" filter="url(#portfolio-glow)" />
            <path d="M142 62c0-9 7-16 16-16h203c9 0 16 7 16 16v150H142V62Z" fill="#092E3C" stroke="#79E3DC" strokeOpacity=".7" strokeWidth="3" />
            <path d="M154 64c0-4 3-7 7-7h196c4 0 7 3 7 7v130H154V64Z" fill="url(#portfolio-screen)" />
            <path d="m178 91 12 9-12 9M199 109h46M178 130l12 9-12 9M199 148h80M178 169l12 9-12 9M199 187h37" stroke="#64E8DD" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
            <path d="m111 211 304 0-35 77H145l-34-77Z" fill="url(#portfolio-lid)" stroke="#B9F4EE" strokeWidth="3" />
            <path d="M239 220h48l12 37h-72l12-37Z" fill="#55B9B5" fillOpacity=".65" />
            <path d="M190 238h24M305 238h24M181 251h29M313 251h29" stroke="#398D91" strokeLinecap="round" strokeWidth="3" />
            <circle cx="105" cy="88" r="37" fill="#0C5E66" stroke="#1BD1CA" strokeOpacity=".7" strokeWidth="2" /><path d="m94 88 8 8 16-18" stroke="#8AF2E9" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
            <circle cx="412" cy="140" r="29" fill="#0C5E66" stroke="#1BD1CA" strokeOpacity=".7" strokeWidth="2" /><path d="m402 132 10-8 10 8v14h-20v-14ZM407 146v-8h10v8" stroke="#8AF2E9" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
            <circle cx="385" cy="58" r="3" fill="#75F3E9" /><circle cx="404" cy="42" r="2" fill="#75F3E9" /><circle cx="425" cy="61" r="2.5" fill="#75F3E9" />
          </svg>
        </div>
      </> : <>
        <p className="eyebrow" data-scroll-reveal="up">{recruiterMode ? 'RECRUITER VIEW' : 'PROFESSIONAL PORTFOLIO'}</p>{profile.brandKit?.profileImageUrl ? <img className="brand-profile-image" data-scroll-reveal="right" src={resolveAssetUrl(profile.brandKit.profileImageUrl)} alt={`${profile.name} portrait`} loading="lazy" /> : null}<h1 data-scroll-reveal="up">{profile.name}</h1>{profile.verified ? <span className="public-verified-badge" data-scroll-reveal="up">✓ Verified student</span> : null}<p className="public-headline" data-scroll-reveal="up">{profile.headline || 'Building my next opportunity'}</p><p className="muted" data-scroll-reveal="up">{[profile.college, profile.department, profile.graduationYear, profile.location].filter(Boolean).join(' · ')}</p><div className="actions" data-scroll-reveal="up"><button className="button" onClick={share}>Copy portfolio link</button><a className="button button-outline" href="#section-contact">Contact me</a></div>{profile.resume && isSectionVisible('resume') ? <a className="text-link recruiter-resume" data-scroll-reveal="up" href={`${API_URL}/public/${encodeURIComponent(slug)}/resume`} target="_blank" rel="noreferrer">Download resume ↗</a> : null}
      </>}
    </section>
    <div className={`container public-content${hasOverviewPair && showcaseLayout ? ' portfolio-overview-paired' : ''}`}>
      {profile.about && isSectionVisible('about') ? <Card className="public-about" id="section-about" data-scroll-reveal="left" data-journey-target="about" hidden={!showSlide('about')}>
        <p className="eyebrow"><SectionEmblem name="about" />{sectionTranslations[language].about}</p>
        <div className={`portfolio-about-content${showcaseLayout && profile.brandKit?.profileImageUrl ? ' has-image' : ''}`}>
          <p className="long-text">{profile.about}</p>
          {showcaseLayout && profile.brandKit?.profileImageUrl ? <img className="portfolio-about-image" data-scroll-reveal="right" src={resolveAssetUrl(profile.brandKit.profileImageUrl)} alt={`${profile.name} portrait`} loading="lazy" /> : null}
        </div>
        {showcaseLayout && portfolioStats.length ? <div className="portfolio-stat-row">{portfolioStats.map(([label, count]) => <div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div> : null}
      </Card> : null}
      {profile.careerObjective && isSectionVisible('objective') ? <Card className="public-objective" id="section-objective" data-scroll-reveal="up" data-journey-target="objective" hidden={!showSlide('objective')}><p className="eyebrow"><SectionEmblem name="timeline" />{sectionTranslations[language].objective}</p><p className="long-text">{profile.careerObjective}</p></Card> : null}
      {profile.resume && isSectionVisible('resume') ? <Card id="section-resume" data-scroll-reveal="up" data-journey-target="resume" hidden={!showSlide('resume')}><p className="eyebrow"><SectionEmblem name="resume" />RESUME</p><h3>{profile.resume.originalName}</h3><a className="button button-outline" href={`${API_URL}/public/${encodeURIComponent(slug)}/resume`} target="_blank" rel="noreferrer">Download resume</a></Card> : null}
      {careerEvents.length && ['education', 'experience', 'internships', 'certifications', 'achievements', 'projects', 'learning-journey'].some(isSectionVisible) ? <section className="career-map" id="section-career" data-scroll-reveal="up" data-journey-target="career" hidden={!showSlide('career')}>
        <p className="eyebrow"><SectionEmblem name="timeline" />{sectionTranslations[language].career}</p><h2 className="career-map-title">The path so far</h2>
        <div className="career-track">{careerEvents.map(({ item, date, title }, index) => <article className="career-event" data-scroll-reveal="timeline" style={{ '--portfolio-reveal-delay': `${Math.min(index, 6) * 70}ms` }} key={`${item.id}-${date}`}><SectionEmblem name={item.type === 'education' ? 'education' : item.type === 'certification' ? 'certifications' : item.type === 'achievement' ? 'achievements' : item.type === 'skill' ? 'skills' : item.type === 'learning' ? 'learning' : item.type === 'project' ? 'projects' : 'experience'} /><div><time>{date}</time><h3>{title}</h3><p className="muted">{[item.organization, item.institution, item.degree, item.category].filter(Boolean).join(' · ')}</p></div></article>)}</div>
      </section> : null}
      {visibleGroups.map(([type, label]) => {
        const visibilityKey = sectionName(type)
        if (!isSectionVisible(visibilityKey)) return null
        const emblemType = type === 'certification' ? 'certifications' : type === 'achievement' ? 'achievements' : type === 'career-preference' ? 'experience' : type === 'testimonial' ? 'testimonials' : type
        const sectionItems = profile.items.filter((item) => item.type === type)
        return <section key={type} id={`section-${visibilityKey}`} data-scroll-reveal="up" data-journey-target={visibilityKey} hidden={!showSlide(type)} className={type === 'project' ? 'public-projects-section portfolio-projects-section' : type === 'skill' ? 'portfolio-skills-section' : undefined}>
          <p className="eyebrow"><SectionEmblem name={emblemType} />{sectionTranslations[language][type] || label.toUpperCase()}</p>
          {type === 'learning' ? <div className="practice-calendar"><div className="card-heading"><h3>Learning activity</h3><span>{calendarToday.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span></div><div className="calendar-grid">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <span className="calendar-label" key={`${day}-${index}`}>{day}</span>)}{Array.from({ length: calendarOffset }, (_, index) => <span key={`blank-${index}`} />)}{calendarDays.map((day) => <span key={day} className={practicedDays.has(day) ? 'calendar-day practiced' : 'calendar-day'} title={practicedDays.has(day) ? `Learning activity on day ${day}` : undefined}>{day}</span>)}</div></div> : null}
          <div className={`public-items ${type === 'skill' ? 'skill-showcase' : ''} ${type === 'blog' ? 'article-showcase' : ''} ${type === 'project' ? 'project-showcase' : ''}`}>
            {sectionItems.map((item, index) => {
              const title = item.name || item.title || item.role || item.institution || item.platform || item.jobTitle
              const metadata = [type === 'project' ? '' : item.category, item.organization, item.degree, item.type, item.level != null ? `${item.level}%` : item.progress != null ? `${item.progress}% complete` : ''].filter(Boolean).join(' · ')
              const revealDirection = type === 'project' ? (index % 2 ? 'right' : 'left') : type === 'skill' ? (index % 2 ? 'left' : 'up') : 'up'
              const revealVariant = type === 'project' ? 'project' : type === 'skill' ? 'skill' : 'card'
              return <Card key={item.id} id={type === 'project' ? `project-${item.id}` : undefined} data-scroll-reveal={revealVariant} data-journey-event={type === 'project' ? 'project' : undefined} data-journey-target={type === 'project' ? item.id : undefined} style={{ '--portfolio-reveal-delay': `${Math.min(index, 6) * 70}ms` }} className={`portfolio-reveal--${revealDirection} ${type === 'skill' ? 'skill-card' : type === 'testimonial' ? 'testimonial-card' : type === 'blog' ? 'article-card' : type === 'learning' ? 'learning-card' : ''} ${type === 'project' ? 'project-showcase-card' : ''}`}>
                {type === 'project' ? <div className="project-card__media">
                  {item.featuredImage
                    ? <img className="project-card__image" src={resolveAssetUrl(item.featuredImage)} alt={`${title || 'Project'} preview`} loading="lazy" />
                    : <div className="project-card__placeholder" aria-hidden="true"><span>PROJECT PREVIEW</span><i /><i /><i /></div>}
                  <span className="project-card__index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  {item.category ? <span className="project-card__category">{item.category}</span> : null}
                </div> : item.featuredImage ? <img className="article-image" src={item.featuredImage} alt="" loading="lazy" /> : null}
                {type === 'skill' ? <span className="portfolio-skill-mark" aria-hidden="true">{String(title || '').trim().slice(0, 2).toUpperCase()}</span> : null}
                <h3>{title}</h3>
                {type === 'skill' && item.verificationStatus === 'verified' ? <div className="skill-verification-badge"><span className="status-pill live"><SectionEmblem name="verification" />Verified</span>{item.verificationEvidence?.map((evidence) => <a href={evidence.evidenceUrl} target="_blank" rel="noreferrer" key={`${evidence.evidenceType}-${evidence.evidenceUrl}`}>View {evidence.evidenceType} evidence ↗</a>)}</div> : null}
                {type === 'testimonial' ? <blockquote className="testimonial-quote">“{item.quote}”</blockquote> : null}
                {metadata ? <p className={`muted${type === 'project' ? ' project-card__meta' : ''}`}>{metadata}</p> : null}
                {type === 'learning' && item.progress != null ? <div className="skill-meter" role="img" aria-label={`${item.title}: ${item.progress}% progress`}><span style={{ width: `${Math.min(100, Math.max(0, Number(item.progress) || 0))}%` }} /></div> : null}
                {type === 'learning' && item.goal ? <p className="long-text">{item.goal}</p> : null}
                {type === 'learning' && item.milestone ? <p className="tag-row"><span className="tag">{item.milestone}</span></p> : null}
                {item.activity || item.notes ? <p className="long-text">{item.activity || item.notes}</p> : null}
                {type === 'blog' && item.excerpt ? <p className="muted article-excerpt">{item.excerpt}</p> : null}
                {item.content ? <p className="long-text">{item.content}</p> : null}
                {item.description ? <p className={`long-text${type === 'project' ? ' project-card__description' : ''}`}>{item.description}</p> : null}
                {item.problem || item.solution || item.architecture || item.results ? <div className={`case-study${type === 'project' ? ' project-card__case-study' : ''}`}>{[['Problem', item.problem], ['Solution', item.solution], ['Architecture', item.architecture], ['Results', item.results]].filter(([, value]) => value).map(([heading, value]) => <div key={heading}><strong>{heading}</strong><p className="long-text">{value}</p></div>)}</div> : null}
                {item.technologies?.length || item.skills?.length || item.tags?.length ? <p className={`tag-row${type === 'project' ? ' project-card__technologies' : ''}`}>{(item.technologies || item.skills || item.tags).map((tech) => <span className="tag" key={tech}>{tech}</span>)}</p> : null}
                {item.url || item.repositoryUrl || item.credentialUrl || item.documentUrl ? <div className={`actions${type === 'project' ? ' project-card__actions' : ''}`}>{[[item.url, 'View project'], [item.repositoryUrl, 'Source code'], [item.credentialUrl, 'Verify certificate'], [item.documentUrl, 'Supporting document']].filter(([url]) => url).map(([url, label]) => <a className="text-link" href={url} target="_blank" rel="noreferrer" key={url}>{label} ↗</a>)}</div> : null}
              </Card>
            })}
          </div>
        </section>
      })}
      {profile.teamProjects?.length ? <section className="public-team-projects" id="section-team-projects" data-scroll-reveal="up" data-journey-target="team-projects">
        <p className="eyebrow"><SectionEmblem name="projects" />TEAM PROJECTS</p>
        <div className="public-items project-showcase">
          {profile.teamProjects.map((project, index) => <Card className={`project-showcase-card portfolio-reveal--${index % 2 ? 'right' : 'left'}`} data-scroll-reveal="project" style={{ '--portfolio-reveal-delay': `${Math.min(index, 6) * 70}ms` }} key={project.id}>
            <h3>{project.title}</h3>
            {project.description ? <p className="long-text">{project.description}</p> : null}
            {project.technologies?.length ? <p className="tag-row project-card__technologies">{project.technologies.map((technology) => <span className="tag" key={technology}>{technology}</span>)}</p> : null}
            <p className="muted project-card__meta">{project.progress || 0}% complete</p>
            {project.repositoryUrl || project.liveUrl ? <div className="actions project-card__actions">{project.liveUrl ? <a className="text-link" href={project.liveUrl} target="_blank" rel="noreferrer">View live project ↗</a> : null}{project.repositoryUrl ? <a className="text-link" href={project.repositoryUrl} target="_blank" rel="noreferrer">Source code ↗</a> : null}</div> : null}
          </Card>)}
        </div>
      </section> : null}
      <section id="section-contact" data-journey-target="contact" hidden={!showSlide('contact')} className="public-contact-section">
        <p className="eyebrow"><SectionEmblem name="contact" />CONTACT</p>
        <Card className="public-contact-card" data-scroll-reveal="up">
          <div><h2>Start a conversation</h2><p className="muted">Your message is sent privately to this portfolio owner. Contact details are not displayed publicly.</p></div>
          <form className="form-grid" onSubmit={submitContact}>
            <label>Your name<input required minLength="2" maxLength="120" autoComplete="name" value={contactForm.name} onChange={(event) => setContactForm({ ...contactForm, name: event.target.value })} /></label>
            <label>Email address<input required type="email" maxLength="254" autoComplete="email" value={contactForm.email} onChange={(event) => setContactForm({ ...contactForm, email: event.target.value })} /></label>
            <label className="span-two">Message<textarea required minLength="10" maxLength="10000" rows="5" value={contactForm.message} onChange={(event) => setContactForm({ ...contactForm, message: event.target.value })} /></label>
            <div className="span-two"><Notice>{contactNotice}</Notice><Notice error>{contactError}</Notice>{previewMode ? <p className="muted small-text">Message sending is disabled in this private preview.</p> : <button className="button" disabled={contactBusy}>{contactBusy ? 'Sending…' : 'Send message'}</button>}</div>
          </form>
        </Card>
      </section>
    </div>
    {!previewMode && !presentation ? <footer className="portfolio-site-footer">
      <div className="portfolio-footer-contact" data-scroll-reveal="up">
        <strong>{profile.name}</strong>
        {profile.email ? <a href={`mailto:${profile.email}`}>{profile.email}</a> : null}
        {profile.phone ? <a href={`tel:${profile.phone}`}>{profile.phone}</a> : null}
        {profile.location ? <span>{profile.location}</span> : null}
        <a href="#section-contact">Send a message</a>
      </div>
      {publicSocialLinks.length ? <nav className="portfolio-footer-social" aria-label="Social profiles">{publicSocialLinks.map((item) => <a href={item.url} key={item.id} target="_blank" rel="noreferrer">{item.label || item.platform || 'Social'} ↗</a>)}</nav> : null}
      <div className="portfolio-footer-bottom"><Link to="/discover">Discover more portfolios</Link><span>© {new Date().getFullYear()} Students Portfolio · {profile.name}</span></div>
    </footer> : null}
  </PublicRoot>
}

function StudentAvatar({ profile }) {
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  return <span className="talent-avatar" aria-hidden="true">
    <span>{initials}</span>
    {profile.profileImageUrl ? <img src={resolveAssetUrl(profile.profileImageUrl)} alt="" loading="lazy" /> : null}
  </span>
}

function StudentProfileCard({ profile, compact = false, badge }) {
  const visibleSkills = profile.skills.slice(0, compact ? 4 : 6)
  const detailGroups = [
    ['Projects', profile.projects, (item) => item.title],
    ['Education', profile.education, (item) => [item.degree, item.institution].filter(Boolean).join(' · ') || item.institution],
    ['Certifications', profile.certifications, (item) => [item.name, item.issuer].filter(Boolean).join(' · ')],
    ['Achievements', profile.achievements, (item) => [item.title, item.organization].filter(Boolean).join(' · ')],
  ].filter(([, entries]) => entries?.length)
  const publishedDate = profile.publishedAt && new Date(profile.publishedAt)
  return <Card className={`talent-card${compact ? ' talent-card--compact' : ''}`}>
    <div className="talent-card__identity">
      <StudentAvatar profile={profile} />
      <div className="talent-card__identity-copy">
        {badge ? <p className="talent-card__badge">{badge}</p> : null}
        <h3>{profile.name}</h3>
        <p className="talent-card__headline">{profile.headline || 'Professional portfolio'}</p>
      </div>
    </div>
    {!compact ? <div className="talent-card__meta">
      {profile.college ? <span>{profile.college}</span> : null}
      {[profile.department, profile.graduationYear].filter(Boolean).length ? <span>{[profile.department, profile.graduationYear].filter(Boolean).join(' · ')}</span> : null}
    </div> : null}
    {visibleSkills.length ? <div className="talent-skills" aria-label="Public skills">
      {visibleSkills.map((skill) => <span className="talent-skill" key={`${profile.slug}-${skill}`}>{skill}</span>)}
      {profile.skills.length > visibleSkills.length ? <span className="talent-skill talent-skill--more">+{profile.skills.length - visibleSkills.length}</span> : null}
    </div> : null}
    {!compact && detailGroups.length ? <details className="talent-card__details">
      <summary>Portfolio highlights <span>{detailGroups.reduce((total, [, entries]) => total + entries.length, 0)}</span></summary>
      <div className="talent-card__detail-grid">
        {detailGroups.map(([title, entries, labelFor]) => <section key={title}>
          <h4>{title}</h4>
          <ul>{entries.map((entry, index) => <li key={`${title}-${index}`}>
            <strong>{labelFor(entry) || title}</strong>
            {title === 'Projects' && entry.technologies?.length ? <span>{entry.technologies.slice(0, 4).join(' · ')}</span> : null}
            {title === 'Projects' && entry.description ? <span>{entry.description}</span> : null}
            {title === 'Achievements' && entry.description ? <span>{entry.description}</span> : null}
            {title === 'Education' && entry.department ? <span>{entry.department}</span> : null}
          </li>)}</ul>
        </section>)}
      </div>
    </details> : null}
    <div className="talent-card__footer">
      {publishedDate && !Number.isNaN(publishedDate.getTime()) ? <time dateTime={publishedDate.toISOString()}>Published {publishedDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time> : <span>Published portfolio</span>}
      <Link className="talent-card__link" to={`/portfolio/${profile.slug}`}>View full portfolio <span aria-hidden="true">↗</span></Link>
    </div>
  </Card>
}

function DiscoveryLoadingCards() {
  return <div className="talent-card-grid" aria-label="Loading student profiles" aria-busy="true">
    {[0, 1, 2].map((item) => <Card className="talent-skeleton" key={item}>
      <span className="talent-skeleton__avatar" />
      <span className="talent-skeleton__line talent-skeleton__line--wide" />
      <span className="talent-skeleton__line" />
      <span className="talent-skeleton__line talent-skeleton__line--short" />
      <span className="talent-skeleton__tags" />
    </Card>)}
  </div>
}

export function DiscoveryPage() {
  const { user } = useAuth()
  const [filters, setFilters] = useState({ q: '', college: '', department: '', graduationYear: '', skill: '', technology: '', category: '' })
  const [settledFilters, setSettledFilters] = useState(filters)
  const [results, setResults] = useState({ items: [], featured: [], recent: [], categories: [], page: 1, limit: 9, total: 0, pages: 0 })
  const [sort, setSort] = useState('relevant')
  const [page, setPage] = useState(1)
  const [ownProfile, setOwnProfile] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [profileError, setProfileError] = useState('')
  const [retry, setRetry] = useState(0)
  const query = useMemo(() => new URLSearchParams(Object.entries({
    ...settledFilters,
    sort,
    page: String(page),
    limit: '9',
  }).filter(([, value]) => value)).toString(), [settledFilters, sort, page])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettledFilters(filters)
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [filters])
  useEffect(() => {
    let active = true
    setBusy(true)
    setError('')
    api(`/discovery?${query}`).then((result) => { if (active) setResults(result) }).catch((requestError) => { if (active) { setResults({ items: [], featured: [], recent: [], categories: [], page, limit: 9, total: 0, pages: 0 }); setError(requestError.message) } }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [query, retry])
  useEffect(() => {
    if (user?.role !== 'student') return undefined
    let active = true
    api('/profile')
      .then((result) => { if (active) setOwnProfile(result.profile) })
      .catch((requestError) => { if (active) setProfileError(requestError.message) })
    return () => { active = false }
  }, [user?.role])
  const hasFilters = Object.values(filters).some(Boolean)
  const clearFilters = () => {
    const emptyFilters = { q: '', college: '', department: '', graduationYear: '', skill: '', technology: '', category: '' }
    setFilters(emptyFilters)
    setSettledFilters(emptyFilters)
    setPage(1)
  }
  const changeFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }
  const profileIsPublic = ownProfile?.approvalStatus === 'approved' && ownProfile?.isPublished
  const publicationMessage = profileIsPublic
    ? 'Your portfolio is public. Clear filters or search using a published skill if it does not appear.'
    : ownProfile?.approvalStatus === 'pending'
      ? 'Your portfolio is awaiting administrator review and will appear after approval.'
      : ownProfile?.approvalStatus === 'rejected'
        ? 'Your portfolio needs updates before it can appear. Check the review feedback in your profile settings.'
        : 'Only approved, published portfolios appear here. Add at least one public item, then submit your portfolio for administrator review.'
  const updateSort = (value) => {
    setSort(value)
    setPage(1)
  }
  const updateExploreFilter = (key, value) => {
    setFilters((current) => ({ ...current, skill: key === 'skill' ? value : '', technology: key === 'technology' ? value : '' }))
    setPage(1)
  }
  const directoryItems = results.items || []
  const hasProfiles = directoryItems.length || results.featured?.length || results.recent?.length
  const discoveryProfiles = [...new Map(
    [...(results.featured || []), ...(results.recent || []), ...directoryItems]
      .map((profile) => [profile.slug, profile]),
  ).values()]
  const exploreSkills = [...new Set(discoveryProfiles.flatMap((profile) => profile.skills || []))].slice(0, 12)
  const exploreTechnologies = [...new Set(discoveryProfiles.flatMap((profile) => (profile.projects || []).flatMap((project) => project.technologies || [])))].slice(0, 12)
  const exploreProjects = discoveryProfiles.flatMap((profile) => (profile.projects || []).map((project) => ({ ...project, studentName: profile.name, slug: profile.slug }))).slice(0, 6)
  const exploreAchievements = discoveryProfiles.flatMap((profile) => (profile.achievements || []).map((achievement) => ({ ...achievement, studentName: profile.name, slug: profile.slug }))).slice(0, 6)
  return <main className="talent-explorer">
    <div className="talent-explorer__inner">
      <header className="talent-hero">
        <div>
          <p className="talent-eyebrow"><span /> STUDENT COMMUNITY</p>
          <h1>Student Talent Explorer</h1>
          <p>Discover emerging talent, explore real portfolios, and connect through the work students choose to share.</p>
        </div>
        <div className="talent-hero__metric"><strong>{results.total.toLocaleString()}</strong><span>public portfolios</span></div>
      </header>

      <Card className="talent-search-panel">
        <div className="talent-search-heading">
          <div><h2>Find your next collaborator</h2><p>Search approved, publicly published portfolios by profile details and public skills.</p></div>
          {hasFilters ? <button className="talent-clear-button" type="button" onClick={clearFilters}>Clear filters</button> : null}
        </div>
        <div className="talent-filter-grid">
          {[
            ['q', 'Name or headline', 'Search people and roles'],
            ['college', 'College', 'College or university'],
            ['department', 'Department', 'Department or discipline'],
            ['graduationYear', 'Graduation year', 'e.g. 2026'],
            ['skill', 'Skill', 'e.g. React, Python'],
            ['technology', 'Technology', 'e.g. MongoDB, Figma'],
          ].map(([key, label, placeholder]) => <label key={key}>
            <span>{label}</span>
            <input
              aria-label={label}
              type={key === 'graduationYear' ? 'number' : 'search'}
              min={key === 'graduationYear' ? 1900 : undefined}
              max={key === 'graduationYear' ? 2200 : undefined}
              placeholder={placeholder}
              value={filters[key]}
              onChange={(event) => changeFilter(key, event.target.value)}
            />
          </label>)}
        </div>
        <div className="talent-category-picker">
          <div className="talent-category-picker__heading"><strong>Explore by category</strong><span>Categories use public skills and projects</span></div>
          <div className="talent-category-chips">
            <button type="button" className={!filters.category ? 'selected' : ''} aria-pressed={!filters.category} onClick={() => changeFilter('category', '')}>All categories</button>
            {(results.categories || []).map((category) => <button
              type="button"
              key={category.id}
              className={filters.category === category.id ? 'selected' : ''}
              aria-pressed={filters.category === category.id}
              onClick={() => changeFilter('category', filters.category === category.id ? '' : category.id)}
            >{category.label}</button>)}
          </div>
        </div>
        <div className="talent-search-footer">
          <p>Filters combine. Skills and technologies only match items students have made public.</p>
          <label className="talent-sort">Sort by
            <select value={sort} onChange={(event) => updateSort(event.target.value)} aria-label="Sort student profiles">
              <option value="relevant">Most relevant</option>
              <option value="recent">Recently published</option>
            </select>
          </label>
        </div>
      </Card>

      {error ? <div className="talent-error-state"><Notice error>{error}</Notice><button className="talent-clear-button" type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></div> : null}

      {!busy && !error && (exploreSkills.length || exploreTechnologies.length) ? <section className="talent-section talent-explore-taxonomy">
        <div className="talent-section-heading"><div><p className="talent-eyebrow">DISCOVER PUBLIC EXPERTISE</p><h2>Explore skills &amp; technologies</h2><p>Choose a real skill or technology from published student portfolios.</p></div></div>
        {exploreSkills.length ? <div className="talent-explore-chip-row"><strong>Skills</strong><div>{exploreSkills.map((value) => <button type="button" key={`skill-${value}`} aria-pressed={filters.skill === value} onClick={() => updateExploreFilter('skill', filters.skill === value ? '' : value)}>{value}</button>)}</div></div> : null}
        {exploreTechnologies.length ? <div className="talent-explore-chip-row"><strong>Technologies</strong><div>{exploreTechnologies.map((value) => <button type="button" key={`technology-${value}`} aria-pressed={filters.technology === value} onClick={() => updateExploreFilter('technology', filters.technology === value ? '' : value)}>{value}</button>)}</div></div> : null}
      </section> : null}

      {busy ? <DiscoveryLoadingCards /> : !error && !hasProfiles ? <Card className="talent-empty-state">
        <svg viewBox="0 0 180 140" role="img" aria-label="Illustration of a person exploring profiles">
          <path d="M37 113h108" /><path d="M52 111V41a8 8 0 0 1 8-8h58a8 8 0 0 1 8 8v70" /><path d="M64 50h48M64 64h29" /><circle cx="112" cy="82" r="20" /><path d="m127 97 17 17" /><path d="M24 111c4-17 13-27 28-30M151 44l7-9m-3 25 12 1" />
        </svg>
        <h2>{hasFilters ? 'No profiles match those filters' : 'A great connection is one search away'}</h2>
        <p>{hasFilters ? 'Try a broader search or remove a filter to discover more student portfolios.' : 'Newly approved and published student portfolios will appear here.'}</p>
        {hasFilters ? <button className="talent-primary-button" type="button" onClick={clearFilters}>Clear filters</button> : null}
      </Card> : null}

      {!busy && !error && results.featured?.length ? <section className="talent-section">
        <div className="talent-section-heading"><div><p className="talent-eyebrow">CURATED BY PUBLIC PORTFOLIO DEPTH</p><h2>Featured students</h2><p>Profiles with rich, publicly shared work and career details.</p></div><span className="talent-count">{results.featured.length} profiles</span></div>
        <div className="talent-spotlight-grid">{results.featured.map((profile) => <StudentProfileCard key={`featured-${profile.slug}`} profile={profile} compact badge="Featured" />)}</div>
      </section> : null}

      {!busy && !error && results.recent?.length ? <section className="talent-section talent-section--recent">
        <div className="talent-section-heading"><div><p className="talent-eyebrow">FRESHLY PUBLISHED</p><h2>Recently published</h2><p>Meet students whose portfolios were most recently approved and published.</p></div></div>
        <div className="talent-spotlight-grid">{results.recent.map((profile) => <StudentProfileCard key={`recent-${profile.slug}`} profile={profile} compact badge="Newly published" />)}</div>
      </section> : null}

      {!busy && !error && (exploreProjects.length || exploreAchievements.length) ? <section className="talent-section talent-work-explorer">
        <div className="talent-section-heading"><div><p className="talent-eyebrow">MADE BY THE COMMUNITY</p><h2>Explore student projects &amp; achievements</h2><p>Browse real work and milestones shared in public portfolios.</p></div></div>
        <div className="talent-work-grid">
          {exploreProjects.map((project, index) => <Card className="talent-work-card" key={`project-${project.slug}-${index}`}>
            <p className="talent-work-card__type">PROJECT{project.category ? ` · ${project.category}` : ''}</p>
            <h3>{project.title}</h3>
            {project.description ? <p>{project.description}</p> : null}
            {project.technologies?.length ? <div className="talent-skills">{project.technologies.slice(0, 5).map((technology) => <span className="talent-skill" key={technology}>{technology}</span>)}</div> : null}
            <div className="talent-work-card__footer"><span>By {project.studentName}</span><Link to={`/portfolio/${project.slug}`}>View portfolio ↗</Link></div>
          </Card>)}
          {exploreAchievements.map((achievement, index) => <Card className="talent-work-card talent-work-card--achievement" key={`achievement-${achievement.slug}-${index}`}>
            <p className="talent-work-card__type">ACHIEVEMENT</p>
            <h3>{achievement.title}</h3>
            {achievement.organization ? <p>{achievement.organization}</p> : null}
            {achievement.description ? <p>{achievement.description}</p> : null}
            <div className="talent-work-card__footer"><span>By {achievement.studentName}</span><Link to={`/portfolio/${achievement.slug}`}>View portfolio ↗</Link></div>
          </Card>)}
        </div>
      </section> : null}

      {!busy && !error && directoryItems.length ? <section className="talent-section talent-directory">
        <div className="talent-section-heading"><div><p className="talent-eyebrow">THE COMMUNITY</p><h2>Explore student portfolios</h2><p>{results.total.toLocaleString()} profiles match your discovery criteria.</p></div></div>
        <div className="talent-card-grid">{directoryItems.map((profile) => <StudentProfileCard key={profile.slug} profile={profile} />)}</div>
        {results.pages > 1 ? <nav className="talent-pagination" aria-label="Student portfolio pages">
          <button type="button" className="talent-page-button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>← Previous</button>
          <span>Page {page} of {results.pages}</span>
          <button type="button" className="talent-page-button" disabled={page >= results.pages} onClick={() => setPage((current) => Math.min(results.pages, current + 1))}>Next →</button>
        </nav> : null}
      </section> : null}

      {user?.role === 'student' ? <Card className="talent-owner-help">
        <div><p className="talent-eyebrow">YOUR PORTFOLIO</p><h2>{profileIsPublic ? 'Your portfolio is live' : 'Ready to be discovered?'}</h2><p>{publicationMessage}</p><Notice error>{profileError}</Notice></div>
        <Link className="talent-primary-button" to={profileIsPublic ? `/portfolio/${ownProfile.slug}` : '/dashboard/profile'}>{profileIsPublic ? 'View my portfolio' : 'Review publishing status'}</Link>
      </Card> : null}
    </div>
  </main>
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const refresh = () => api('/notifications').then((result) => setNotifications(result.notifications))
  useEffect(() => {
    refresh().catch((requestError) => setError(requestError.message)).finally(() => setLoading(false))
  }, [])
  const markRead = async (id) => {
    try {
      await api(`/notifications/${id}/read`, { method: 'PATCH' })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  const markAllRead = async () => {
    try {
      await api('/notifications/read-all', { method: 'PATCH' })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  return <main className="container dashboard narrow">
    <SectionTitle eyebrow="ACCOUNT UPDATES" title="Notifications" description="Portfolio review updates and important account notices." />
    <button className="button button-outline small" type="button" onClick={markAllRead}>Mark all as read</button>
    <Notice error>{error}</Notice>
    {loading ? <Loading /> : notifications.length ? <div className="item-list">{notifications.map((item) => <Card key={item._id}><div className="card-heading"><div><p className="eyebrow">{item.type.replace(/_/g, ' ')}</p><h3>{item.title}</h3></div>{item.readAt ? <span className="status-pill live">Read</span> : <span className="status-pill">New</span>}</div><p className="muted">{item.message}</p><div className="card-heading"><small className="muted">{new Date(item.createdAt).toLocaleString()}</small>{!item.readAt ? <button className="button button-outline small" onClick={() => markRead(item._id)}>Mark as read</button> : null}</div></Card>)}</div> : <Card><h3>You're all caught up</h3><p className="muted">New portfolio and platform updates will appear here.</p></Card>}
  </main>
}

export function AdminPage() {
  const { user } = useAuth()
  const [overview, setOverview] = useState(null)
  const [activities, setActivities] = useState([])
  const [admins, setAdmins] = useState([])
  const [accessEdits, setAccessEdits] = useState({})
  const [newAdmin, setNewAdmin] = useState({ name: '', email: '', password: '', permissions: [] })
  const [users, setUsers] = useState([])
  const [userTotal, setUserTotal] = useState(0)
  const [userPage, setUserPage] = useState(1)
  const [userStatus, setUserStatus] = useState('all')
  const [userSort, setUserSort] = useState('createdAt-desc')
  const [submissions, setSubmissions] = useState([])
  const [skillVerifications, setSkillVerifications] = useState([])
  const [skillReviewNotes, setSkillReviewNotes] = useState({})
  const [duplicateCandidates, setDuplicateCandidates] = useState([])
  const [duplicateReviewNotes, setDuplicateReviewNotes] = useState({})
  const [onboardingQRs, setOnboardingQRs] = useState([])
  const [onboardingDraft, setOnboardingDraft] = useState({ label: '', batchTag: '', expiresAt: '', isActive: true })
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [academicRecordDraft, setAcademicRecordDraft] = useState({ department: '', course: '', year: '', batch: '', semester: '' })
  const [academicRecordBusy, setAcademicRecordBusy] = useState(false)
  const [config, setConfig] = useState(null)
  const [saved, setSaved] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const permissionNames = ['analytics:read', 'audit:read', 'content:manage', 'media:manage', 'platform:manage', 'portfolio:review', 'users:manage', 'users:read']
  const can = (permission) => user?.isPlatformOwner || user?.permissions === undefined || user?.permissions?.includes(permission)
  const [sortBy, sortOrder] = userSort.split('-')
  const userQuery = new URLSearchParams({ q: search, page: String(userPage), limit: '10', status: userStatus, sortBy, sortOrder })
  const load = () => Promise.all([
    can('analytics:read') ? api('/admin/overview') : Promise.resolve(null),
    can('users:read') ? api(`/admin/users?${userQuery}`) : Promise.resolve(null),
    can('users:read') ? api('/admin/duplicate-students') : Promise.resolve(null),
    can('platform:manage') ? api('/admin/config') : Promise.resolve(null),
    can('portfolio:review') ? api('/admin/submissions') : Promise.resolve(null),
    can('portfolio:review') ? api('/admin/skill-verifications') : Promise.resolve(null),
    can('audit:read') ? api('/admin/activity') : Promise.resolve(null),
    user?.isPlatformOwner ? api('/admin/admins') : Promise.resolve(null),
    can('users:read') ? api('/admin/onboarding-qr') : Promise.resolve(null),
  ]).then(([stats, userList, duplicateQueue, configuration, reviewQueue, skillQueue, activityFeed, adminList, onboardingList]) => {
    setOverview(stats ? stats.stats : null)
    if (userList) {
      setUsers(userList.users)
      setUserTotal(userList.total)
    }
    if (duplicateQueue) setDuplicateCandidates(duplicateQueue.candidates)
    if (configuration) setConfig(configuration.config)
    if (reviewQueue) setSubmissions(reviewQueue.submissions)
    if (skillQueue) setSkillVerifications(skillQueue.items)
    if (activityFeed) setActivities(activityFeed.activities)
    if (adminList) setAdmins(adminList.admins)
    if (onboardingList) setOnboardingQRs(onboardingList.onboardingQRs || [])
  }).catch((requestError) => setError(requestError.message))
  useEffect(() => { load() }, [search, userPage, userStatus, userSort])
  const saveConfig = async (event) => {
    event.preventDefault()
    setError(''); setSaved('')
    try {
      const result = await api('/admin/config', { method: 'PUT', body: jsonBody(config) })
      setConfig(result.config)
      setSaved('Platform settings saved and audit logged.')
    } catch (requestError) { setError(requestError.message) }
  }
  const createOnboardingQR = async (event) => {
    event.preventEvent?.()
    event.preventDefault()
    setError(''); setSaved('')
    try {
      await api('/admin/onboarding-qr', {
        method: 'POST',
        body: jsonBody({
          label: onboardingDraft.label,
          batchTag: onboardingDraft.batchTag,
          expiresAt: onboardingDraft.expiresAt || null,
          isActive: onboardingDraft.isActive,
        }),
      })
      setOnboardingDraft({ label: '', batchTag: '', expiresAt: '', isActive: true })
      setSaved('Onboarding QR created.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  const toggleOnboardingQR = async (qr) => {
    try {
      await api(`/admin/onboarding-qr/${qr._id}`, { method: 'PATCH', body: jsonBody({ isActive: !qr.isActive }) })
      setSaved(`Onboarding QR ${qr.isActive ? 'deactivated' : 'activated'}.`)
      await load()
    } catch (requestError) { setError(requestError.message) }
  }
  const deleteOnboardingQR = async (qr) => {
    if (!window.confirm(`Delete onboarding QR "${qr.label}"?`)) return
    try {
      await api(`/admin/onboarding-qr/${qr._id}`, { method: 'DELETE' })
      setSaved('Onboarding QR deleted.')
      await load()
    } catch (requestError) { setError(requestError.message) }
  }
  const toggle = async (user) => {
    try {
      await api(`/admin/users/${user._id}/status`, { method: 'PATCH', body: jsonBody({ isActive: !user.isActive }) })
      await load()
    } catch (requestError) { setError(requestError.message) }
  }
  const viewStudent = async (user) => {
    setError('')
    try {
      const result = await api(`/admin/users/${user._id}`)
      setSelectedStudent(result)
      setAcademicRecordDraft({
        department: result.academicRecord?.department || '',
        course: result.academicRecord?.course || '',
        year: result.academicRecord?.year || '',
        batch: result.academicRecord?.batch || '',
        semester: result.academicRecord?.semester || '',
      })
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  const saveAcademicRecord = async (event) => {
    event.preventDefault()
    if (!selectedStudent) return
    setAcademicRecordBusy(true)
    setError(''); setSaved('')
    try {
      const result = await api(`/admin/users/${selectedStudent.student._id}/academic-record`, {
        method: 'PUT',
        body: jsonBody(academicRecordDraft),
      })
      setSelectedStudent((current) => ({ ...current, academicRecord: result.record }))
      setSaved(`Academic record updated for ${selectedStudent.student.name}.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setAcademicRecordBusy(false)
    }
  }
  const review = async (submission, decision) => {
    const reason = rejectionReasons[submission._id] || ''
    try {
      await api(`/admin/submissions/${submission._id}/review`, {
        method: 'PATCH',
        body: jsonBody({ decision, reason }),
      })
      setRejectionReasons((current) => ({ ...current, [submission._id]: '' }))
      setSaved(decision === 'approved' ? 'Portfolio approved and published.' : 'Portfolio rejected; the student was notified.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  const reviewSkillEvidence = async (item, decision) => {
    const note = skillReviewNotes[item.id] || ''
    try {
      await api(`/admin/skill-verifications/${item.id}`, {
        method: 'PATCH',
        body: jsonBody({ decision, note }),
      })
      setSkillReviewNotes((current) => ({ ...current, [item.id]: '' }))
      setSaved(decision === 'verified' ? `Evidence for ${item.skill} was verified.` : `Evidence for ${item.skill} was rejected; the owner was notified.`)
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
    const reviewDuplicateCandidate = async (candidate, status) => {
      try {
        await api(`/admin/duplicate-students/${candidate._id}`, {
          method: 'PATCH',
          body: jsonBody({ status, notes: duplicateReviewNotes[candidate._id] || '' }),
        })
        setDuplicateReviewNotes((current) => ({ ...current, [candidate._id]: '' }))
        setSaved(status === 'confirmed_duplicate'
          ? 'Possible duplicate confirmed. Accounts were not merged.'
          : 'Candidate marked as not a duplicate.')
        await load()
      } catch (requestError) {
        setError(requestError.message)
      }
    }
  }
  const createAdmin = async (event) => {
    event.preventDefault()
    setError(''); setSaved('')
    try {
      await api('/admin/admins', { method: 'POST', body: jsonBody(newAdmin) })
      setNewAdmin({ name: '', email: '', password: '', permissions: [] })
      setSaved('Admin account created with the selected permissions.')
      await load()
    } catch (requestError) { setError(requestError.message) }
  }
  const saveAdminPermissions = async (admin) => {
    try {
      await api(`/admin/admins/${admin._id}/permissions`, { method: 'PATCH', body: jsonBody({ permissions: accessEdits[admin._id] || [] }) })
      setSaved(`Permissions updated for ${admin.name}.`)
      await load()
    } catch (requestError) { setError(requestError.message) }
  }
  return <main className="container dashboard">
    <div className="admin-hero">
      <SectionTitle eyebrow="CONTROL ROOM" title="Platform administration" description="Portfolio publishing, account access, and platform activity." />
      <div className="platform-admin-tools">
        {can('users:read') ? <label className="workspace-search"><SectionEmblem name="search" /><input type="search" aria-label="Search student accounts" placeholder="Search students..." value={search} onChange={(event) => { setSearch(event.target.value); setUserPage(1) }} /></label> : null}
        <Link className="workspace-icon-link" to="/dashboard/notifications" aria-label="Open notifications"><SectionEmblem name="notifications" /></Link>
        <span className="workspace-owner"><span className="owner-avatar">{user?.name?.trim()?.[0]?.toUpperCase() || 'A'}</span><span><strong>{user?.name}</strong><small>{user?.isPlatformOwner ? 'Platform Administrator' : 'Administrator'}</small></span></span>
      </div>
    </div>
    <div className="admin-shell">
      <nav className="admin-rail" aria-label="Admin dashboard sections">
        <p className="eyebrow">WORKSPACE</p>
        <Link to="/admin/control">Admin Control Center</Link>
        <Link to="/admin/assessments"><SectionEmblem name="skills" />Assessments</Link>
        <Link to="/admin/opportunities"><SectionEmblem name="career-preference" />Opportunities</Link>
        <Link to="/admin/leaderboard"><SectionEmblem name="achievements" />Leaderboard</Link>
        <Link to="/admin/verifications"><SectionEmblem name="certifications" />Verifications</Link>
        {[
          can('analytics:read') && ['#admin-overview', 'overview', 'Overview'],
          can('portfolio:review') && ['#admin-reviews', 'timeline', 'Review queue'],
          can('portfolio:review') && ['#admin-skill-verification', 'certifications', 'Skill evidence'],
          can('users:read') && ['#admin-people', 'about', 'Accounts'],
          can('users:read') && ['#admin-onboarding', 'quick', 'Onboarding QR'],
          can('users:read') && ['#admin-duplicate-review', 'search', 'Duplicate review'],
          can('audit:read') && ['#admin-activity', 'changelog', 'Activity'],
          can('platform:manage') && ['#admin-settings', 'skills', 'Settings'],
          user?.isPlatformOwner && ['#admin-access', 'certifications', 'Admin access'],
        ].filter(Boolean).map(([href, emblem, label]) => <a key={href} href={href}><SectionEmblem name={emblem} />{label}</a>)}
      </nav>
      <div className="admin-main">
        <Notice error>{error}</Notice><Notice>{saved}</Notice>
        {overview ? <div id="admin-overview" className="stats-grid admin-stats">{[['Students', overview.students], ['Active students', overview.activeStudents], ['Pending reviews', overview.pendingApprovals], ['Published portfolios', overview.publishedPortfolios], ['Projects', overview.projects], ['Certificates', overview.certificates]].map(([label, count], index) => <Card key={label}><span className="admin-stat-mark">{String(index + 1).padStart(2, '0')}</span><p className="muted">{label}</p><h2>{count}</h2></Card>)}</div> : !can('analytics:read') ? null : <Loading />}
    {can('portfolio:review') ? <Card id="admin-reviews" className="admin-panel">
      <div className="card-heading"><div><p className="eyebrow">PORTFOLIO APPROVAL</p><h2>Pending submissions ({submissions.length})</h2></div><button className="button button-outline small" onClick={() => load()}>Refresh</button></div>
      {submissions.length ? <div className="review-list">{submissions.map((submission) => <article className="review-item" key={submission._id}>
        <div><h3>{submission.userId?.name || 'Student'}</h3><p className="muted">{submission.userId?.email} · {submission.profileId?.headline || 'No headline'}</p><p className="muted">{submission.profileId?.about || ''}</p><small className="muted">Submitted {new Date(submission.submittedAt).toLocaleString()}</small></div>
        <div className="review-actions"><button className="button small" onClick={() => review(submission, 'approved')}>Approve & publish</button><input aria-label={`Rejection reason for ${submission.userId?.name || 'student'}`} placeholder="Reason required to reject" value={rejectionReasons[submission._id] || ''} onChange={(event) => setRejectionReasons({ ...rejectionReasons, [submission._id]: event.target.value })} /><button className="button button-danger small" onClick={() => review(submission, 'rejected')}>Reject</button></div>
      </article>)}</div> : <p className="muted">No portfolios are waiting for review.</p>}
    </Card> : null}
    {can('portfolio:review') ? <Card id="admin-skill-verification" className="admin-panel">
      <div className="card-heading"><div><p className="eyebrow">SKILL VERIFICATION</p><h2>Evidence review ({skillVerifications.length})</h2></div><button className="button button-outline small" onClick={() => load()}>Refresh</button></div>
      {skillVerifications.length ? <div className="review-list">{skillVerifications.map((item) => <article className="review-item" key={item.id}>
        <div><h3>{item.skill}</h3><p className="muted">{item.owner?.name || 'Student'} · {item.owner?.email || 'Account unavailable'} · {item.evidenceType}</p><p className="muted">{item.projectTitle || 'Evidence submission'}{item.notes ? ` — ${item.notes}` : ''}</p><a className="text-link" href={item.evidenceUrl} target="_blank" rel="noreferrer">Review evidence ↗</a><small className="muted">Submitted {new Date(item.createdAt).toLocaleString()}</small></div>
        <div className="review-actions"><button className="button small" onClick={() => reviewSkillEvidence(item, 'verified')}>Verify evidence</button><input aria-label={`Review note for ${item.skill}`} placeholder="Reason required to reject" value={skillReviewNotes[item.id] || ''} onChange={(event) => setSkillReviewNotes({ ...skillReviewNotes, [item.id]: event.target.value })} /><button className="button button-danger small" onClick={() => reviewSkillEvidence(item, 'rejected')}>Reject</button></div>
      </article>)}</div> : <p className="muted">No skill evidence is waiting for review.</p>}
    </Card> : null}
    {can('users:read') ? <Card id="admin-onboarding" className="admin-panel">
      <div className="card-heading"><div><p className="eyebrow">STUDENT ONBOARDING</p><h2>Onboarding QR campaigns</h2></div></div>
      <form className="form-grid" onSubmit={createOnboardingQR}>
        <label>Campaign label<input required minLength="2" maxLength="120" value={onboardingDraft.label} onChange={(event) => setOnboardingDraft({ ...onboardingDraft, label: event.target.value })} placeholder="CSE 2026 Batch" /></label>
        <label>Batch / branch tag<input maxLength="80" value={onboardingDraft.batchTag} onChange={(event) => setOnboardingDraft({ ...onboardingDraft, batchTag: event.target.value })} placeholder="CSE-A" /></label>
        <label>Expiry date<input type="datetime-local" value={onboardingDraft.expiresAt} onChange={(event) => setOnboardingDraft({ ...onboardingDraft, expiresAt: event.target.value })} /></label>
        <label className="check">Active<input type="checkbox" checked={onboardingDraft.isActive} onChange={(event) => setOnboardingDraft({ ...onboardingDraft, isActive: event.target.checked })} /></label>
        <button className="button" type="submit">Generate onboarding QR</button>
      </form>
      {onboardingQRs.length ? <div className="review-list">{onboardingQRs.map((qr) => {
        const joinUrl = `${(import.meta.env.VITE_PORTFOLIO_URL || window.location.origin).replace(/\/$/, '')}/join/${qr.code}`
        return <article className="review-item" key={qr._id}>
          <div><h3>{qr.label}</h3><p className="muted">{qr.batchTag || 'No batch tag'} · {qr.scanCount || 0} scans · {qr.registeredCount || 0} registrations</p><p className="muted">{joinUrl}</p><small className={qr.isActive ? 'notice' : 'muted'}>{qr.isActive ? 'Active' : 'Inactive'}{qr.expiresAt ? ` · expires ${new Date(qr.expiresAt).toLocaleString()}` : ''}</small></div>
          <div className="review-actions">
            <PortfolioQRCode compact filename={`${qr.code}-onboarding`} url={joinUrl} triggerLabel="View QR" />
            <button type="button" className="button button-outline small" onClick={() => navigator.clipboard?.writeText(joinUrl)}>Copy link</button>
            <button type="button" className="button button-outline small" onClick={() => toggleOnboardingQR(qr)}>{qr.isActive ? 'Deactivate' : 'Activate'}</button>
            <button type="button" className="button button-danger small" onClick={() => deleteOnboardingQR(qr)}>Delete</button>
          </div>
        </article>
      })}</div> : <p className="muted">No onboarding QR campaigns have been created.</p>}
    </Card> : null}
    {can('users:read') ? <Card id="admin-people" className="admin-panel">
      <div className="card-heading"><div><p className="eyebrow">MEMBER DIRECTORY</p><h2>Student accounts</h2></div><span className="module-count">{userTotal} accounts</span></div>
      <div className="member-table-tools">
        <label>Status<select value={userStatus} onChange={(event) => { setUserStatus(event.target.value); setUserPage(1) }}><option value="all">All accounts</option><option value="active">Active</option><option value="disabled">Disabled</option></select></label>
        <label>Sort by<select value={userSort} onChange={(event) => { setUserSort(event.target.value); setUserPage(1) }}><option value="createdAt-desc">Newest first</option><option value="createdAt-asc">Oldest first</option><option value="name-asc">Name A–Z</option><option value="name-desc">Name Z–A</option></select></label>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Account</th><th>QR Code</th><th>Actions</th></tr></thead>
        <tbody>{users.length ? users.map((student) => <tr key={student._id}>
          <td>{student.name}</td><td>{student.email}</td><td>{new Date(student.createdAt).toLocaleDateString()}</td>
          <td><span className={`status-pill ${student.isActive ? 'live' : ''}`}>{student.isActive ? 'Active' : 'Disabled'}</span></td>
          <td>{student.publicPortfolioSlug
            ?             <PortfolioQRCode
              compact
              filename={`${student.publicPortfolioSlug}-portfolio`}
              url={`/portfolio/${encodeURIComponent(student.publicPortfolioSlug)}`}
              triggerLabel="Generate QR Code"
            />
            : <span className="status-pill">Not public</span>}
          </td>
          <td><div className="actions"><button className="button button-outline small" onClick={() => viewStudent(student)}>View profile</button>{can('users:manage') ? <button className="button button-outline small" onClick={() => toggle(student)}>{student.isActive ? 'Disable' : 'Enable'}</button> : null}</div></td>
        </tr>) : <tr><td colSpan="6">No student accounts match these filters.</td></tr>}</tbody>
      </table></div>
      <div className="table-pagination"><span>{userTotal ? `${(userPage - 1) * 10 + 1}–${Math.min(userPage * 10, userTotal)} of ${userTotal}` : 'No matching accounts'}</span><div><button className="button button-outline small" disabled={userPage <= 1} onClick={() => setUserPage((page) => page - 1)}>Previous</button><span>Page {userPage} of {Math.max(1, Math.ceil(userTotal / 10))}</span><button className="button button-outline small" disabled={userPage >= Math.ceil(userTotal / 10)} onClick={() => setUserPage((page) => page + 1)}>Next</button></div></div>
    </Card> : null}
    {can('users:read') ? <Card id="admin-duplicate-review" className="admin-panel">
      <div className="card-heading"><div><p className="eyebrow">ACCOUNT QUALITY</p><h2>Possible duplicate students ({duplicateCandidates.length})</h2></div><button className="button button-outline small" onClick={() => load()}>Refresh</button></div>
      {duplicateCandidates.length ? <div className="review-list">{duplicateCandidates.map((candidate) => <article className="review-item" key={candidate._id}>
        <div><h3>Matching student names</h3><div className="form-grid">{candidate.studentIds.map((student) => <p key={student._id}><strong>{student.name}</strong><br />{student.email}<br /><small className="muted">Joined {new Date(student.createdAt).toLocaleDateString()}</small></p>)}</div><p className="muted">Registration matched normalized names. Review both accounts before deciding; no account is merged automatically.</p></div>
        <div className="review-actions"><input aria-label="Duplicate review note" maxLength="500" placeholder="Optional review note" value={duplicateReviewNotes[candidate._id] || ''} onChange={(event) => setDuplicateReviewNotes((current) => ({ ...current, [candidate._id]: event.target.value }))} />{can('users:manage') ? <><button className="button small" onClick={() => reviewDuplicateCandidate(candidate, 'confirmed_duplicate')}>Confirm possible duplicate</button><button className="button button-outline small" onClick={() => reviewDuplicateCandidate(candidate, 'not_duplicate')}>Not a duplicate</button></> : null}</div>
      </article>)}</div> : <p className="muted">No possible duplicate registrations are waiting for review.</p>}
    </Card> : null}
    {selectedStudent ? <Card>
      <div className="card-heading"><div><p className="eyebrow">STUDENT PROFILE</p><h2>{selectedStudent.student.name}</h2><p className="muted">{selectedStudent.student.email} · {selectedStudent.student.isActive ? 'Active' : 'Disabled'}</p></div><button className="button button-outline small" onClick={() => setSelectedStudent(null)}>Close</button></div>
      <div className="form-grid"><p><strong>Headline:</strong> {selectedStudent.profile?.headline || '—'}</p><p><strong>College:</strong> {selectedStudent.profile?.college || '—'}</p><p><strong>Department:</strong> {selectedStudent.profile?.department || '—'}</p><p><strong>Portfolio review:</strong> {selectedStudent.profile?.approvalStatus || 'draft'}</p><p className="span-two"><strong>About:</strong> {selectedStudent.profile?.about || '—'}</p></div>
      <form className="form-stack academic-record-editor" onSubmit={saveAcademicRecord}>
        <div><p className="eyebrow">ACADEMIC RECORD</p><h3>Enrollment assignment</h3></div>
        <div className="form-grid">
          {[
            ['department', 'Department', 150],
            ['course', 'Course', 150],
            ['year', 'Year', 50],
            ['batch', 'Batch', 80],
            ['semester', 'Semester', 50],
          ].map(([field, label, maxLength]) => <label key={field}>{label}<input maxLength={maxLength} value={academicRecordDraft[field]} onChange={(event) => setAcademicRecordDraft((current) => ({ ...current, [field]: event.target.value }))} readOnly={!can('users:manage')} /></label>)}
        </div>
        {can('users:manage') ? <button className="button" disabled={academicRecordBusy}>{academicRecordBusy ? 'Saving…' : 'Save academic record'}</button> : null}
      </form>
      <h3>Portfolio items ({selectedStudent.items.length})</h3><div className="item-list">{selectedStudent.items.map((item) => <div className="card" key={item.id}><div className="card-heading"><strong>{item.payload.name || item.payload.title || item.payload.role || item.payload.institution || item.type}</strong><span className={item.isPublic ? 'status-pill live' : 'status-pill'}>{item.isPublic ? 'Public' : 'Private'}</span></div><p className="muted">{item.type}</p></div>)}</div>
    </Card> : null}
    {can('audit:read') ? <Card id="admin-activity" className="admin-panel"><div className="card-heading"><div><p className="eyebrow"><SectionEmblem name="changelog" />AUDIT TRAIL</p><h2>Recent administrator activity</h2></div><span className="status-pill live">MongoDB · latest 12</span></div>{activities.length ? <div className="activity-feed">{activities.map((activity) => <article className="activity-entry" key={activity.id}><SectionEmblem name="changelog" /><div><strong>{activity.actor}</strong><p className="muted">{activity.action.replace(/_/g, ' ')}</p></div><time>{new Date(activity.createdAt).toLocaleString()}</time></article>)}</div> : <p className="muted">No administrator activity has been recorded yet.</p>}</Card> : null}
    {config && can('platform:manage') ? <Card id="admin-settings" className="admin-config admin-panel"><p className="eyebrow">PLATFORM CONFIGURATION</p><h2>Manage categories and sections</h2><p className="muted">Changes are validated on the server and recorded in the audit log. Enter one value per line.</p>
      <form className="form-stack" onSubmit={saveConfig}>
        <div className="config-grid">{Object.entries(config.categories || {}).map(([category, values]) => <label key={category}>{category[0].toUpperCase() + category.slice(1)} categories<textarea rows="5" value={(values || []).join('\n')} onChange={(event) => setConfig({ ...config, categories: { ...config.categories, [category]: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) } })} /></label>)}</div>
        <label>Portfolio section keys<textarea rows="4" value={(config.sections || []).join('\n')} onChange={(event) => setConfig({ ...config, sections: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) })} /><small>Keys use lowercase letters, digits, and hyphens.</small></label>
        <label>Platform announcements<textarea rows="3" value={(config.announcements || []).join('\n')} onChange={(event) => setConfig({ ...config, announcements: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) })} /></label>
        <div className="feature-options"><strong>Feature availability</strong>{['ai-resume-analysis', 'portfolio-suggestions', 'collaboration', 'recruiter-accounts', 'job-listings', 'application-tracking', 'custom-domains', 'social-integrations'].map((feature) => <label className="check" key={feature}><input type="checkbox" checked={Boolean(config.featureFlags?.[feature])} onChange={(event) => setConfig({ ...config, featureFlags: { ...(config.featureFlags || {}), [feature]: event.target.checked } })} />{feature.replace(/-/g, ' ')}</label>)}</div>
        <div className="actions"><button className="button">Save platform configuration</button><Notice>{saved}</Notice></div>
      </form>
    </Card> : null}
    {user?.isPlatformOwner ? <Card id="admin-access" className="admin-panel"><p className="eyebrow"><SectionEmblem name="certifications" />PLATFORM ADMIN CONTROL</p><h2>Admin access & permissions</h2><p className="muted">Grant each administrator only the modules they need. Permission changes are audit logged.</p>
      <form className="form-stack owner-admin-form" onSubmit={createAdmin}>
        <div className="form-grid"><label>Admin name<input required minLength="2" maxLength="120" value={newAdmin.name} onChange={(event) => setNewAdmin({ ...newAdmin, name: event.target.value })} /></label><label>Admin email<input required type="email" value={newAdmin.email} onChange={(event) => setNewAdmin({ ...newAdmin, email: event.target.value })} /></label><label className="span-two">Temporary password<input required type="password" minLength="12" maxLength="128" value={newAdmin.password} onChange={(event) => setNewAdmin({ ...newAdmin, password: event.target.value })} /><small>At least 12 characters. Share securely and require a password change through normal account recovery.</small></label></div>
        <div className="permission-grid">{permissionNames.map((permission) => <label className="check" key={permission}><input type="checkbox" checked={newAdmin.permissions.includes(permission)} onChange={(event) => setNewAdmin({ ...newAdmin, permissions: event.target.checked ? [...newAdmin.permissions, permission] : newAdmin.permissions.filter((item) => item !== permission) })} />{permission.replace(/:/g, ' · ').replace(/-/g, ' ')}</label>)}</div>
        <button className="button">Create scoped admin account</button>
      </form>
      <div className="managed-admins">{admins.map((admin) => {
        const selected = accessEdits[admin._id] ?? admin.permissions ?? []
        return <article className="managed-admin" key={admin._id}><div className="card-heading"><div><strong>{admin.name}</strong><p className="muted">{admin.email}{admin.permissions === undefined ? ' · legacy access (not yet scoped)' : ''}</p></div><button className="button button-outline small" onClick={() => saveAdminPermissions(admin)}>Save permissions</button></div><div className="permission-grid">{permissionNames.map((permission) => <label className="check" key={permission}><input type="checkbox" checked={selected.includes(permission)} onChange={(event) => setAccessEdits({ ...accessEdits, [admin._id]: event.target.checked ? [...selected, permission] : selected.filter((item) => item !== permission) })} />{permission.replace(/:/g, ' · ').replace(/-/g, ' ')}</label>)}</div></article>
      })}</div>
    </Card> : null}
      </div>
    </div>
  </main>
}
