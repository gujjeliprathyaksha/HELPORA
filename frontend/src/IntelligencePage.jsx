import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, jsonBody } from './api.js'
import { Loading, Notice, SectionTitle, SectionEmblem } from './components.jsx'

function Empty({ icon = 'quick', title, children }) {
  return <div className="intelligence-empty"><SectionEmblem name={icon} /><h3>{title}</h3><p className="muted">{children}</p></div>
}

export function OpportunitiesPage({ admin = false }) {
  const [items, setItems] = useState([])
  const [applications, setApplications] = useState([])
  const [stats, setStats] = useState(null)
  const [filters, setFilters] = useState({ q: '', type: '', location: '', skill: '' })
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, pages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({
    title: '', company: '', type: 'internship', location: '', description: '',
    eligibility: '', requiredSkills: '', preferredSkills: '', stipendOrSalary: '',
    applicationUrl: '', deadline: '', isPublished: true,
  })

  const load = async () => {
    setLoading(true); setError('')
    try {
      if (admin) {
        const query = new URLSearchParams({ page: String(page), limit: '20', q: filters.q })
        if (filters.type) query.set('status', filters.type)
        const [list, stat] = await Promise.all([
          api(`/intelligence/admin/opportunities?${query}`),
          api('/intelligence/admin/opportunities/stats'),
        ])
        setItems(list.items); setPagination({ total: list.total, pages: list.pages }); setStats(stat.stats)
      } else {
        const query = new URLSearchParams({
          page: String(page), limit: '12', q: filters.q,
          type: filters.type, location: filters.location, skill: filters.skill,
        })
        const [list, applicationList] = await Promise.all([
          api(`/intelligence/opportunities?${query}`),
          api('/intelligence/opportunities/applications/mine'),
        ])
        setItems(list.items); setPagination({ total: list.total, pages: list.pages }); setApplications(applicationList.items || [])
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [page, filters.q, filters.type, filters.location, filters.skill])

  const createOpportunity = async (event) => {
    event.preventDefault(); setError(''); setNotice('')
    try {
      await api('/intelligence/admin/opportunities', {
        method: 'POST',
        body: jsonBody({
          ...form,
          requiredSkills: form.requiredSkills.split(',').map((value) => value.trim()).filter(Boolean),
          preferredSkills: form.preferredSkills.split(',').map((value) => value.trim()).filter(Boolean),
          deadline: form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : null,
        }),
      })
      setNotice('Opportunity published successfully.')
      setForm({ title: '', company: '', type: 'internship', location: '', description: '', eligibility: '', requiredSkills: '', preferredSkills: '', stipendOrSalary: '', applicationUrl: '', deadline: '', isPublished: true })
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const toggleBookmark = async (item) => {
    setError(''); setNotice('')
    try {
      await api(`/intelligence/opportunities/${item.id}/bookmark`, { method: item.isSaved ? 'DELETE' : 'POST' })
      setNotice(item.isSaved ? 'Bookmark removed.' : 'Opportunity saved.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const apply = async (item) => {
    setError(''); setNotice('')
    try {
      await api(`/intelligence/opportunities/${item.id}/apply`, { method: 'POST' })
      setNotice('Application recorded in your tracking history. You will still need to complete any external application process.')
      if (item.applicationUrl) window.open(item.applicationUrl, '_blank', 'noopener,noreferrer')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`Delete ${item.title}?`)) return
    try {
      await api(`/intelligence/admin/opportunities/${item.id}`, { method: 'DELETE' })
      setNotice('Opportunity deleted.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <main className="container dashboard intelligence-page">
    <SectionTitle eyebrow={admin ? 'CAREER MANAGEMENT' : 'STUDENT INTELLIGENCE'} title={admin ? 'Career opportunities' : 'Career opportunities'} description={admin ? 'Publish roles and track engagement.' : 'Find internships and jobs matched to the skills in your real portfolio.'} />
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    {admin && stats ? <div className="intelligence-stat-grid">
      {[['Published', stats.published], ['Expired', stats.expired], ['Applications', stats.applications], ['Bookmarks', stats.bookmarks]].map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}
    </div> : null}
    {admin ? <section className="intelligence-admin-grid">
      <div className="intelligence-panel"><h2>Add opportunity</h2><form className="form-stack" onSubmit={createOpportunity}>
        <div className="form-grid">
          <label>Title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Company<input required value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} /></label>
          <label>Type<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="internship">Internship</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="remote">Remote</option></select></label>
          <label>Location<input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></label>
          <label className="span-two">Description<textarea required rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label className="span-two">Eligibility<textarea rows="3" value={form.eligibility} onChange={(event) => setForm({ ...form, eligibility: event.target.value })} /></label>
          <label>Required skills<input value={form.requiredSkills} onChange={(event) => setForm({ ...form, requiredSkills: event.target.value })} placeholder="React, MongoDB" /></label>
          <label>Preferred skills<input value={form.preferredSkills} onChange={(event) => setForm({ ...form, preferredSkills: event.target.value })} /></label>
          <label>Stipend or salary<input value={form.stipendOrSalary} onChange={(event) => setForm({ ...form, stipendOrSalary: event.target.value })} /></label>
          <label>Application URL<input type="url" value={form.applicationUrl} onChange={(event) => setForm({ ...form, applicationUrl: event.target.value })} /></label>
          <label>Deadline<input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} />Publish immediately</label>
        </div>
        <button className="button">Create opportunity</button>
      </form></div>
      <div className="intelligence-panel"><h2>Opportunity directory</h2>
        <label className="intelligence-search">Search<input type="search" value={filters.q} onChange={(event) => { setFilters({ ...filters, q: event.target.value }); setPage(1) }} /></label>
        {loading ? <Loading /> : items.length ? <div className="intelligence-card-list">{items.map((item) => <article className="intelligence-card" key={item.id || item._id}><div className="card-heading"><div><p className="eyebrow">{item.type}</p><h3>{item.title}</h3></div><span className={`status-pill ${item.isPublished ? 'live' : ''}`}>{item.isPublished ? 'Published' : 'Draft'}</span></div><p className="muted">{item.company} · {item.location || 'Location not specified'}</p><div className="actions"><button className="button button-danger small" onClick={() => remove(item)}>Delete</button></div></article>)}</div> : <Empty title="No opportunities">Create the first opportunity using the form.</Empty>}
      </div>
    </section> : <>
      <div className="intelligence-toolbar">
        <label>Search<input type="search" value={filters.q} onChange={(event) => { setFilters({ ...filters, q: event.target.value }); setPage(1) }} placeholder="Title or company" /></label>
        <label>Type<select value={filters.type} onChange={(event) => { setFilters({ ...filters, type: event.target.value }); setPage(1) }}><option value="">All types</option><option value="internship">Internship</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="remote">Remote</option></select></label>
        <label>Location<input value={filters.location} onChange={(event) => { setFilters({ ...filters, location: event.target.value }); setPage(1) }} /></label>
        <label>Skill<input value={filters.skill} onChange={(event) => { setFilters({ ...filters, skill: event.target.value }); setPage(1) }} /></label>
      </div>
      {loading ? <Loading /> : items.length ? <div className="intelligence-card-list opportunity-grid">{items.map((item) => <article className="intelligence-card opportunity-card" key={item.id}>
        <div className="card-heading"><div><p className="eyebrow">{item.type} · {item.company}</p><h3>{item.title}</h3></div>{item.matchPercentage != null ? <span className="match-score">{item.matchPercentage}% match</span> : null}</div>
        <p className="muted">{item.location || 'Location flexible'}{item.deadline ? ` · Deadline ${new Date(item.deadline).toLocaleDateString()}` : ''}</p>
        <p className="opportunity-description">{item.description}</p>
        {item.requiredSkills?.length ? <div className="intelligence-chips">{item.requiredSkills.map((skill) => <span className={item.matchedSkills?.includes(skill) ? 'matched' : ''} key={skill}>{skill}</span>)}</div> : null}
        {item.missingSkills?.length ? <p className="small-text muted">Missing skills: {item.missingSkills.join(', ')}</p> : null}
        <div className="card-heading"><span className="status-pill">{item.applicationStatus ? `Application: ${item.applicationStatus}` : item.isSaved ? 'Saved' : 'Not saved'}</span><div className="actions"><button className="button button-outline small" onClick={() => toggleBookmark(item)}>{item.isSaved ? 'Remove' : 'Save'}</button><button className="button small" onClick={() => apply(item)}>{item.applicationStatus ? 'Open tracking' : 'Apply / track'}</button></div></div>
      </article>)}</div> : <Empty title="No opportunities available">Published opportunities matching these filters will appear here.</Empty>}
      {applications.length ? <section className="intelligence-panel"><h2>Application history</h2><div className="intelligence-card-list">{applications.map((entry) => <article className="intelligence-card" key={entry._id}><div className="card-heading"><div><h3>{entry.opportunityId?.title || 'Opportunity'}</h3><p className="muted">{entry.opportunityId?.company}</p></div><span className="status-pill live">{entry.status}</span></div></article>)}</div></section> : null}
    </>}
    {pagination.pages > 1 ? <div className="table-pagination"><span>Page {page} of {pagination.pages}</span><div><button className="button button-outline small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="button button-outline small" disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div> : null}
  </main>
}

export function LeaderboardPage({ admin = false }) {
  const [period, setPeriod] = useState('all')
  const [items, setItems] = useState([])
  const [current, setCurrent] = useState(null)
  const [history, setHistory] = useState([])
  const [adjustment, setAdjustment] = useState({ studentId: '', points: '', reason: '' })
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [participate, setParticipate] = useState(true)

  const load = async () => {
    setLoading(true); setError('')
    try {
      if (admin) {
        const result = await api(`/intelligence/admin/leaderboard?period=${period}`)
        setItems(result.items)
      } else {
        const [ranking, transactions] = await Promise.all([
          api(`/intelligence/leaderboard?period=${period}&q=${encodeURIComponent(search)}`),
          api('/intelligence/leaderboard/history'),
        ])
        setItems(ranking.items); setCurrent(ranking.currentStudentRank); setHistory(transactions.transactions)
        await api('/intelligence/leaderboard/sync', { method: 'POST' })
        const refreshed = await api(`/intelligence/leaderboard?period=${period}&q=${encodeURIComponent(search)}`)
        setItems(refreshed.items); setCurrent(refreshed.currentStudentRank)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [period, search])

  const adjust = async (event) => {
    event.preventDefault(); setError(''); setNotice('')
    try {
      await api('/intelligence/admin/leaderboard/adjust', { method: 'POST', body: jsonBody(adjustment) })
      setNotice('Leaderboard adjustment saved and audited.')
      setAdjustment({ studentId: '', points: '', reason: '' })
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const privacy = async () => {
    try {
      const result = await api('/intelligence/leaderboard/privacy', { method: 'PATCH', body: jsonBody({ participate: !participate }) })
      setParticipate(result.participate)
      setNotice(result.participate ? 'Leaderboard participation enabled.' : 'Leaderboard participation disabled.')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <main className="container dashboard intelligence-page">
    <SectionTitle eyebrow={admin ? 'GAMIFICATION MANAGEMENT' : 'STUDENT INTELLIGENCE'} title="Leaderboard" description={admin ? 'Review ranking activity and make audited adjustments.' : 'Real points earned from eligible portfolio milestones.'} />
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    <div className="intelligence-toolbar">
      <label>Period<select value={period} onChange={(event) => setPeriod(event.target.value)}><option value="all">All time</option><option value="monthly">This month</option></select></label>
      {!admin ? <label>Search<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label> : null}
      {!admin ? <button className="button button-outline" type="button" onClick={privacy}>{participate ? 'Hide my ranking' : 'Join leaderboard'}</button> : null}
    </div>
    {loading ? <Loading /> : items.length ? <div className="leaderboard-layout">
      <div className="leaderboard-top">
        {items.slice(0, 3).map((item, index) => <article className={`leaderboard-top-card rank-${index + 1}`} key={item.studentId}><span>#{index + 1}</span><div className="leaderboard-avatar">{item.profileImageUrl ? <img src={item.profileImageUrl} alt="" /> : item.name?.[0]?.toUpperCase()}</div><h3>{item.name}</h3><strong>{item.points} pts</strong></article>)}
      </div>
      <div className="intelligence-panel">
        {!admin && current ? <p className="leaderboard-current">Your current rank: <strong>#{current}</strong></p> : null}
        <div className="leaderboard-table">
          {items.map((item) => <article key={item.studentId}><span className="leaderboard-rank">#{item.rank}</span><strong>{item.name}</strong><span>{item.department || item.email || 'Student'}</span><b>{item.points} pts</b></article>)}
        </div>
      </div>
      {!admin && history.length ? <div className="intelligence-panel"><h2>Points history</h2><div className="intelligence-card-list">{history.slice(0, 20).map((item) => <article className="intelligence-card" key={item._id}><div className="card-heading"><div><h3>{item.reason}</h3><p className="muted">{new Date(item.createdAt).toLocaleDateString()}</p></div><strong>{item.points > 0 ? '+' : ''}{item.points}</strong></div></article>)}</div></div> : null}
      {admin ? <form className="intelligence-panel form-stack" onSubmit={adjust}><h2>Admin adjustment</h2><div className="form-grid"><label>Student ID<input required value={adjustment.studentId} onChange={(event) => setAdjustment({ ...adjustment, studentId: event.target.value })} /></label><label>Points<input required type="number" value={adjustment.points} onChange={(event) => setAdjustment({ ...adjustment, points: event.target.value })} /></label><label className="span-two">Reason<input required value={adjustment.reason} onChange={(event) => setAdjustment({ ...adjustment, reason: event.target.value })} /></label></div><button className="button">Save audited adjustment</button></form> : null}
    </div> : <Empty icon="achievements" title="No rankings yet">Eligible portfolio milestones will create real leaderboard entries.</Empty>}
  </main>
}

export function VerificationPage({ admin = false }) {
  const [mine, setMine] = useState(null)
  const [items, setItems] = useState([])
  const [reports, setReports] = useState([])
  const [form, setForm] = useState({ institution: '', studentIdNumber: '', department: '' })
  const [reportForm, setReportForm] = useState({ certificateId: '', reason: '', evidenceUrls: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true); setError('')
    try {
      if (admin) {
        const [verifications, certificateReports] = await Promise.all([
          api('/intelligence/admin/verifications'),
          api('/intelligence/admin/certificate-reports'),
        ])
        setItems(verifications.items); setReports(certificateReports.items)
      } else {
        const result = await api('/intelligence/verification/mine')
        setMine(result.verification)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const submit = async (event) => {
    event.preventDefault(); setError(''); setNotice('')
    try {
      await api('/intelligence/verification', { method: 'POST', body: jsonBody(form) })
      setNotice('Verification request submitted.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const review = async (item, status, feedback = '') => {
    try {
      await api(`/intelligence/admin/verifications/${item._id}`, { method: 'PATCH', body: jsonBody({ status, feedback }) })
      setNotice('Verification decision saved.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const report = async (event) => {
    event.preventDefault(); setError(''); setNotice('')
    try {
      await api(`/intelligence/certificates/${reportForm.certificateId}/reports`, {
        method: 'POST',
        body: jsonBody({ reason: reportForm.reason, evidenceUrls: reportForm.evidenceUrls.split(/\n|,/).map((value) => value.trim()).filter(Boolean) }),
      })
      setNotice('Certificate report submitted privately for administrator review.')
      setReportForm({ certificateId: '', reason: '', evidenceUrls: '' })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const reviewReport = async (item, status) => {
    try {
      await api(`/intelligence/admin/certificate-reports/${item._id}`, { method: 'PATCH', body: jsonBody({ status }) })
      setNotice('Certificate report updated.')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <main className="container dashboard intelligence-page">
    <SectionTitle eyebrow={admin ? 'TRUST MANAGEMENT' : 'STUDENT INTELLIGENCE'} title="Student verification" description={admin ? 'Review verification requests and certificate reports.' : 'Submit identity information and track review status.'} />
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    {loading ? <Loading /> : admin ? <>
      <div className="intelligence-panel"><h2>Verification requests</h2>{items.length ? <div className="intelligence-card-list">{items.map((item) => <article className="intelligence-card" key={item._id}><div className="card-heading"><div><h3>{item.studentId?.name}</h3><p className="muted">{item.studentId?.email}</p></div><span className="status-pill">{item.status.replace(/_/g, ' ')}</span></div><p className="muted">{item.institution} · {item.department} · {item.studentIdNumber}</p><div className="actions"><button className="button small" onClick={() => review(item, 'under_review')}>Under review</button><button className="button small" onClick={() => review(item, 'verified')}>Verify</button><button className="button button-danger small" onClick={() => review(item, 'rejected', 'Please resubmit with accurate supporting information.')}>Reject</button></div></article>)}</div> : <Empty title="No verification requests">Student submissions will appear here.</Empty>}</div>
      <div className="intelligence-panel"><h2>Certificate reports</h2>{reports.length ? <div className="intelligence-card-list">{reports.map((item) => <article className="intelligence-card" key={item._id}><div className="card-heading"><div><p className="eyebrow">{item.status}</p><h3>{item.certificateId?.payload?.name || 'Certificate'}</h3></div><span className="status-pill">{item.status}</span></div><p className="muted">{item.reason}</p><div className="actions"><button className="button button-outline small" onClick={() => reviewReport(item, 'reviewing')}>Review</button><button className="button small" onClick={() => reviewReport(item, 'resolved')}>Resolve</button><button className="button button-danger small" onClick={() => reviewReport(item, 'dismissed')}>Dismiss</button></div></article>)}</div> : <Empty title="No certificate reports">Private authenticity reports will appear here.</Empty>}</div>
    </> : <>
      <div className="intelligence-admin-grid">
        <div className="intelligence-panel"><h2>{mine ? 'Verification status' : 'Submit verification'}</h2>{mine ? <><span className={`status-pill ${mine.status === 'verified' ? 'live' : ''}`}>{mine.status.replace(/_/g, ' ')}</span>{mine.feedback ? <p className="muted">{mine.feedback}</p> : null}<p className="muted">{mine.institution} · {mine.department}</p></> : <form className="form-stack" onSubmit={submit}><div className="form-grid"><label>Institution<input required value={form.institution} onChange={(event) => setForm({ ...form, institution: event.target.value })} /></label><label>Student ID number<input required value={form.studentIdNumber} onChange={(event) => setForm({ ...form, studentIdNumber: event.target.value })} /></label><label className="span-two">Department<input value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /></label></div><button className="button">Submit verification</button></form>}</div>
        <div className="intelligence-panel"><h2>Report a certificate</h2><form className="form-stack" onSubmit={report}><label>Certificate ID<input required value={reportForm.certificateId} onChange={(event) => setReportForm({ ...reportForm, certificateId: event.target.value })} /></label><label>Reason<textarea required rows="4" value={reportForm.reason} onChange={(event) => setReportForm({ ...reportForm, reason: event.target.value })} /></label><label>Evidence URLs (one per line)<textarea rows="3" value={reportForm.evidenceUrls} onChange={(event) => setReportForm({ ...reportForm, evidenceUrls: event.target.value })} /></label><button className="button button-outline">Submit private report</button></form></div>
      </div>
    </>}
  </main>
}

export function TeamProjectsPage() {
  const [projects, setProjects] = useState([])
  const [invitations, setInvitations] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({ title: '', description: '', technologies: '', repositoryUrl: '', liveUrl: '', progress: 0, isPublic: false })
  const [inviteEmail, setInviteEmail] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true); setError('')
    try {
      const [projectList, invitationList] = await Promise.all([
        api('/intelligence/team-projects'),
        api('/intelligence/team-projects/invitations/mine'),
      ])
      setProjects(projectList.projects); setInvitations(invitationList.invitations)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const create = async (event) => {
    event.preventDefault(); setError(''); setNotice('')
    try {
      await api('/intelligence/team-projects', { method: 'POST', body: jsonBody({ ...form, technologies: form.technologies.split(',').map((value) => value.trim()).filter(Boolean) }) })
      setNotice('Team project created.')
      setForm({ title: '', description: '', technologies: '', repositoryUrl: '', liveUrl: '', progress: 0, isPublic: false })
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const invite = async (project) => {
    setError(''); setNotice('')
    try {
      await api(`/intelligence/team-projects/${project._id}/invitations`, { method: 'POST', body: jsonBody({ email: inviteEmail, role: 'member' }) })
      setNotice('Invitation sent.')
      setInviteEmail('')
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const respond = async (invitation, status) => {
    try {
      await api(`/intelligence/team-projects/${invitation.projectId}/invitations/${invitation._id}`, { method: 'PATCH', body: jsonBody({ status }) })
      setNotice(`Invitation ${status}.`)
      await load()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <main className="container dashboard intelligence-page">
    <SectionTitle eyebrow="COLLABORATION" title="Team projects" description="Create projects, invite registered students and manage access." />
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    {loading ? <Loading /> : <div className="intelligence-admin-grid">
      <div className="intelligence-panel"><h2>Create team project</h2><form className="form-stack" onSubmit={create}><div className="form-grid"><label>Title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label>Progress<input type="number" min="0" max="100" value={form.progress} onChange={(event) => setForm({ ...form, progress: event.target.value })} /></label><label className="span-two">Description<textarea rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label>Technologies<input value={form.technologies} onChange={(event) => setForm({ ...form, technologies: event.target.value })} placeholder="React, Node.js" /></label><label>Repository URL<input type="url" value={form.repositoryUrl} onChange={(event) => setForm({ ...form, repositoryUrl: event.target.value })} /></label><label className="span-two">Live URL<input type="url" value={form.liveUrl} onChange={(event) => setForm({ ...form, liveUrl: event.target.value })} /></label><label className="check span-two"><input type="checkbox" checked={form.isPublic} onChange={(event) => setForm({ ...form, isPublic: event.target.checked })} />Publish project on public portfolio</label></div><button className="button">Create project</button></form></div>
      <div className="intelligence-panel"><h2>My team projects</h2>{projects.length ? <div className="intelligence-card-list">{projects.map((project) => <article className="intelligence-card" key={project._id}><div className="card-heading"><div><h3>{project.title}</h3><p className="muted">{project.progress}% complete</p></div><span className={`status-pill ${project.isPublic ? 'live' : ''}`}>{project.isPublic ? 'Public' : 'Private'}</span></div><div className="progress"><span style={{ width: `${project.progress}%` }} /></div>{project.members?.length ? <p className="muted small-text">{project.members.length} team member(s)</p> : null}<label className="intelligence-search">Invite by email<input type="email" value={selected === project._id ? inviteEmail : ''} onChange={(event) => { setSelected(project._id); setInviteEmail(event.target.value) }} /></label><button className="button button-outline small" onClick={() => invite(project)}>Send invitation</button></article>)}</div> : <Empty title="No team projects">Create a team project to begin collaborating.</Empty>}</div>
    </div>}
    {invitations.length ? <div className="intelligence-panel"><h2>Team invitations</h2><div className="intelligence-card-list">{invitations.map((invitation) => <article className="intelligence-card" key={`${invitation.projectId}-${invitation._id}`}><div className="card-heading"><div><h3>{invitation.projectTitle}</h3><p className="muted">Role: {invitation.role}</p></div><span className="status-pill">{invitation.status}</span></div>{invitation.status === 'pending' ? <div className="actions"><button className="button small" onClick={() => respond(invitation, 'accepted')}>Accept</button><button className="button button-danger small" onClick={() => respond(invitation, 'rejected')}>Reject</button></div> : null}</article>)}</div></div> : null}
  </main>
}

