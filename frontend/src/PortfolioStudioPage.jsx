import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { API_URL, api } from './api.js'
import QRCode from 'qrcode'
import { Loading, Notice, SectionEmblem, SectionTitle } from './components.jsx'
import { PublicPortfolioPage } from './pages.jsx'

function StudioPanel({ title, icon, eyebrow, children, className = '' }) {
  return <section className={`card studio-panel ${className}`}>
    <div className="card-heading">
      <div><p className="eyebrow">{eyebrow}</p><h2><SectionEmblem name={icon} />{title}</h2></div>
    </div>
    {children}
  </section>
}

function ArchitectureMap({ project }) {
  const nodes = project?.architectureNodes || []
  const edges = project?.architectureEdges || []
  if (!project) return <p className="muted">Choose a saved project to inspect its architecture.</p>
  if (!nodes.length) return <div className="empty-state"><h3>No architecture diagram yet</h3><p className="muted">Add nodes and connections in Project Management to create a project-specific map.</p><Link className="text-link" to="/dashboard/project">Open project management →</Link></div>

  const positions = new Map(nodes.map((node, index) => {
    const angle = (Math.PI * 2 * index) / nodes.length - Math.PI / 2
    return [node.id, { x: 300 + Math.cos(angle) * 205, y: 170 + Math.sin(angle) * 115 }]
  }))
  const colors = { frontend: '#b8a2ff', backend: '#7eb7ff', database: '#67e2c2', api: '#ffcb7a', technology: '#d8def2' }
  return <div className="architecture-map" role="img" aria-label={`${project.title} project architecture diagram`}>
    <svg viewBox="0 0 600 340" preserveAspectRatio="xMidYMid meet">
      <defs><marker id="architecture-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 8 4 0 8z" fill="#77829c" /></marker></defs>
      {edges.map((edge, index) => {
        const from = positions.get(edge.from)
        const to = positions.get(edge.to)
        if (!from || !to) return null
        return <g key={`${edge.from}-${edge.to}-${index}`}><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} markerEnd="url(#architecture-arrow)" /><text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 - 7}>{edge.label}</text></g>
      })}
      {nodes.map((node) => {
        const point = positions.get(node.id)
        return <g key={node.id} className="architecture-node"><rect x={point.x - 66} y={point.y - 27} width="132" height="54" rx="14" stroke={colors[node.category] || colors.technology} /><text className="architecture-node-label" x={point.x} y={point.y + 4}>{node.label}</text><text className="architecture-node-kind" x={point.x} y={point.y + 19}>{node.category}</text></g>
      })}
    </svg>
  </div>
}

