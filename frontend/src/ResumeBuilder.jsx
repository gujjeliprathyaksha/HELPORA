import { useEffect, useMemo, useState } from 'react'
import { api, jsonBody } from './api.js'
import { Loading, Notice } from './components.jsx'

const sectionLabels = {
  profile: 'Profile',
  contact: 'Contact',
  education: 'Education',
  experience: 'Experience',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certificates',
  achievements: 'Achievements',
}

function itemHeading(item) {
  return item.title || item.role || item.name || item.degree || item.institution || item.organization || 'Portfolio entry'
}

function itemDetails(item) {
  return [
    item.organization,
    item.issuer,
    item.field,
    item.category,
    item.level,
    item.startDate && item.endDate ? `${item.startDate} – ${item.endDate}` : item.date || item.startDate || item.endDate,
    ...(Array.isArray(item.technologies) ? item.technologies : []),
    item.description,
    item.results,
  ].filter(Boolean)
}

function ResumePreview({ snapshot, onDownload }) {
  const visibleSections = (snapshot.sectionOrder || []).filter((section) => !snapshot.hiddenSections?.includes(section))
  return <article className={`resume-document resume-document--${snapshot.template || 'modern'}`}>
    <header className="resume-document__header">
      <div>
        <p className="eyebrow">STUDENT PORTFOLIO RESUME</p>
        <h2>{snapshot.profile?.name || 'Your name'}</h2>
        {snapshot.profile?.headline ? <p>{snapshot.profile.headline}</p> : null}
      </div>
      <button className="button button-outline small" type="button" onClick={onDownload}>Download PDF</button>
    </header>
    {snapshot.summary ? <section className="resume-document__summary"><h3>Summary</h3><p>{snapshot.summary}</p></section> : null}
    <div className="resume-document__sections">
      {visibleSections.map((section) => {
        if (section === 'profile') {
          const details = [
            snapshot.profile?.location,
            snapshot.profile?.college,
            snapshot.profile?.degree,
            snapshot.profile?.department,
            snapshot.profile?.graduationYear,
          ].filter(Boolean)
          return <section key={section}><h3>{sectionLabels[section]}</h3><p>{details.length ? details.join(' · ') : 'Add education and profile details in Profile Settings.'}</p></section>
        }
        if (section === 'contact') {
          const details = [snapshot.contact?.email, snapshot.contact?.phone].filter(Boolean)
          return <section key={section}><h3>{sectionLabels[section]}</h3><p>{details.length ? details.join(' · ') : 'Add contact information in Profile Settings.'}</p></section>
        }
        const entries = snapshot.sections?.[section] || []
        if (!entries.length) return null
        if (section === 'skills') {
          return <section key={section}><h3>{sectionLabels[section]}</h3><p>{entries.map((item) => [item.name, item.level].filter(Boolean).join(' — ')).filter(Boolean).join(' · ')}</p></section>
        }
        return <section key={section}>
          <h3>{sectionLabels[section]}</h3>
          <ul>{entries.map((entry, index) => <li key={`${section}-${index}`}>
            <strong>{itemHeading(entry)}</strong>
            {itemDetails(entry).length ? <p>{itemDetails(entry).join(' · ')}</p> : null}
          </li>)}</ul>
        </section>
      })}
    </div>
  </article>
}

