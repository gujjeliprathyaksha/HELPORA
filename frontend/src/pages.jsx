import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { API_URL, api, downloadApiFile, jsonBody } from './api.js'
import { useAuth } from './auth.jsx'
import { Loading, Notice, SectionTitle } from './components.jsx'

const resourceTypes = [
  ['skill', 'Skills'], ['project', 'Projects'], ['education', 'Education'],
  ['certification', 'Certifications'], ['experience', 'Experience'],
  ['internship', 'Internships'], ['fellowship', 'Fellowships'], ['achievement', 'Achievements'], ['social-link', 'Social links'],
  ['career-preference', 'Career preferences'],
]

const itemFields = {
  skill: [['name', 'Skill name', 'text', true], ['category', 'Category', 'text', true], ['level', 'Proficiency (0–100)', 'number']],
  project: [['title', 'Project title', 'text', true], ['category', 'Category', 'text'], ['description', 'Description', 'textarea'], ['technologies', 'Technologies (comma separated)', 'list'], ['url', 'Live project URL', 'url'], ['repositoryUrl', 'Repository URL', 'url']],
  education: [['institution', 'Institution', 'text', true], ['degree', 'Degree', 'text'], ['department', 'Department', 'text'], ['startYear', 'Start year', 'number'], ['endYear', 'End year', 'number'], ['description', 'Description', 'textarea']],
  certification: [['name', 'Certificate name', 'text', true], ['issuer', 'Issuer', 'text'], ['category', 'Category', 'text'], ['issueDate', 'Issue date', 'date'], ['credentialUrl', 'Credential URL', 'url']],
  experience: [['role', 'Role', 'text', true], ['organization', 'Organization', 'text'], ['type', 'Type', 'text'], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['description', 'Description', 'textarea']],
  internship: [['role', 'Role', 'text', true], ['organization', 'Company', 'text', true], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['description', 'Description', 'textarea'], ['skills', 'Skills used (comma separated)', 'list']],
  fellowship: [['name', 'Fellowship name', 'text', true], ['organization', 'Organization', 'text'], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['description', 'Description', 'textarea'], ['documentUrl', 'Supporting document URL', 'url']],
  achievement: [['title', 'Achievement', 'text', true], ['type', 'Type', 'text'], ['organization', 'Organization', 'text'], ['date', 'Date', 'date'], ['description', 'Description', 'textarea']],
  'social-link': [['platform', 'Platform', 'text', true], ['label', 'Label', 'text'], ['url', 'URL', 'url', true]],
  'career-preference': [['jobTitle', 'Preferred role', 'text'], ['location', 'Preferred location', 'text'], ['employmentType', 'Employment type', 'text'], ['remote', 'Remote work preferred', 'checkbox']],
}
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