export function PortfolioStudioPage() {
  const [health, setHealth] = useState(null)
  const [journey, setJourney] = useState(null)
  const [checks, setChecks] = useState([])
  const [projects, setProjects] = useState([])
  const [skillEvidence, setSkillEvidence] = useState([])
  const [profile, setProfile] = useState(null)
  const [evidenceForm, setEvidenceForm] = useState({ skill: '', evidenceType: 'project', evidenceUrl: '', projectTitle: '', notes: '' })
  const [editingEvidence, setEditingEvidence] = useState('')
  const [evidenceQuery, setEvidenceQuery] = useState('')
  const [evidenceStatus, setEvidenceStatus] = useState('all')
  const [selectedProject, setSelectedProject] = useState('')
  const [comparedProjects, setComparedProjects] = useState([])
  const [previewDevice, setPreviewDevice] = useState('desktop')
  const [loading, setLoading] = useState(true)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [businessCardQr, setBusinessCardQr] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    const results = await Promise.allSettled([
      api('/portfolio-tools/health'),
      api('/portfolio-tools/journey'),
      api('/portfolio-tools/uptime/history'),
      api('/items/project'),
      api('/profile'),
      api('/items/skill-verification'),
    ])
    const failures = []
    if (results[0].status === 'fulfilled') setHealth(results[0].value)
    else failures.push(results[0].reason.message)
    if (results[1].status === 'fulfilled') setJourney(results[1].value)
    else failures.push(results[1].reason.message)
    if (results[2].status === 'fulfilled') setChecks(results[2].value.checks)
    else failures.push(results[2].reason.message)
    if (results[3].status === 'fulfilled') setProjects(results[3].value.items)
    else failures.push(results[3].reason.message)
    if (results[4].status === 'fulfilled') setProfile(results[4].value.profile)
    else failures.push(results[4].reason.message)
    if (results[5].status === 'fulfilled') setSkillEvidence(results[5].value.items)
    else failures.push(results[5].reason.message)
    if (failures.length) setError(failures.join(' · '))
    setLoading(false)
  }

  useEffect(() => { load() }, [])
  useEffect(() => {
    if (!profile?.slug || profile.approvalStatus !== 'approved' || !profile.isPublished) {
      setBusinessCardQr('')
      return undefined
    }
    let active = true
    QRCode.toDataURL(`${window.location.origin}/portfolio/${encodeURIComponent(profile.slug)}`, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
      color: { dark: '#15132b', light: '#ffffff' },
    }).then((url) => { if (active) setBusinessCardQr(url) })
      .catch((requestError) => { if (active) setActionError(`Could not create the portfolio QR code: ${requestError.message}`) })
    return () => { active = false }
  }, [profile?.slug, profile?.approvalStatus, profile?.isPublished])

  const project = projects.find((item) => item.id === selectedProject) || projects[0]
  const selectedForCompare = useMemo(
    () => projects.filter((item) => comparedProjects.includes(item.id)),
    [projects, comparedProjects],
  )
  const visibleEvidence = useMemo(() => skillEvidence
    .filter((item) => evidenceStatus === 'all' || item.status === evidenceStatus)
    .filter((item) => `${item.skill} ${item.projectTitle || ''}`.toLocaleLowerCase().includes(evidenceQuery.trim().toLocaleLowerCase()))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), [skillEvidence, evidenceQuery, evidenceStatus])

  const runUptimeCheck = async () => {
    setChecking(true)
    setActionError('')
    try {
      await api('/portfolio-tools/uptime/check', { method: 'POST' })
      const result = await api('/portfolio-tools/uptime/history')
      setChecks(result.checks)
    } catch (requestError) {
      setActionError(requestError.message)
    } finally {
      setChecking(false)
    }
  }

  const toggleComparison = (id) => {
    setComparedProjects((current) => current.includes(id)
      ? current.filter((projectId) => projectId !== id)
      : current.length < 3 ? [...current, id] : current)
  }

  const saveSkillEvidence = async (event) => {
    event.preventDefault()
    setActionError('')
    try {
      const body = { payload: evidenceForm }
      if (editingEvidence) {
        await api(`/items/skill-verification/${editingEvidence}`, { method: 'PATCH', body: JSON.stringify(body) })
      } else {
        await api('/items/skill-verification', { method: 'POST', body: JSON.stringify(body) })
      }
      setEvidenceForm({ skill: '', evidenceType: 'project', evidenceUrl: '', projectTitle: '', notes: '' })
      setEditingEvidence('')
      const result = await api('/items/skill-verification')
      setSkillEvidence(result.items)
    } catch (requestError) {
      setActionError(requestError.message)
    }
  }

  const removeSkillEvidence = async (item) => {
    if (!window.confirm(`Delete evidence for ${item.skill}?`)) return
    setActionError('')
    try {
      await api(`/items/skill-verification/${item.id}`, { method: 'DELETE' })
      setSkillEvidence((items) => items.filter((entry) => entry.id !== item.id))
      if (editingEvidence === item.id) {
        setEditingEvidence('')
        setEvidenceForm({ skill: '', evidenceType: 'project', evidenceUrl: '', projectTitle: '', notes: '' })
      }
    } catch (requestError) {
      setActionError(requestError.message)
    }
  }

  const toggleEvidenceVisibility = async (item) => {
    setActionError('')
    try {
      const result = await api(`/items/skill-verification/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          payload: {
            skill: item.skill,
            evidenceType: item.evidenceType,
            evidenceUrl: item.evidenceUrl,
            projectTitle: item.projectTitle || '',
            notes: item.notes || '',
          },
          isPublic: !item.isPublic,
        }),
      })
      setSkillEvidence((items) => items.map((entry) => entry.id === item.id ? result.item : entry))
      if (item.isPublic) setActionError('Badge visibility changed. Portfolio edits require approval before appearing publicly.')
    } catch (requestError) {
      setActionError(requestError.message)
    }
  }

  if (loading) return <main className="container dashboard"><Loading /></main>
  return <main className="container dashboard portfolio-studio">
    <SectionTitle eyebrow="OWNER WORKSPACE" title="Portfolio Studio" description="Explore real portfolio health, anonymous visitor journeys, uptime checks, and project architecture." />
    <Notice error>{error || actionError}</Notice>
    <div className="studio-actions">
      <Link className="button button-outline" to="/dashboard/profile">Theme & Brand Kit</Link>
      {profile?.approvalStatus === 'approved' && profile?.isPublished
        ? <a className="button button-outline" href={`/portfolio/${encodeURIComponent(profile.slug)}?mode=recruiter`} target="_blank" rel="noreferrer">Recruiter preview</a>
        : <span className="muted small-text">Recruiter preview is available after portfolio approval.</span>}
      {profile?.approvalStatus === 'approved' && profile?.isPublished
        ? <a className="button button-outline" href={`${API_URL}/public/${encodeURIComponent(profile.slug)}/business-card.vcf`}>Download vCard</a>
        : null}
      <button className="button button-outline" type="button" onClick={load}>Refresh data</button>
    </div>

    <div className="studio-grid">
      <StudioPanel title="Portfolio health" icon="overview" eyebrow="CONTENT QUALITY">
        {health ? <>
          <div className="health-score"><strong>{health.score}</strong><span>health score</span><small>Checked {new Date(health.checkedAt).toLocaleString()}</small></div>
          {health.issues.length ? <ul className="studio-issue-list">{health.issues.map((issue, index) => <li className={`studio-issue ${issue.severity}`} key={`${issue.area}-${index}`}><span>{issue.severity === 'error' ? 'Action needed' : 'Opportunity'}</span><p>{issue.message}</p></li>)}</ul> : <div className="empty-state"><h3>Looking good</h3><p className="muted">No content checks need attention.</p></div>}
          <p className="muted small-text">{health.note}</p>
        </> : <p className="muted">Health data is unavailable.</p>}
      </StudioPanel>

      <StudioPanel title="Website uptime" icon="timeline" eyebrow="SERVICE STATUS">
        <div className="uptime-heading"><span className={`status-orb ${checks[0]?.status === 'up' ? '' : 'status-orb--muted'}`} /><strong>{checks[0]?.status === 'up' ? 'API and database reachable' : checks[0]?.status === 'degraded' ? 'Database unavailable' : 'No check recorded yet'}</strong></div>
        <p className="muted">Checks this app’s API/database connection only. No external URL is fetched.</p>
        <button className="button button-outline" disabled={checking} onClick={runUptimeCheck}>{checking ? 'Checking…' : 'Run uptime check'}</button>
        {checks.length ? <div className="uptime-history">{checks.slice(0, 6).map((check) => <div key={check._id || check.checkedAt}><span className={check.status === 'up' ? 'status-pill live' : 'status-pill'}>{check.status}</span><span>{check.database}</span><span>{Number(check.responseTimeMs).toFixed(2)} ms</span><time>{new Date(check.checkedAt).toLocaleString()}</time></div>)}</div> : <div className="empty-state"><p className="muted">Run a check to begin recording uptime history.</p></div>}
      </StudioPanel>

      <StudioPanel title="Skill verification" icon="verification" eyebrow="EVIDENCE & REVIEW" className="studio-panel--wide">
        <p className="muted">Submit certificates, repositories, projects, or other evidence. Reviewers verify each submission; only verified evidence can be published alongside its skill.</p>
        <form className="form-grid verification-form" onSubmit={saveSkillEvidence}>
          <label>Skill<input required maxLength="100" value={evidenceForm.skill} onChange={(event) => setEvidenceForm({ ...evidenceForm, skill: event.target.value })} /></label>
          <label>Evidence type<select value={evidenceForm.evidenceType} onChange={(event) => setEvidenceForm({ ...evidenceForm, evidenceType: event.target.value })}><option value="certificate">Certificate</option><option value="repository">Repository</option><option value="project">Project</option><option value="link">Other link</option></select></label>
          <label>Evidence URL<input required type="url" maxLength="2048" value={evidenceForm.evidenceUrl} onChange={(event) => setEvidenceForm({ ...evidenceForm, evidenceUrl: event.target.value })} /></label>
          <label>Project or credential title<input maxLength="160" value={evidenceForm.projectTitle} onChange={(event) => setEvidenceForm({ ...evidenceForm, projectTitle: event.target.value })} /></label>
          <label className="span-two">Reviewer context<textarea rows="2" maxLength="2000" value={evidenceForm.notes} onChange={(event) => setEvidenceForm({ ...evidenceForm, notes: event.target.value })} /></label>
          <div className="actions span-two"><button className="button">{editingEvidence ? 'Save evidence changes' : 'Submit for verification'}</button>{editingEvidence ? <button className="button button-outline" type="button" onClick={() => { setEditingEvidence(''); setEvidenceForm({ skill: '', evidenceType: 'project', evidenceUrl: '', projectTitle: '', notes: '' }) }}>Cancel edit</button> : null}</div>
        </form>
        {skillEvidence.length ? <div className="verification-tools"><label>Search evidence<input type="search" value={evidenceQuery} onChange={(event) => setEvidenceQuery(event.target.value)} placeholder="Skill or project..." /></label><label>Review status<select value={evidenceStatus} onChange={(event) => setEvidenceStatus(event.target.value)}><option value="all">All evidence</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Needs changes</option></select></label></div> : null}
        {visibleEvidence.length ? <div className="verification-list">{visibleEvidence.map((item) => <article className="verification-item" key={item.id}>
          <div className="card-heading"><div><p className="eyebrow">{item.evidenceType.replace(/-/g, ' ')} · {item.projectTitle || 'Evidence'}</p><h3>{item.skill}</h3></div><span className={`status-pill ${item.status === 'verified' ? 'live' : ''}`}>{item.status}</span></div>
          <p className="muted">{item.notes || 'No reviewer context provided.'}</p>
          {item.reviewerNote ? <p className="notice">{item.reviewerNote}</p> : null}
          <a className="text-link" href={item.evidenceUrl} target="_blank" rel="noreferrer">Open evidence ↗</a>
          <div className="actions verification-actions"><button className="button button-outline small" onClick={() => { setEditingEvidence(item.id); setEvidenceForm({ skill: item.skill, evidenceType: item.evidenceType, evidenceUrl: item.evidenceUrl, projectTitle: item.projectTitle || '', notes: item.notes || '' }) }}>Edit</button>{item.status === 'verified' ? <button className="button button-outline small" onClick={() => toggleEvidenceVisibility(item)}>{item.isPublic ? 'Unpublish badge' : 'Publish badge'}</button> : null}<button className="button button-danger small" onClick={() => removeSkillEvidence(item)}>Delete</button></div>
        </article>)}</div> : <div className="empty-state"><h3>{skillEvidence.length ? 'No matching evidence' : 'No verification evidence yet'}</h3><p className="muted">{skillEvidence.length ? 'Adjust the search or status filter.' : 'Add evidence to request a review for a skill you list in your portfolio.'}</p></div>}
      </StudioPanel>

      <StudioPanel title="Visitor journey" icon="career-preference" eyebrow="PRIVACY-FIRST ANALYTICS">
        {journey ? <>
          <div className="studio-metrics"><div><strong>{journey.totalEvents}</strong><span>events retained</span></div><div><strong>{journey.uniqueJourneys}</strong><span>anonymous journeys</span></div></div>
          {journey.popularSteps.length ? <div className="journey-steps">{journey.popularSteps.map((step) => <div key={`${step.type}-${step.target}`}><span>{step.type}</span><strong>{step.target || 'Portfolio'}</strong><b>{step.count}</b></div>)}</div> : <div className="empty-state"><h3>No journeys recorded yet</h3><p className="muted">Anonymous events appear after visitors browse the published portfolio.</p></div>}
          <p className="muted small-text">Session identifiers are keyed hashes; event retention is limited to 90 days. No raw IP address is stored.</p>
        </> : <p className="muted">Journey data is unavailable.</p>}
      </StudioPanel>

      <StudioPanel title="Digital business card" icon="contact" eyebrow="SHARE YOUR PORTFOLIO">
        {businessCardQr ? <div className="business-card-qr"><img src={businessCardQr} alt={`QR code linking to ${profile.slug}`} /><div><strong>{profile.name}</strong><p className="muted">{profile.headline}</p><p className="muted small-text">QR contains only your public portfolio URL.</p><div className="actions"><a className="button button-outline small" href={businessCardQr} download={`${profile.slug}-qr.png`}>Download QR</a><a className="button button-outline small" href={`${API_URL}/public/${encodeURIComponent(profile.slug)}/business-card.vcf`}>Download vCard</a></div></div></div>
          : <div className="empty-state"><h3>Publish approval required</h3><p className="muted">Your QR and vCard are available after your portfolio is approved and published.</p></div>}
      </StudioPanel>

      <StudioPanel title="Architecture explorer" icon="projects" eyebrow="PROJECT SYSTEM MAP" className="studio-panel--wide">
        {projects.length ? <>
          <label className="studio-select">Project<select value={project?.id || ''} onChange={(event) => setSelectedProject(event.target.value)}>{projects.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
          <ArchitectureMap project={project} />
          {project?.architecture ? <p className="muted">{project.architecture}</p> : null}
        </> : <div className="empty-state"><h3>No projects to explore</h3><p className="muted">Create a project before building its architecture map.</p><Link className="text-link" to="/dashboard/project">Create a project →</Link></div>}
      </StudioPanel>

      <StudioPanel title="Project comparison" icon="quick" eyebrow="SIDE-BY-SIDE REVIEW" className="studio-panel--wide">
        {projects.length < 2 ? <div className="empty-state"><h3>Add another project to compare</h3><p className="muted">Comparison uses your saved MongoDB project records.</p><Link className="text-link" to="/dashboard/project">Manage projects →</Link></div> : <>
          <div className="compare-picker">{projects.map((item) => <label key={item.id} className="check"><input type="checkbox" checked={comparedProjects.includes(item.id)} disabled={!comparedProjects.includes(item.id) && comparedProjects.length >= 3} onChange={() => toggleComparison(item.id)} />{item.title}</label>)}</div>
          {selectedForCompare.length ? <div className="project-comparison">{selectedForCompare.map((item) => <article className="comparison-column" key={item.id}><h3>{item.title}</h3><p className="eyebrow">{item.category || 'PROJECT'}</p><dl><dt>Technologies</dt><dd>{item.technologies?.length ? item.technologies.join(', ') : 'Not specified'}</dd><dt>Problem</dt><dd>{item.problem || 'Not specified'}</dd><dt>Solution</dt><dd>{item.solution || item.description || 'Not specified'}</dd><dt>Architecture</dt><dd>{item.architecture || 'Not specified'}</dd><dt>Results</dt><dd>{item.results || 'Not specified'}</dd></dl></article>)}</div> : <p className="muted">Select up to three saved projects to compare.</p>}
        </>}
      </StudioPanel>

      <StudioPanel title="Live device preview" icon="overview" eyebrow="RESPONSIVE REVIEW" className="studio-panel--wide">
        <div className="device-switcher preview-device-switcher" aria-label="Preview viewport">{[['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Mobile']].map(([device, label]) => <button type="button" key={device} aria-pressed={previewDevice === device} onClick={() => setPreviewDevice(device)}>{label}</button>)}</div>
        <div className={`device-preview-stage device-preview-stage--${previewDevice}`}>
          <div className="device-preview-screen">
            {profile ? <PublicPortfolioPage slugOverride={profile.slug} previewMode trackingEnabled={false} showControls={false} /> : <p className="muted">Profile preview unavailable.</p>}
          </div>
        </div>
        <p className="muted small-text">This renders the same public portfolio component using owner-authorized, publish-filtered data. Contact submission and visitor tracking are disabled in preview.</p>
      </StudioPanel>
    </div>
  </main>
}
