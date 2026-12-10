import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { API_URL, api, getAuthToken, jsonBody } from './api.js'
import { useAuth } from './auth.jsx'
import { Loading, Notice } from './components.jsx'

const pageLinks = [
  ['overview', 'Overview', '/admin/control'],
  ['users', 'User management', '/admin/control/users'],
  ['activity', 'Login activity', '/admin/control/activity'],
  ['sessions', 'Active sessions', '/admin/control/sessions'],
  ['notifications', 'Notifications', '/admin/control/notifications'],
  ['security', 'Security center', '/admin/control/security'],
  ['audit', 'Audit logs', '/admin/control/audit'],
  ['settings', 'Admin settings', '/admin/control/settings'],
]

const periodChoices = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['90d', 'Last 90 days'],
  ['custom', 'Custom range'],
]

function dateInputValue(date) {
  return date.toISOString().slice(0, 10)
}

function rangeQuery(period, from, to) {
  const params = new URLSearchParams({ period })
  if (period === 'custom') {
    params.set('from', from)
    params.set('to', to)
  }
  return params.toString()
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}

function statusOf(user) {
  return user.accountStatus || (user.isActive ? 'active' : 'inactive')
}

function Pager({ page, pages, onChange }) {
  if (pages <= 1) return null
  return <div className="control-pager">
    <button className="button button-outline small" type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
    <span>Page {page} of {pages}</span>
    <button className="button button-outline small" type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
  </div>
}