function Card({ children, className = '' }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function HomePage() {
  const { user } = useAuth()
  const [announcement, setAnnouncement] = useState('')
  const [configError, setConfigError] = useState('')
  useEffect(() => {
    api('/config/public').then((result) => {
      setAnnouncement(result.announcements?.[0] || '')
    }).catch((requestError) => setConfigError(requestError.message))
  }, [])
  return (
    <main>
      {announcement ? <div className="announcement container">{announcement}</div> : null}
      {configError ? <div className="container"><Notice error>{configError}</Notice></div> : null}
      <section className="hero container">
        <div className="hero-copy">
          <p className="eyebrow">YOUR CAREER. YOUR SKILLS. YOUR PORTFOLIO.</p>
          <h1>Turn what you can do into <span>what comes next.</span></h1>
          <p className="hero-description">Build a professional student portfolio, organize your experience, and share your skills with the people who can help you move forward.</p>
          <div className="actions"><Link className="button" to={user ? '/dashboard' : '/register'}>{user ? 'Open my dashboard' : 'Create your free portfolio'} <span aria-hidden="true">→</span></Link><Link className="button button-outline" to="/discover">Explore portfolios</Link></div>
          <div className="hero-proof"><span>✓ No design skills needed</span><span>✓ Your profile, your privacy</span><span>✓ Share with one link</span></div>
        </div>
        <div className="hero-preview" aria-label="Portfolio preview">
          <div className="preview-top"><span className="preview-dot" /><span className="preview-dot" /><span className="preview-dot" /><span className="preview-label">PORTFOLIO PREVIEW</span></div>
          <div className="preview-body">
            <div className="avatar">A</div><p className="eyebrow">HELLO, I'M</p><h2>Alex Morgan</h2><p className="muted">Computer Science Student · Aspiring Developer</p>
            <div className="preview-skills"><span>React</span><span>Node.js</span><span>MongoDB</span><span>UI Design</span></div>
            <div className="preview-project"><span className="eyebrow">FEATURED PROJECT</span><strong>Campus Connect</strong><small>Student collaboration platform</small></div>
          </div>
        </div>
      </section>
      <section className="container feature-grid">
        {[['01', 'One home for your work', 'Bring your education, projects, skills, and experience together in one profile.'], ['02', 'Share the real you', 'Choose what is public, customize your portfolio, and control when it is published.'], ['03', 'Get discovered', 'Help recruiters and collaborators find you by skills, college, and interests.']].map(([number, title, body]) => <Card key={number}><span className="feature-number">{number}</span><h3>{title}</h3><p className="muted">{body}</p></Card>)}
      </section>
    </main>
  )
}

export function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { authenticate } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    if (isRegister && form.password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await authenticate(mode, form)
      navigate('/dashboard')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="container auth-layout">
      <div className="auth-aside"><p className="eyebrow">A BETTER WAY TO SHOW YOUR POTENTIAL</p><h1>Your next opportunity starts with a clearer story.</h1><p className="muted">Keep your achievements in one place. Make your work easy to explore.</p></div>
      <Card className="auth-card">
        <SectionTitle title={isRegister ? 'Create your account' : 'Welcome back'} description={isRegister ? 'Start building your professional profile.' : 'Log in to continue to your portfolio.'} />
        <form onSubmit={submit} className="form-stack">
          {isRegister ? <label>Full name<input required minLength="2" maxLength="120" autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label> : null}
          <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
          <label>Password<div className="password-input"><input required type={showPassword ? 'text' : 'password'} minLength={isRegister ? 8 : 1} autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button></div><small>{isRegister ? 'Use at least 8 characters.' : 'Your account credentials are private.'}</small></label>
          {isRegister ? <label>Re-enter password<div className="password-input"><input required type={showConfirmPassword ? 'text' : 'password'} minLength="8" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /><button type="button" className="password-toggle" aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? 'Hide' : 'Show'}</button></div></label> : null}
          <Notice error>{error}</Notice>
          <button className="button full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}</button>
        </form>
        <p className="form-switch">{isRegister ? 'Already have an account?' : 'New to Helpora?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Log in' : 'Create an account'}</Link></p>
        {!isRegister ? <p className="form-switch"><Link to="/forgot-password">Forgot your password?</Link></p> : null}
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
  return <main className="container auth-layout"><div className="auth-aside"><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Get back to your portfolio.</h1><p className="muted">We will email a time-limited password reset link if the account is eligible.</p></div><Card className="auth-card"><SectionTitle title="Reset your password" description="Enter the email address on your Helpora account." /><form className="form-stack" onSubmit={submit}><label>Email address<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><Notice>{notice}</Notice><Notice error>{error}</Notice><button className="button full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></form><p className="form-switch"><Link to="/login">Back to login</Link></p></Card></main>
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
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    Promise.all([api('/profile'), ...resourceTypes.map(([type]) => api(`/items/${type}`))])
      .then(([profileResult, ...results]) => {
        if (active) {
          setProfile(profileResult.profile)
          setCounts(Object.fromEntries(resourceTypes.map(([type], index) => [type, results[index].items.length])))
        }
      }).catch((requestError) => { if (active) setError(requestError.message) })
    return () => { active = false }
  }, [])
  if (error) return <main className="container"><Notice error>{error}</Notice></main>
  if (!profile) return <Loading />
  const completionFields = [profile.headline, profile.about, profile.college, profile.degree, profile.department, profile.graduationYear]
  const completion = Math.round(completionFields.filter(Boolean).length / completionFields.length * 100)
  return (
    <main className="container dashboard">
      <SectionTitle eyebrow="STUDENT WORKSPACE" title={`Good to see you, ${user?.name?.split(' ')[0]}`} description="Build your profile one step at a time. Your changes save to your account." />
      <div className="dashboard-grid">
        <Card className="completion-card"><div className="card-heading"><div><p className="eyebrow">PROFILE COMPLETION</p><h2>{completion}%</h2></div><Link className="button button-outline small" to="/dashboard/profile">Edit profile</Link></div><div className="progress"><span style={{ width: `${completion}%` }} /></div><p className="muted">Complete your profile to give visitors a fuller picture of your experience.</p></Card>
        <Card className="publish-card"><p className="eyebrow">PORTFOLIO REVIEW</p><h3>{profile.approvalStatus === 'approved' && profile.isPublished ? 'Your portfolio is live' : profile.approvalStatus === 'pending' ? 'Awaiting admin review' : profile.approvalStatus === 'rejected' ? 'Changes requested' : 'Your portfolio is private'}</h3><p className="muted">{profile.approvalStatus === 'approved' && profile.isPublished ? `helpora.app/portfolio/${profile.slug}` : profile.approvalStatus === 'pending' ? 'Your portfolio will be public after an administrator approves it.' : profile.approvalStatus === 'rejected' ? profile.rejectionReason : 'Complete your profile and submit it for review.'}</p>{profile.approvalStatus === 'approved' && profile.isPublished ? <Link className="text-link" to={`/portfolio/${profile.slug}`}>Preview portfolio ↗</Link> : <Link className="text-link" to="/dashboard/profile">Review portfolio settings →</Link>}</Card>
      </div>
      <div className="section-heading"><div><p className="eyebrow">YOUR CONTENT</p><h2>Portfolio sections</h2></div></div>
      <div className="resource-grid">{resourceTypes.map(([type, label]) => <Link className="resource-card" key={type} to={`/dashboard/${type}`}><span className="resource-icon">{label.slice(0, 1)}</span><span><strong>{label}</strong><small>{counts[type] ?? '—'} saved</small></span><span className="arrow">→</span></Link>)}</div>
      <Link className="resource-card resume-shortcut" to="/dashboard/resume"><span className="resource-icon">R</span><span><strong>Resume center</strong><small>Upload, preview, and manage your PDF</small></span><span className="arrow">→</span></Link>
    </main>
  )
}

