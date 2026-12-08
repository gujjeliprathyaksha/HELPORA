import { useCallback, useEffect, useState } from 'react'
import { api, jsonBody } from './api.js'
import { Loading, Notice, SectionEmblem, SectionTitle } from './components.jsx'

const statuses = [
  ['new', 'New'],
  ['reviewed', 'Reviewed'],
  ['contacted', 'Contacted'],
  ['interview', 'Interview'],
  ['in_progress', 'In progress'],
  ['completed', 'Completed'],
  ['archived', 'Archived'],
]

export function ContactCRMPage() {
  const [messages, setMessages] = useState([])
  const [selected, setSelected] = useState(null)
  const [filters, setFilters] = useState({ q: '', status: 'all', priority: 'all', sortBy: 'createdAt', sortOrder: 'desc' })
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, pages: 0 })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const query = new URLSearchParams({ ...filters, page: String(page), limit: '20' })
    try {
      const result = await api(`/crm/messages?${query}`)
      setMessages(result.messages)
      setPagination(result.pagination)
      setSelected((current) => current ? result.messages.find((item) => item._id === current._id) || null : null)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [filters, page])

  useEffect(() => { load() }, [load])

  const updateMessage = async (updates) => {
    if (!selected) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await api(`/crm/messages/${selected._id}`, {
        method: 'PATCH',
        body: jsonBody(updates),
      })
      setSelected(result.message)
      setMessages((current) => current.map((item) => item._id === result.message._id ? result.message : item))
      setNotice('Contact record saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const changeFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }

  return <main className="container dashboard contact-crm">
    <SectionTitle eyebrow="RELATIONSHIP MANAGEMENT" title="Contact CRM" description="Review inbound portfolio messages, track follow-ups, and keep private notes in your owner-only workspace." />
    <div className="crm-toolbar">
      <label>Search contacts<input type="search" value={filters.q} onChange={(event) => changeFilter('q', event.target.value)} placeholder="Name, email, or message" /></label>
      <label>Status<select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}><option value="all">All statuses</option>{statuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label>Priority<select value={filters.priority} onChange={(event) => changeFilter('priority', event.target.value)}><option value="all">All priorities</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
      <label>Sort<select value={`${filters.sortBy}-${filters.sortOrder}`} onChange={(event) => { const [sortBy, sortOrder] = event.target.value.split('-'); setFilters((current) => ({ ...current, sortBy, sortOrder })); setPage(1) }}><option value="createdAt-desc">Newest first</option><option value="createdAt-asc">Oldest first</option><option value="priority-desc">Priority first</option><option value="followUpAt-asc">Follow-up date</option></select></label>
    </div>
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    {loading ? <Loading /> : messages.length ? <div className="crm-layout">
      <section className="crm-list" aria-label="Contact messages">
        <div className="crm-list-heading"><span>{pagination.total} messages</span><button className="button button-outline small" type="button" onClick={load}>Refresh</button></div>
        {messages.map((message) => <button type="button" className={`crm-message-row ${selected?._id === message._id ? 'selected' : ''}`} key={message._id} onClick={() => setSelected(message)}>
          <span className="crm-message-avatar">{message.senderName.slice(0, 1).toUpperCase()}</span>
          <span className="crm-message-main"><strong>{message.senderName}</strong><small>{message.senderEmail}</small><span>{message.message}</span><time>{new Date(message.createdAt).toLocaleString()}</time></span>
          <span className={`crm-priority priority-${message.priority}`}>{message.priority}</span>
        </button>)}
        <div className="table-pagination"><span>Page {page} of {Math.max(1, pagination.pages)}</span><div><button className="button button-outline small" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><button className="button button-outline small" disabled={page >= pagination.pages} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
      </section>
      {selected ? <aside className="crm-detail">
        <div className="card-heading"><div><p className="eyebrow"><SectionEmblem name="contact" />CONTACT RECORD</p><h2>{selected.senderName}</h2><a href={`mailto:${selected.senderEmail}`} className="text-link">{selected.senderEmail}</a></div><span className={`crm-priority priority-${selected.priority}`}>{selected.priority}</span></div>
        <p className="crm-message-body">{selected.message}</p><small className="muted">Received {new Date(selected.createdAt).toLocaleString()}</small>
        <label>Status<select disabled={saving} value={selected.status} onChange={(event) => updateMessage({ status: event.target.value })}>{statuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label>Priority<select disabled={saving} value={selected.priority} onChange={(event) => updateMessage({ priority: event.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <label>Follow-up date<input disabled={saving} type="date" value={selected.followUpAt ? new Date(selected.followUpAt).toISOString().slice(0, 10) : ''} onChange={(event) => updateMessage({ followUpAt: event.target.value ? new Date(`${event.target.value}T12:00:00`).toISOString() : null })} /></label>
        <label>Private notes<textarea rows="4" maxLength="5000" value={selected.privateNotes || ''} onChange={(event) => setSelected((current) => ({ ...current, privateNotes: event.target.value }))} /></label>
        <button className="button" disabled={saving} onClick={() => updateMessage({ privateNotes: selected.privateNotes || '' })}>{saving ? 'Saving…' : 'Save private notes'}</button>
        <section className="crm-history"><h3>Contact history</h3>{selected.statusHistory?.map((entry, index) => <div key={`${entry.status}-${entry.changedAt}-${index}`}><span className="status-pill">{statuses.find(([value]) => value === entry.status)?.[1] || entry.status}</span><time>{new Date(entry.changedAt).toLocaleString()}</time></div>)}{selected.activityHistory?.map((entry, index) => <p key={`${entry.action}-${entry.createdAt}-${index}`}>{entry.details}<time>{new Date(entry.createdAt).toLocaleString()}</time></p>)}</section>
      </aside> : null}
    </div> : <section className="crm-empty"><SectionEmblem name="contact" /><h2>No contact messages yet</h2><p>Public contact forms from your approved portfolio will arrive here. Your message records and private notes are visible only to you.</p></section>}
  </main>
}