function DateFilter({ period, setPeriod, from, setFrom, to, setTo }) {
  return <div className="control-filters">
    <label>Date range
      <select value={period} onChange={(event) => setPeriod(event.target.value)}>
        {periodChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {period === 'custom' ? <>
      <label>From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>To<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
    </> : null}
  </div>
}

function StatusActions({ user, onStatus }) {
  const status = statusOf(user)
  const choices = status === 'active'
    ? [['inactive', 'Deactivate'], ['suspended', 'Suspend']]
    : [['active', status === 'suspended' ? 'Restore' : 'Activate'], ...(status === 'inactive' ? [['suspended', 'Suspend']] : [])]
  return <div className="control-row-actions">{choices.map(([nextStatus, label]) => <button
    className={`button small ${nextStatus === 'suspended' ? 'button-danger' : 'button-outline'}`}
    type="button"
    key={nextStatus}
    onClick={() => onStatus(user, nextStatus)}
  >{label}</button>)}</div>
}

export default function AdminControlCenter({ page = 'overview', userId = '' }) {
  const { user } = useAuth()
  const params = useParams()
  const selectedUserId = userId || params.userId || ''
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [period, setPeriod] = useState('30d')
  const [from, setFrom] = useState(() => dateInputValue(new Date(Date.now() - 29 * 86400000)))
  const [to, setTo] = useState(() => dateInputValue(new Date()))
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [status, setStatus] = useState('all')
  const [role, setRole] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [eventType, setEventType] = useState('all')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [notificationSeverity, setNotificationSeverity] = useState('all')
  const [preferences, setPreferences] = useState({ loginFrequency: 'suspicious', emailEnabled: false })
  const [emailConfigured, setEmailConfigured] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const can = (permission) => user?.isPlatformOwner || user?.permissions === undefined || user?.permissions?.includes(permission)
  const dateParams = useMemo(() => rangeQuery(period, from, to), [period, from, to])
  const requestError = (reason) => setError(reason?.message || 'The request could not be completed.')

  const load = async () => {
    setLoading(true)
    setError('')
    const params = new URLSearchParams(dateParams)
    if (query.trim()) params.set('q', query.trim())
    params.set('page', String(pageNumber))
    params.set('limit', '20')
    try {
      let result
      if (page === 'overview') result = await api(`/admin/control/overview?${params}`)
      else if (page === 'users') {
        params.set('status', status)
        params.set('role', role)
        params.set('sortBy', sortBy)
        params.set('sortOrder', sortOrder)
        result = await api(`/admin/control/users?${params}`)
      }       else if (page === 'user') result = await api(`/admin/control/users/${selectedUserId}`)
      else if (page === 'activity') {
        params.set('eventType', eventType)
        result = await api(`/admin/control/login-activity?${params}`)
      } else if (page === 'sessions') result = await api(`/admin/control/sessions?${params}`)
      else if (page === 'notifications') {
        if (unreadOnly) params.set('unread', 'true')
        params.set('severity', notificationSeverity)
        result = await api(`/admin/control/notifications?${params}`)
      }
      else if (page === 'security') result = await api(`/admin/control/security?${params}`)
      else if (page === 'audit') result = await api(`/admin/control/audit-logs?${params}`)
      else if (page === 'settings') {
        result = await api('/admin/control/notification-preferences')
        setPreferences(result.preferences)
        setEmailConfigured(result.emailConfigured)
      }
      setData(result)
      if (result?.unreadCount !== undefined) setUnreadCount(result.unreadCount)
    } catch (reason) {
      requestError(reason)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => { load() }, 180)
    return () => clearTimeout(timer)
  }, [page, selectedUserId, dateParams, query, pageNumber, status, role, sortBy, sortOrder, eventType, unreadOnly, notificationSeverity])

  useEffect(() => {
    if (page !== 'notifications') return undefined
    const token = getAuthToken()
    if (!token) return undefined
    const controller = new AbortController()
    let active = true
    const stream = async () => {
      let lastEventId = ''
      while (active) {
        try {
          const response = await fetch(`${API_URL}/admin/control/notifications/stream`, {
            headers: {
              Authorization: `Bearer ${token}`,
              ...(lastEventId ? { 'Last-Event-ID': lastEventId } : {}),
            },
            signal: controller.signal,
          })
          if (response.status === 401) {
            window.dispatchEvent(new Event('helpora:unauthorized'))
            return
          }
          if (response.status === 403) {
            requestError(new Error('Your administrator account cannot access live notifications.'))
            return
          }
          if (!response.ok || !response.body) throw new Error('Live notification stream is unavailable.')
          setError('')
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          while (active) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const chunks = buffer.split('\n\n')
            buffer = chunks.pop() || ''
            for (const chunk of chunks) {
              const lines = chunk.split('\n')
              const idLine = lines.find((line) => line.startsWith('id: '))
              const dataLine = lines.find((line) => line.startsWith('data: '))
              if (idLine) lastEventId = idLine.slice(4)
              if (!dataLine) continue
              const notification = JSON.parse(dataLine.slice(6))
              setData((current) => current ? {
                ...current,
                notifications: [notification, ...(current.notifications || []).filter((item) => item._id !== notification._id)].slice(0, 20),
                unreadCount: current.unreadCount + (notification.readAt ? 0 : 1),
              } : current)
              setUnreadCount((current) => current + 1)
            }
          }
        } catch (reason) {
          if (!active || reason.name === 'AbortError') return
          requestError(reason)
        }
        if (active) await new Promise((resolve) => setTimeout(resolve, 5000))
      }
    }
    stream()
    return () => {
      active = false
      controller.abort()
    }
  }, [page])

  const changeUserStatus = async (target, nextStatus) => {
    if (!window.confirm(`${nextStatus === 'suspended' ? 'Suspend' : nextStatus === 'active' ? 'Restore' : 'Deactivate'} ${target.name}'s account? Existing sessions will be revoked when access is removed.`)) return
    try {
      await api(`/admin/control/users/${target._id}/status`, { method: 'PATCH', body: jsonBody({ status: nextStatus }) })
      setMessage(`${target.name}'s account is now ${nextStatus}.`)
      await load()
    } catch (reason) { requestError(reason) }
  }

  const revokeSession = async (session) => {
    if (!window.confirm(`Revoke this session for ${session.user?.name || 'this user'}?`)) return
    try {
      await api(`/admin/control/sessions/${session.id}`, { method: 'DELETE' })
      setMessage('Session revoked.')
      await load()
    } catch (reason) { requestError(reason) }
  }

  const markRead = async (notification) => {
    try {
      await api(`/notifications/${notification._id}/read`, { method: 'PATCH' })
      setData((current) => current ? {
        ...current,
        notifications: current.notifications.map((item) => item._id === notification._id ? { ...item, readAt: new Date().toISOString() } : item),
        unreadCount: Math.max(0, current.unreadCount - (notification.readAt ? 0 : 1)),
      } : current)
      setUnreadCount((current) => Math.max(0, current - (notification.readAt ? 0 : 1)))
    } catch (reason) { requestError(reason) }
  }

  const markAllRead = async () => {
    try {
      await api('/notifications/read-all', { method: 'PATCH' })
      setData((current) => current ? {
        ...current,
        notifications: current.notifications.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })),
        unreadCount: 0,
      } : current)
      setUnreadCount(0)
    } catch (reason) { requestError(reason) }
  }

  const savePreferences = async (event) => {
    event.preventDefault()
    try {
      const result = await api('/admin/control/notification-preferences', { method: 'PUT', body: jsonBody(preferences) })
      setPreferences(result.preferences)
      setEmailConfigured(result.emailConfigured)
      setMessage('Notification preferences saved.')
    } catch (reason) { requestError(reason) }
  }

  const canView = (['users'].includes(page) || page === 'user') ? can('users:read')
    : page === 'overview' ? can('analytics:read')
      : ['activity', 'sessions', 'notifications', 'security', 'audit', 'settings'].includes(page) ? can('audit:read')
        : false

  if (!canView) return <main className="container dashboard"><section className="control-panel"><h1>Access restricted</h1><p className="muted">Your administrator account does not have permission to view this section.</p><Link className="button button-outline" to="/admin">Return to admin dashboard</Link></section></main>

  const title = page === 'user' ? 'User details' : pageLinks.find(([key]) => key === page)?.[1] || 'Admin control center'
  const periodFilter = <DateFilter period={period} setPeriod={(value) => { setPeriod(value); setPageNumber(1) }} from={from} setFrom={setFrom} to={to} setTo={setTo} />

  return <main className="container dashboard admin-control">
    <header className="control-header">
      <div><p className="eyebrow">ADMIN CONTROL CENTER</p><h1>{title}</h1><p className="muted">Live records and protected operational controls.</p></div>
      <Link to="/admin/control/notifications" className="control-bell" aria-label={`Notifications, ${unreadCount} unread`}>Notifications <span>{unreadCount}</span></Link>
    </header>
    <div className="admin-shell control-shell">
      <nav className="admin-rail control-rail" aria-label="Admin control center">
        <p className="eyebrow">CONTROL CENTER</p>
        {pageLinks.map(([key, label, href]) => <Link className={page === key || (page === 'user' && key === 'users') ? 'is-current' : ''} key={key} to={href}>{label}{key === 'notifications' && unreadCount ? <span className="control-nav-count">{unreadCount}</span> : null}</Link>)}
        <Link to="/admin">Existing admin dashboard</Link>
      </nav>
      <div className="control-content">
        <Notice error>{error}</Notice><Notice>{message}</Notice>
        {loading && !data ? <Loading /> : null}
        {!loading && !data && !error ? <section className="control-panel"><p className="control-empty">No data is available.</p></section> : null}
        {page === 'overview' && data ? <>
          <div className="control-toolbar">{periodFilter}<span className="control-hint">Date range filters registrations and authentication events. Active sessions are current.</span></div>
          <div className="control-stat-grid">
            {[
              ['Total registered users', data.stats.totalRegisteredUsers],
              ['Currently active users', data.stats.currentlyActiveUsers],
              ['Successful login events', data.stats.successfulLoginEvents],
              ['New registrations', data.stats.newRegistrations],
              ['Failed login attempts', data.stats.failedLoginAttempts],
              ['Pending portfolio approvals', data.stats.pendingPortfolioApprovals],
              ['Suspended accounts', data.stats.suspendedAccounts],
            ].map(([label, count]) => <section className="control-stat" key={label}><span>{label}</span><strong>{count}</strong></section>)}
          </div>
          <section className="control-panel control-shortcuts"><div className="control-panel-heading"><h2>Monitoring shortcuts</h2></div><div className="control-shortcut-links">{pageLinks.slice(1).map(([, label, href]) => <Link key={href} to={href}>{label}<span aria-hidden="true">→</span></Link>)}</div></section>
        </> : null}
        {page === 'users' && data ? <>
          <div className="control-toolbar control-user-filters">
            <label>Search accounts<input type="search" value={query} placeholder="Name, email, or user ID" onChange={(event) => { setQuery(event.target.value); setPageNumber(1) }} /></label>
            <label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPageNumber(1) }}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option></select></label>
            <label>Role<select value={role} onChange={(event) => { setRole(event.target.value); setPageNumber(1) }}><option value="all">All users</option><option value="student">Students</option><option value="admin">Administrators</option></select></label>
            <label>Sort<select value={`${sortBy}-${sortOrder}`} onChange={(event) => { const [field, direction] = event.target.value.split('-'); setSortBy(field); setSortOrder(direction) }}><option value="createdAt-desc">Newest first</option><option value="createdAt-asc">Oldest first</option><option value="name-asc">Name A–Z</option><option value="name-desc">Name Z–A</option><option value="email-asc">Email A–Z</option></select></label>
          </div>
          <section className="control-panel"><div className="control-panel-heading"><h2>{data.total} matching accounts</h2></div>
            <div className="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Registered</th><th>Last login</th><th>Successful logins</th><th>Portfolio</th><th>Actions</th></tr></thead><tbody>
              {data.users.map((item) => <tr key={item._id}><td><strong>{item.name}</strong><small className="control-cell-sub">{item.email}</small><small className="control-cell-sub">{item._id}</small></td><td>{item.role}{item.isPlatformOwner ? ' · platform owner' : ''}</td><td><span className={`control-status control-status--${statusOf(item)}`}>{statusOf(item)}</span></td><td>{formatDate(item.createdAt)}</td><td>{formatDate(item.lastLogin)}</td><td>{item.totalLogins}</td><td>{item.portfolioStatus || '—'}{item.portfolioPublic ? ' · public' : ''}</td><td><div className="control-row-actions"><Link className="button button-outline small" to={`/admin/control/users/${item._id}`}>Details</Link>{item.isPlatformOwner ? null : <StatusActions user={item} onStatus={changeUserStatus} />}</div></td></tr>)}
              {!data.users.length ? <tr><td colSpan="8">No matching users.</td></tr> : null}
            </tbody></table></div><Pager page={data.page} pages={data.pages} onChange={setPageNumber} />
          </section>
        </> : null}
        {page === 'user' && data ? <>
          <div className="control-toolbar"><button className="button button-outline small" onClick={() => navigate('/admin/control/users')}>← Back to users</button></div>
          <section className="control-panel"><div className="control-panel-heading"><div><h2>{data.user.name}</h2><p className="muted">{data.user.email} · {data.user.role} · {data.user._id}</p></div><span className={`control-status control-status--${statusOf(data.user)}`}>{statusOf(data.user)}</span></div>
            <div className="control-detail-grid"><div><span>Registered</span><strong>{formatDate(data.user.createdAt)}</strong></div><div><span>Last successful login</span><strong>{formatDate(data.lastLogin)}</strong></div><div><span>Successful logins</span><strong>{data.totalLogins}</strong></div><div><span>Active sessions</span><strong>{data.activeSessions}</strong></div><div><span>Portfolio review</span><strong>{data.profile?.approvalStatus || 'Not started'}</strong></div><div><span>Public portfolio</span><strong>{data.profile?.isPublished ? 'Published' : 'Private'}</strong></div></div>
            {data.user.isPlatformOwner ? null : <StatusActions user={data.user} onStatus={changeUserStatus} />}
          </section>
          {data.profile ? <section className="control-panel"><div className="control-panel-heading"><h2>Student profile</h2></div><p>{data.profile.headline || 'No headline provided'}</p><p className="muted">{data.profile.about || 'No biography provided'}</p><p className="control-hint">Portfolio content is shown here as status and timestamps only.</p>
            <div className="table-wrap"><table><thead><tr><th>Portfolio content type</th><th>Items</th></tr></thead><tbody>{Object.entries(data.portfolioItems.reduce((totals, item) => ({ ...totals, [item.type]: (totals[item.type] || 0) + 1 }), {})).map(([type, count]) => <tr key={type}><td>{type}</td><td>{count}</td></tr>)}{!data.portfolioItems.length ? <tr><td colSpan="2">No portfolio items.</td></tr> : null}</tbody></table></div>
          </section> : null}
          <section className="control-panel"><div className="control-panel-heading"><h2>Recent authentication events</h2></div><div className="table-wrap"><table><thead><tr><th>Event</th><th>Result</th><th>Time</th><th>Device</th></tr></thead><tbody>{data.recentEvents.map((event) => <tr key={event._id}><td>{event.eventType}</td><td>{event.succeeded ? 'Success' : event.failureCode || 'Failed'}</td><td>{formatDate(event.createdAt)}</td><td>{event.browser} · {event.platform} · {event.device}</td></tr>)}{!data.recentEvents.length ? <tr><td colSpan="4">No authentication events recorded.</td></tr> : null}</tbody></table></div></section>
        </> : null}
        {page === 'activity' && data ? <>
          <div className="control-toolbar">{periodFilter}<label>Event type<select value={eventType} onChange={(event) => { setEventType(event.target.value); setPageNumber(1) }}><option value="all">All events</option>{['login_success', 'login_failure', 'logout', 'session_expired', 'password_reset_requested', 'password_reset', 'account_created', 'session_revoked'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label><label>Search<input type="search" value={query} placeholder="Name, masked identifier, or user ID" onChange={(event) => { setQuery(event.target.value); setPageNumber(1) }} /></label></div>
          <section className="control-panel"><div className="control-panel-heading"><h2>{data.total} authentication events</h2></div><div className="table-wrap"><table><thead><tr><th>User / identifier</th><th>User ID</th><th>Event</th><th>Result</th><th>Time</th><th>Device</th></tr></thead><tbody>{data.events.map((event) => <tr key={event._id}><td>{event.displayName || 'Unrecognized account'}<small className="control-cell-sub">{event.identifierLabel || '—'}</small></td><td>{event.userId || '—'}</td><td>{event.eventType.replaceAll('_', ' ')}</td><td><span className={`control-status control-status--${event.succeeded ? 'active' : 'suspended'}`}>{event.succeeded ? 'Success' : event.failureCode || 'Failed'}</span></td><td>{formatDate(event.createdAt)}</td><td>{event.browser} · {event.platform} · {event.device}</td></tr>)}{!data.events.length ? <tr><td colSpan="6">No authentication events in this period.</td></tr> : null}</tbody></table></div><Pager page={data.page} pages={data.pages} onChange={setPageNumber} /><p className="control-hint">Identifiers are masked; IP addresses, passwords, OTPs, tokens, and session secrets are not displayed.</p></section>
        </> : null}
        {page === 'sessions' && data ? <>
          <div className="control-toolbar"><label>Search sessions<input type="search" value={query} placeholder="Name or email" onChange={(event) => { setQuery(event.target.value); setPageNumber(1) }} /></label><span className="control-hint">{data.total} unexpired, non-revoked sessions.</span></div>
          <section className="control-panel"><div className="control-panel-heading"><h2>Active sessions</h2></div><div className="table-wrap"><table><thead><tr><th>User</th><th>Device</th><th>Last activity</th><th>Expires</th><th>Started</th><th>Action</th></tr></thead><tbody>{data.sessions.map((session) => <tr key={session.id}><td>{session.user?.name || 'Deleted account'}<small className="control-cell-sub">{session.user?.email || '—'}</small></td><td>{session.browser} · {session.platform} · {session.device}</td><td>{formatDate(session.lastActivityAt)}</td><td>{formatDate(session.expiresAt)}</td><td>{formatDate(session.createdAt)}</td><td><button className="button button-danger small" onClick={() => revokeSession(session)}>Revoke</button></td></tr>)}{!data.sessions.length ? <tr><td colSpan="6">No active sessions.</td></tr> : null}</tbody></table></div><Pager page={data.page} pages={data.pages} onChange={setPageNumber} /><p className="control-hint">Session identifiers and token material are never returned to the browser.</p></section>
        </> : null}
        {page === 'notifications' && data ? <>
          <div className="control-toolbar"><label>Search notifications<input type="search" value={query} placeholder="Title or message" onChange={(event) => { setQuery(event.target.value); setPageNumber(1) }} /></label><label>Severity<select value={notificationSeverity} onChange={(event) => { setNotificationSeverity(event.target.value); setPageNumber(1) }}><option value="all">All severities</option><option value="info">Info</option><option value="warning">Warning</option><option value="critical">Critical</option></select></label><label>Read status<select value={unreadOnly ? 'unread' : 'all'} onChange={(event) => { setUnreadOnly(event.target.value === 'unread'); setPageNumber(1) }}><option value="all">All notifications</option><option value="unread">Unread only</option></select></label><span className="control-hint">Unread: {data.unreadCount}</span><button className="button button-outline small" disabled={!data.unreadCount} onClick={markAllRead}>Mark all as read</button></div>
          <section className="control-notification-list">{data.notifications.map((notification) => <article className={`control-panel control-notification${notification.readAt ? ' is-read' : ''}`} key={notification._id}><div className="control-panel-heading"><div><span className={`control-status control-status--${notification.severity || 'info'}`}>{notification.severity || 'info'}</span><h2>{notification.title}</h2></div>{!notification.readAt ? <button className="button button-outline small" onClick={() => markRead(notification)}>Mark read</button> : <small>Read</small>}</div><p>{notification.message}</p><time>{formatDate(notification.createdAt)}</time>{notification.link ? <Link className="text-link" to={notification.link}>Open related page →</Link> : null}</article>)}{!data.notifications.length ? <section className="control-panel control-empty">No notifications yet.</section> : null}<Pager page={data.page} pages={data.pages} onChange={setPageNumber} /></section>
        </> : null}
        {page === 'security' && data ? <>
          <div className="control-toolbar">{periodFilter}</div>
          <div className="control-stat-grid control-stat-grid--compact"><section className="control-stat"><span>Failed login attempts</span><strong>{data.failedAttempts}</strong></section><section className="control-stat"><span>Repeated failed identifiers (5+)</span><strong>{data.repeatedFailedIdentifiers}</strong></section><section className="control-stat"><span>Active sessions</span><strong>{data.activeSessions}</strong></section></div>
          <section className="control-panel"><div className="control-panel-heading"><h2>Recent security events</h2></div><div className="table-wrap"><table><thead><tr><th>User / identifier</th><th>Event</th><th>Time</th><th>Device</th></tr></thead><tbody>{data.recentEvents.map((event) => <tr key={event._id}><td>{event.displayName || 'Unrecognized account'}<small className="control-cell-sub">{event.identifierLabel || '—'}</small></td><td>{event.eventType.replaceAll('_', ' ')}</td><td>{formatDate(event.createdAt)}</td><td>{event.browser} · {event.platform} · {event.device}</td></tr>)}{!data.recentEvents.length ? <tr><td colSpan="4">No recent security events.</td></tr> : null}</tbody></table></div></section>
          <section className="control-panel"><div className="control-panel-heading"><h2>Recent administrator actions</h2><Link to="/admin/control/audit">Full audit log →</Link></div><div className="control-audit-list">{data.recentAdminActions.map((entry, index) => <div key={`${entry.action}-${entry.createdAt}-${index}`}><strong>{entry.actor}</strong><span>{entry.action.replaceAll('_', ' ')}</span><time>{formatDate(entry.createdAt)}</time></div>)}{!data.recentAdminActions.length ? <p className="control-empty">No admin actions in this period.</p> : null}</div></section>
        </> : null}
        {page === 'audit' && data ? <>
          <div className="control-toolbar">{periodFilter}<label>Search actions<input type="search" value={query} placeholder="Filter action name" onChange={(event) => { setQuery(event.target.value); setPageNumber(1) }} /></label></div>
          <section className="control-panel"><div className="control-panel-heading"><h2>{data.total} audit entries</h2></div><div className="table-wrap"><table><thead><tr><th>Actor</th><th>Action</th><th>Target</th><th>Safe metadata</th><th>Time</th></tr></thead><tbody>{data.logs.map((log) => <tr key={log.id}><td>{log.actor}</td><td>{log.action.replaceAll('_', ' ')}</td><td>{log.targetId || '—'}</td><td><code>{JSON.stringify(log.details || {})}</code></td><td>{formatDate(log.createdAt)}</td></tr>)}{!data.logs.length ? <tr><td colSpan="5">No audit entries in this period.</td></tr> : null}</tbody></table></div><Pager page={data.page} pages={data.pages} onChange={setPageNumber} /><p className="control-hint">Audit history is read-only here. Raw IP addresses and authentication secrets are excluded.</p></section>
        </> : null}
        {page === 'settings' && data ? <>
          <section className="control-panel"><div className="control-panel-heading"><div><h2>Admin notification preferences</h2><p className="muted">Control login alert frequency for your administrator account.</p></div></div>
            <form className="control-settings-form" onSubmit={savePreferences}>
              <label>Login notifications<select value={preferences.loginFrequency} onChange={(event) => setPreferences((current) => ({ ...current, loginFrequency: event.target.value }))}><option value="off">Off</option><option value="suspicious">Suspicious activity only</option><option value="all">Every successful login</option></select></label>
              <label className="control-check"><input type="checkbox" checked={preferences.emailEnabled} disabled={!emailConfigured && !preferences.emailEnabled} onChange={(event) => setPreferences((current) => ({ ...current, emailEnabled: event.target.checked }))} />Send notifications by email</label>
              {!emailConfigured ? <p className="control-hint">Email is unavailable until SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, and CLIENT_URL are configured on the backend.</p> : null}
              <button className="button" type="submit">Save notification preferences</button>
            </form>
          </section>
          <section className="control-panel"><div className="control-panel-heading"><h2>Platform configuration</h2></div><p className="muted">The established platform configuration remains available in the existing admin dashboard.</p><Link to="/admin" className="button button-outline">Open platform settings</Link></section>
        </> : null}
      </div>
    </div>
  </main>
}