export function ProfilePage() {
  const [profile, setProfile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  useEffect(() => { api('/profile').then((result) => setProfile(result.profile)).catch((requestError) => setError(requestError.message)) }, [])
  const update = (key, value) => setProfile((current) => ({ ...current, [key]: value }))
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const result = await api('/profile', { method: 'PATCH', body: jsonBody(profile) })
      setProfile(result.profile)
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
      <form className="form-stack" onSubmit={save}>
        <Card className="form-grid">
          <label>Public profile URL<input value={`/portfolio/${profile.slug}`} disabled /><small>This link becomes public after administrator approval.</small></label>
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
        <Card><p className="eyebrow">PORTFOLIO SECTIONS</p><div className="privacy-options">{['about', 'objective', 'skills', 'education', 'projects', 'certifications', 'experience', 'internships', 'fellowships', 'achievements', 'social-links', 'career-preferences', 'resume'].map((section) => <label key={section} className="check"><input type="checkbox" checked={profile.sectionVisibility?.[section] !== false} onChange={(event) => update('sectionVisibility', { ...(profile.sectionVisibility || {}), [section]: event.target.checked })} />Show {section.replace(/-/g, ' ')}</label>)}</div></Card>
        <Card><p className="eyebrow">PORTFOLIO APPEARANCE</p><div className="form-grid">
          <label>Layout<select value={profile.theme?.layout || 'modern'} onChange={(event) => update('theme', { ...profile.theme, layout: event.target.value })}><option value="modern">Modern</option><option value="minimal">Minimal</option><option value="developer">Developer</option><option value="creative">Creative</option></select></label>
          <label>Primary color<input type="color" value={profile.theme?.primaryColor || '#8b5cf6'} onChange={(event) => update('theme', { ...profile.theme, primaryColor: event.target.value })} /></label>
          <label>Background color<input type="color" value={profile.theme?.backgroundColor || '#080b18'} onChange={(event) => update('theme', { ...profile.theme, backgroundColor: event.target.value })} /></label>
          <label>Font<select value={profile.theme?.font || 'system'} onChange={(event) => update('theme', { ...profile.theme, font: event.target.value })}><option value="system">System</option><option value="serif">Serif</option><option value="sans">Sans</option></select></label>
        </div></Card>
        <Card><p className="eyebrow">PORTFOLIO APPROVAL</p><p><strong>Status:</strong> {profile.approvalStatus || 'draft'}</p>{profile.approvalStatus === 'rejected' ? <p className="notice error">Admin feedback: {profile.rejectionReason}</p> : null}<p className="muted small-text">Save your changes, then submit your portfolio for review. Only public items appear after approval. Editing an approved portfolio makes it private until it is approved again.</p></Card>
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
  const fields = itemFields[type]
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
    setForm(next)
    setEditing(item.id)
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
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
            return <label key={key}>{label}{kind === 'textarea' ? <textarea required={required} rows="4" value={form[key] || ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /> : kind === 'checkbox' ? <span className="check"><input type="checkbox" checked={Boolean(form[key])} onChange={(event) => setForm({ ...form, [key]: event.target.checked })} /> Yes</span> : taxonomy && choices.length ? <select required={required} value={form[key] || ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })}><option value="">Select</option>{choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}</select> : <input required={required} type={kind === 'list' ? 'text' : kind} min={kind === 'number' && key === 'level' ? '0' : undefined} max={kind === 'number' && key === 'level' ? '100' : undefined} value={form[key] ?? ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />}</label>
          })}
          <label className="check"><input type="checkbox" checked={form.isPublic !== false} onChange={(event) => setForm({ ...form, isPublic: event.target.checked })} />Show this item publicly</label>
          <Notice>{notice}</Notice><Notice error>{error}</Notice>
          <div className="actions"><button className="button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Update item' : 'Add item'}</button>{editing ? <button className="button button-outline" type="button" onClick={reset}>Cancel</button> : null}</div>
        </form></Card>
        <div className="item-list">{items.map((item) => <Card key={item.id}><div className="card-heading"><div><h3>{item.name || item.title || item.role || item.institution || item.platform || item.jobTitle || 'Portfolio item'}</h3><p className="muted">{item.category || item.organization || item.degree || item.label || item.type || 'Saved item'}</p></div><span className={item.isPublic ? 'status-pill live' : 'status-pill'}>{item.isPublic ? 'Public' : 'Private'}</span></div><div className="actions"><button className="button button-outline small" onClick={() => edit(item)}>Edit</button><button className="button button-danger small" onClick={() => remove(item.id)}>Delete</button></div></Card>)}{items.length === 0 ? <Card><h3>No {config[1].toLowerCase()} yet</h3><p className="muted">Use the form to add your first one.</p></Card> : null}</div>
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
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  return <main className="container dashboard narrow">
    <SectionTitle eyebrow="RESUME CENTER" title="Manage your resume" description="Store one PDF securely. Your resume is private by default and has a 5 MB limit." />
    {loading ? <Loading /> : <Card>
      {resume ? <><div className="card-heading"><div><p className="eyebrow">SAVED RESUME</p><h2>{resume.originalName}</h2><p className="muted">{(resume.size / 1024).toFixed(0)} KB · Updated {new Date(resume.updatedAt).toLocaleDateString()}</p></div><span className={resume.isPublic ? 'status-pill live' : 'status-pill'}>{resume.isPublic ? 'Public after approval' : 'Private'}</span></div><div className="actions"><button type="button" className="button button-outline" onClick={download}>Download PDF</button><button type="button" className="button button-danger" disabled={busy} onClick={remove}>Delete resume</button></div><label className="check"><input type="checkbox" checked={isPublic} onChange={(event) => changeVisibility(event.target.checked)} />Allow the resume to appear on my approved portfolio</label></> : <p className="muted">No resume uploaded yet.</p>}
      <form className="form-stack resume-upload" onSubmit={upload}><label>{resume ? 'Replace PDF resume' : 'Upload PDF resume'}<input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>{!resume ? <label className="check"><input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />Allow the resume to appear on my approved portfolio</label> : null}<button className="button" disabled={busy || !file}>{busy ? 'Uploading…' : resume ? 'Replace resume' : 'Upload resume'}</button></form>
    </Card>}
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
  </main>
}