export default function ResumeBuilder() {
  const [settings, setSettings] = useState(null)
  const [resume, setResume] = useState(null)
  const [versions, setVersions] = useState([])
  const [historicalSnapshot, setHistoricalSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api('/resume/builder')
      .then((result) => {
        setResume(result.resume)
        setSettings({
          ...result.settings,
          summary: result.settings.summary,
        })
        setVersions(result.versions || [])
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false))
  }, [])

  const preview = useMemo(() => {
    if (historicalSnapshot) return historicalSnapshot
    if (!resume || !settings) return null
    return {
      ...resume,
      ...settings,
      summary: settings.summary,
    }
  }, [historicalSnapshot, resume, settings])

  const updateSettings = (update) => {
    setHistoricalSnapshot(null)
    setSettings((current) => ({ ...current, ...update }))
  }

  const saveSettings = async () => {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await api('/resume/builder', { method: 'PUT', body: jsonBody(settings) })
      setSettings(result.settings)
      setNotice('Resume settings saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const saveVersion = async () => {
    setBusy(true); setError(''); setNotice('')
    try {
      const saved = await api('/resume/builder', { method: 'PUT', body: jsonBody(settings) })
      setSettings(saved.settings)
      const result = await api('/resume/builder/versions', { method: 'POST' })
      setHistoricalSnapshot(null)
      setResume(result.version.snapshot)
      const history = await api('/resume/builder/versions')
      setVersions(history.versions)
      setNotice(`Resume version ${result.version.versionNumber} saved.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const showVersion = async (versionId) => {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await api(`/resume/builder/versions/${versionId}`)
      setHistoricalSnapshot(result.version.snapshot)
      setNotice(`Viewing saved version ${result.version.versionNumber}.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const moveSection = (section, direction) => {
    const sectionOrder = [...settings.sectionOrder]
    const index = sectionOrder.indexOf(section)
    const target = index + direction
    if (index < 0 || target < 0 || target >= sectionOrder.length) return
    ;[sectionOrder[index], sectionOrder[target]] = [sectionOrder[target], sectionOrder[index]]
    updateSettings({ sectionOrder })
  }

  const downloadPdf = async () => {
    if (!preview) return
    setError('')
    try {
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const fontSize = preview.template === 'compact' ? 9 : 10
      let y = 20
      const write = (value, { size = fontSize, bold = false, color = '#173C42' } = {}) => {
        if (!value) return
        pdf.setFont('helvetica', bold ? 'bold' : 'normal')
        pdf.setFontSize(size)
        pdf.setTextColor(color)
        const rows = pdf.splitTextToSize(String(value), pageWidth - 36)
        const lineHeight = size * 0.48
        if (y + rows.length * lineHeight > pageHeight - 18) {
          pdf.addPage()
          y = 20
        }
        pdf.text(rows, 18, y)
        y += rows.length * lineHeight + 2
      }
      write(preview.profile?.name || 'Student Resume', { size: 22, bold: true, color: '#06464F' })
      write(preview.profile?.headline, { size: 12 })
      pdf.setDrawColor(127, 196, 190)
      pdf.line(18, y, pageWidth - 18, y)
      y += 7
      if (preview.summary) {
        write('SUMMARY', { size: 11, bold: true, color: '#087B80' })
        write(preview.summary)
      }
      for (const section of preview.sectionOrder || []) {
        if (preview.hiddenSections?.includes(section)) continue
        write(sectionLabels[section].toUpperCase(), { size: 11, bold: true, color: '#087B80' })
        if (section === 'profile') {
          write([
            preview.profile?.location,
            preview.profile?.college,
            preview.profile?.degree,
            preview.profile?.department,
            preview.profile?.graduationYear,
          ].filter(Boolean).join(' · '))
        } else if (section === 'contact') {
          write([preview.contact?.email, preview.contact?.phone].filter(Boolean).join(' · '))
        } else if (section === 'skills') {
          write((preview.sections?.skills || []).map((item) => [item.name, item.level].filter(Boolean).join(' — ')).filter(Boolean).join(' · '))
        } else {
          for (const item of preview.sections?.[section] || []) {
            write(itemHeading(item), { bold: true })
            write(itemDetails(item).join(' · '))
          }
        }
      }
      const filename = (preview.profile?.name || 'student-resume').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'student-resume'
      pdf.save(`${filename}-resume.pdf`)
    } catch (requestError) {
      setError(`Could not create the resume PDF: ${requestError.message}`)
    }
  }

  if (loading) return <Loading />
  if (!settings || !preview) return <p className="notice error" role="alert">{error || 'Resume builder data is unavailable.'}</p>

  return <section className="resume-builder-panel">
    <div className="card-heading">
      <div><p className="eyebrow">PROFILE-BACKED BUILDER</p><h2>Build your resume</h2><p className="muted small-text">Uses your saved profile and portfolio items. Builder data and saved versions are private to your account.</p></div>
      <label>Template<select value={settings.template} disabled={Boolean(historicalSnapshot)} onChange={(event) => updateSettings({ template: event.target.value })}><option value="modern">Modern</option><option value="classic">Classic</option><option value="compact">Compact</option></select></label>
    </div>
    {historicalSnapshot ? <div className="notice">Viewing a saved version. <button className="text-button" type="button" onClick={() => setHistoricalSnapshot(null)}>Return to current draft</button></div> : null}
    <div className="resume-builder-grid">
      <div className="resume-builder-editor">
        <label>Professional summary<textarea rows="6" maxLength="3000" disabled={Boolean(historicalSnapshot)} value={settings.summary} onChange={(event) => updateSettings({ summary: event.target.value })} /></label>
        <div className="resume-section-options"><strong>Sections and order</strong>{settings.sectionOrder.map((section, index) => <div className="resume-section-option" key={section}>
          <label className="check"><input type="checkbox" disabled={Boolean(historicalSnapshot) || section === 'profile'} checked={!settings.hiddenSections.includes(section)} onChange={(event) => updateSettings({ hiddenSections: event.target.checked ? settings.hiddenSections.filter((hidden) => hidden !== section) : [...settings.hiddenSections, section] })} />{sectionLabels[section]}</label>
          <div><button className="button button-outline small" type="button" aria-label={`Move ${sectionLabels[section]} up`} disabled={Boolean(historicalSnapshot) || index === 0} onClick={() => moveSection(section, -1)}>↑</button><button className="button button-outline small" type="button" aria-label={`Move ${sectionLabels[section]} down`} disabled={Boolean(historicalSnapshot) || index === settings.sectionOrder.length - 1} onClick={() => moveSection(section, 1)}>↓</button></div>
        </div>)}</div>
        <div className="actions"><button className="button button-outline" type="button" disabled={busy || Boolean(historicalSnapshot)} onClick={saveSettings}>{busy ? 'Saving…' : 'Save settings'}</button><button className="button" type="button" disabled={busy || Boolean(historicalSnapshot)} onClick={saveVersion}>{busy ? 'Saving…' : 'Save version'}</button></div>
        <div className="resume-version-history"><strong>Saved versions</strong>{versions.length ? versions.map((version) => <button className="resume-version-entry" type="button" key={version.id} disabled={busy} onClick={() => showVersion(version.id)}><span>Version {version.versionNumber}</span><small>{new Date(version.createdAt).toLocaleString()}</small></button>) : <p className="muted small-text">No versions saved yet.</p>}</div>
      </div>
      <div className="resume-builder-preview"><div className="card-heading"><h3>Live preview</h3><button className="button button-outline small" type="button" onClick={downloadPdf}>Download PDF</button></div><ResumePreview snapshot={preview} onDownload={downloadPdf} /></div>
    </div>
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
  </section>
}