export function PublicPortfolioPage() {
  const { slug } = useParams()
  const [profile, setProfile] = useState(null)
  const [enabledSections, setEnabledSections] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    Promise.all([
      api(`/public/${encodeURIComponent(slug)}`),
      api('/config/public'),
    ]).then(([portfolio, config]) => {
      setProfile(portfolio.profile)
      setEnabledSections(config.sections || [])
    }).catch((requestError) => setError(requestError.message))
  }, [slug])
  if (error) return <main className="container"><SectionTitle title="Portfolio unavailable" description={error} /><Link to="/discover" className="button">Discover other students</Link></main>
  if (!profile) return <Loading />
  const groups = resourceTypes.filter(([type]) => profile.items.some((item) => item.type === type))
  const share = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href)
        .then(() => window.alert('Portfolio link copied'))
        .catch(() => window.prompt('Copy your portfolio link', window.location.href))
    } else {
      window.prompt('Copy your portfolio link', window.location.href)
    }
  }
  const sectionNames = {
    skill: 'skills',
    project: 'projects',
    education: 'education',
    certification: 'certifications',
    experience: 'experience',
    internship: 'internships',
    fellowship: 'fellowships',
    achievement: 'achievements',
    'social-link': 'social-links',
    'career-preference': 'career-preferences',
  }
  const sectionName = (type) => sectionNames[type] || type
  const isSectionVisible = (key) => enabledSections.includes(key) && profile.sectionVisibility?.[key] !== false
  return <main className={`public-portfolio theme-${profile.theme?.layout || 'modern'}`} style={{ '--portfolio-accent': profile.theme?.primaryColor || '#8b5cf6', backgroundColor: profile.theme?.backgroundColor || '#080b18', fontFamily: profile.theme?.font === 'serif' ? 'Georgia, serif' : profile.theme?.font === 'sans' ? 'Arial, sans-serif' : undefined }}>
    <section className="public-hero container"><p className="eyebrow">STUDENT PORTFOLIO</p><h1>{profile.name}</h1><p className="public-headline">{profile.headline || 'Building my next opportunity'}</p><p className="muted">{[profile.college, profile.department, profile.graduationYear, profile.location].filter(Boolean).join(' · ')}</p><div className="actions"><button className="button" onClick={share}>Copy portfolio link</button>{profile.email ? <a className="button button-outline" href={`mailto:${profile.email}`}>Contact me</a> : null}</div></section>
    <div className="container public-content">
      {profile.about && isSectionVisible('about') ? <Card><p className="eyebrow">ABOUT</p><p className="long-text">{profile.about}</p></Card> : null}
      {profile.careerObjective && isSectionVisible('objective') ? <Card><p className="eyebrow">CAREER OBJECTIVE</p><p className="long-text">{profile.careerObjective}</p></Card> : null}
      {profile.resume && isSectionVisible('resume') ? <Card><p className="eyebrow">RESUME</p><h3>{profile.resume.originalName}</h3><a className="button button-outline" href={`${API_URL}/public/${encodeURIComponent(slug)}/resume`} target="_blank" rel="noreferrer">Download resume</a></Card> : null}
      {groups.map(([type, label]) => {
        const visibilityKey = sectionName(type)
        if (!isSectionVisible(visibilityKey)) return null
        return <section key={type}><p className="eyebrow">{label.toUpperCase()}</p><div className="public-items">{profile.items.filter((item) => item.type === type).map((item) => <Card key={item.id}><h3>{item.name || item.title || item.role || item.institution || item.platform || item.jobTitle}</h3><p className="muted">{[item.category, item.organization, item.degree, item.type, item.level != null ? `${item.level}%` : ''].filter(Boolean).join(' · ')}</p>{item.description ? <p className="long-text">{item.description}</p> : null}{item.technologies?.length || item.skills?.length ? <p className="tag-row">{(item.technologies || item.skills).map((tech) => <span className="tag" key={tech}>{tech}</span>)}</p> : null}{item.url || item.repositoryUrl || item.credentialUrl || item.documentUrl ? <div className="actions">{[[item.url, 'View project'], [item.repositoryUrl, 'Source code'], [item.credentialUrl, 'Verify certificate'], [item.documentUrl, 'Supporting document']].filter(([url]) => url).map(([url, label]) => <a className="text-link" href={url} target="_blank" rel="noreferrer" key={url}>{label} ↗</a>)}</div> : null}</Card>)}</div></section>
      })}
    </div>
  </main>
}

export function DiscoveryPage() {
  const [filters, setFilters] = useState({ q: '', college: '', department: '', graduationYear: '', skill: '' })
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const query = useMemo(() => new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString(), [filters])
  useEffect(() => {
    let active = true
    setBusy(true)
    api(`/discovery?${query}`).then((result) => { if (active) setItems(result.items) }).catch((requestError) => { if (active) setError(requestError.message) }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [query])
  return <main className="container dashboard"><SectionTitle eyebrow="COMMUNITY" title="Discover student portfolios" description="Find students by their interests, education, and skills." />
    <Card className="filter-grid">{[['q', 'Name, college or headline'], ['college', 'College'], ['department', 'Department'], ['graduationYear', 'Graduation year'], ['skill', 'Skill']].map(([key, label]) => <label key={key}>{label}<input type={key === 'graduationYear' ? 'number' : 'search'} value={filters[key]} onChange={(event) => setFilters({ ...filters, [key]: event.target.value })} /></label>)}</Card>
    <Notice error>{error}</Notice>
    {busy ? <Loading /> : <div className="discover-grid">{items.map((item) => <Card key={item.slug}><p className="eyebrow">{item.college || 'Student portfolio'}</p><h2>{item.name}</h2><p className="muted">{item.headline}</p><p className="muted">{[item.department, item.graduationYear].filter(Boolean).join(' · ')}</p><div className="tag-row">{item.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div>    <Link className="text-link" to={`/portfolio/${item.slug}`}>View portfolio →</Link></Card>)}</div>}
    {!busy && items.length === 0 ? <Card><h3>No public portfolios found yet</h3><p className="muted">Try another search. Published student portfolios will appear here.</p></Card> : null}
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
  return <main className="container dashboard narrow">
    <SectionTitle eyebrow="ACCOUNT UPDATES" title="Notifications" description="Portfolio review updates and important Helpora notices." />
    <Notice error>{error}</Notice>
    {loading ? <Loading /> : notifications.length ? <div className="item-list">{notifications.map((item) => <Card key={item._id}><div className="card-heading"><div><p className="eyebrow">{item.type.replace(/_/g, ' ')}</p><h3>{item.title}</h3></div>{item.readAt ? <span className="status-pill live">Read</span> : <span className="status-pill">New</span>}</div><p className="muted">{item.message}</p><div className="card-heading"><small className="muted">{new Date(item.createdAt).toLocaleString()}</small>{!item.readAt ? <button className="button button-outline small" onClick={() => markRead(item._id)}>Mark as read</button> : null}</div></Card>)}</div> : <Card><h3>You're all caught up</h3><p className="muted">New portfolio and platform updates will appear here.</p></Card>}
  </main>
}

export function AdminPage() {
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [config, setConfig] = useState(null)
  const [saved, setSaved] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const load = () => Promise.all([api('/admin/overview'), api(`/admin/users?q=${encodeURIComponent(search)}`), api('/admin/config'), api('/admin/submissions')]).then(([stats, userList, configuration, reviewQueue]) => { setOverview(stats.stats); setUsers(userList.users); setConfig(configuration.config); setSubmissions(reviewQueue.submissions) }).catch((requestError) => setError(requestError.message))
  useEffect(() => { load() }, [search])
  const saveConfig = async (event) => {
    event.preventDefault()
    setError(''); setSaved('')
    try {
      const result = await api('/admin/config', { method: 'PUT', body: jsonBody(config) })
      setConfig(result.config)
      setSaved('Platform settings saved and audit logged.')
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
      setSelectedStudent(await api(`/admin/users/${user._id}`))
    } catch (requestError) {
      setError(requestError.message)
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
  return <main className="container dashboard">
    <SectionTitle eyebrow="PLATFORM ADMIN" title="Admin overview" description="Review portfolio submissions, manage student access, and configure platform content." />
    <Notice error>{error}</Notice><Notice>{saved}</Notice>
    {overview ? <div className="stats-grid">{[['Students', overview.students], ['Active students', overview.activeStudents], ['Pending reviews', overview.pendingApprovals], ['Published portfolios', overview.publishedPortfolios], ['Projects', overview.projects], ['Certificates', overview.certificates]].map(([label, count]) => <Card key={label}><p className="muted">{label}</p><h2>{count}</h2></Card>)}</div> : <Loading />}
    <Card>
      <div className="card-heading"><div><p className="eyebrow">PORTFOLIO APPROVAL</p><h2>Pending submissions ({submissions.length})</h2></div><button className="button button-outline small" onClick={() => load()}>Refresh</button></div>
      {submissions.length ? <div className="review-list">{submissions.map((submission) => <article className="review-item" key={submission._id}>
        <div><h3>{submission.userId?.name || 'Student'}</h3><p className="muted">{submission.userId?.email} · {submission.profileId?.headline || 'No headline'}</p><p className="muted">{submission.profileId?.about || ''}</p><small className="muted">Submitted {new Date(submission.submittedAt).toLocaleString()}</small></div>
        <div className="review-actions"><button className="button small" onClick={() => review(submission, 'approved')}>Approve & publish</button><input aria-label={`Rejection reason for ${submission.userId?.name || 'student'}`} placeholder="Reason required to reject" value={rejectionReasons[submission._id] || ''} onChange={(event) => setRejectionReasons({ ...rejectionReasons, [submission._id]: event.target.value })} /><button className="button button-danger small" onClick={() => review(submission, 'rejected')}>Reject</button></div>
      </article>)}</div> : <p className="muted">No portfolios are waiting for review.</p>}
    </Card>
    <Card><div className="card-heading"><h2>Student accounts</h2><input className="search-input" placeholder="Search name or email" value={search} onChange={(event) => setSearch(event.target.value)} /></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Account</th><th /></tr></thead><tbody>{users.map((user) => <tr key={user._id}><td>{user.name}</td><td>{user.email}</td><td>{new Date(user.createdAt).toLocaleDateString()}</td><td>{user.isActive ? 'Active' : 'Disabled'}</td><td><div className="actions"><button className="button button-outline small" onClick={() => viewStudent(user)}>View profile</button><button className="button button-outline small" onClick={() => toggle(user)}>{user.isActive ? 'Disable' : 'Enable'}</button></div></td></tr>)}</tbody></table></div></Card>
    {selectedStudent ? <Card><div className="card-heading"><div><p className="eyebrow">STUDENT PROFILE</p><h2>{selectedStudent.student.name}</h2><p className="muted">{selectedStudent.student.email} · {selectedStudent.student.isActive ? 'Active' : 'Disabled'}</p></div><button className="button button-outline small" onClick={() => setSelectedStudent(null)}>Close</button></div><div className="form-grid"><p><strong>Headline:</strong> {selectedStudent.profile?.headline || '—'}</p><p><strong>College:</strong> {selectedStudent.profile?.college || '—'}</p><p><strong>Department:</strong> {selectedStudent.profile?.department || '—'}</p><p><strong>Portfolio review:</strong> {selectedStudent.profile?.approvalStatus || 'draft'}</p><p className="span-two"><strong>About:</strong> {selectedStudent.profile?.about || '—'}</p></div><h3>Portfolio items ({selectedStudent.items.length})</h3><div className="item-list">{selectedStudent.items.map((item) => <div className="card" key={item.id}><div className="card-heading"><strong>{item.payload.name || item.payload.title || item.payload.role || item.payload.institution || item.type}</strong><span className={item.isPublic ? 'status-pill live' : 'status-pill'}>{item.isPublic ? 'Public' : 'Private'}</span></div><p className="muted">{item.type}</p></div>)}</div></Card> : null}
    {config ? <Card className="admin-config"><p className="eyebrow">PLATFORM CONFIGURATION</p><h2>Manage categories and sections</h2><p className="muted">Changes are validated on the server and recorded in the audit log. Enter one value per line.</p>
      <form className="form-stack" onSubmit={saveConfig}>
        <div className="config-grid">{Object.entries(config.categories || {}).map(([category, values]) => <label key={category}>{category[0].toUpperCase() + category.slice(1)} categories<textarea rows="5" value={(values || []).join('\n')} onChange={(event) => setConfig({ ...config, categories: { ...config.categories, [category]: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) } })} /></label>)}</div>
        <label>Portfolio section keys<textarea rows="4" value={(config.sections || []).join('\n')} onChange={(event) => setConfig({ ...config, sections: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) })} /><small>Keys use lowercase letters, digits, and hyphens.</small></label>
        <label>Platform announcements<textarea rows="3" value={(config.announcements || []).join('\n')} onChange={(event) => setConfig({ ...config, announcements: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) })} /></label>
        <div className="feature-options"><strong>Feature availability</strong>{['ai-resume-analysis', 'portfolio-suggestions', 'analytics', 'collaboration', 'recruiter-accounts', 'job-listings', 'application-tracking', 'custom-domains', 'social-integrations'].map((feature) => <label className="check" key={feature}><input type="checkbox" checked={Boolean(config.featureFlags?.[feature])} onChange={(event) => setConfig({ ...config, featureFlags: { ...(config.featureFlags || {}), [feature]: event.target.checked } })} />{feature.replace(/-/g, ' ')}</label>)}</div>
        <div className="actions"><button className="button">Save platform configuration</button><Notice>{saved}</Notice></div>
      </form>
    </Card> : null}
  </main>
}
