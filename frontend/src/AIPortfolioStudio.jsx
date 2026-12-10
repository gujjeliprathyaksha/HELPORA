import { useEffect, useMemo, useState } from 'react'
import { api, jsonBody } from './api.js'
import { Notice, SectionTitle } from './components.jsx'
import AIWriter from './AIWriter.jsx'
import './AIPortfolioStudio.css'

const tools = [
  {
    id: 'about',
    task: 'about',
    title: 'About me',
    description: 'Shape your background into a concise introduction.',
    target: 'profile.about',
    fields: [
      ['background', 'Your background', 'Where are you studying, and what are you focused on?'],
      ['interests', 'Interests', 'What topics or work are you interested in?'],
      ['skills', 'Relevant skills', 'Add only skills you can support with real examples.'],
      ['goals', 'Next step', 'What kind of opportunity are you looking for?'],
    ],
  },
  {
    id: 'headline',
    task: 'professional-headline',
    title: 'Professional headline',
    description: 'Create a clear, specific headline for your profile.',
    target: 'profile.headline',
    fields: [
      ['role', 'Target role', 'e.g. Frontend developer intern'],
      ['study', 'Study or discipline', 'Your degree, course, or area of study'],
      ['skills', 'Relevant skills', 'A short list of demonstrated strengths'],
      ['experience', 'Relevant experience', 'Projects, internships, or practical work'],
    ],
  },
  {
    id: 'project',
    task: 'project-description',
    title: 'Project description',
    description: 'Explain a project’s purpose, approach, and outcome.',
    target: 'project.description',
    fields: [
      ['title', 'Project title', 'Name this project'],
      ['category', 'Category', 'Web, mobile, data, AI, or another category'],
      ['problem', 'Problem', 'What need or problem did it address?'],
      ['solution', 'Solution', 'What did you build or contribute?'],
      ['technologies', 'Technologies', 'Comma-separated technologies you actually used'],
      ['results', 'Outcome', 'What can you verify about the result?'],
    ],
  },
  {
    id: 'resume',
    task: 'resume-summary',
    title: 'Resume summary',
    description: 'Draft a factual summary tailored to your next role.',
    target: 'resume.summary',
    fields: [
      ['role', 'Target role', 'The position or field you are targeting'],
      ['experience', 'Relevant experience', 'Projects, internships, or work you have completed'],
      ['skills', 'Relevant skills', 'Skills that match the role'],
      ['achievements', 'Evidence and achievements', 'Specific outcomes; avoid unsupported metrics'],
    ],
  },
  {
    id: 'skills',
    task: 'skills-summary',
    title: 'Skills summary',
    description: 'Summarize your skills without overstating proficiency.',
    target: 'profile.about',
    fields: [
      ['skills', 'Skills and proficiency', 'Include honest proficiency levels'],
      ['examples', 'Evidence', 'Projects or work that demonstrate these skills'],
      ['role', 'Target role', 'Where you want to apply these skills'],
    ],
  },
  {
    id: 'career',
    task: 'career-description',
    title: 'Career description',
    description: 'Describe your direction and the work you want to pursue.',
    target: 'profile.careerObjective',
    fields: [
      ['direction', 'Career direction', 'The field or role you are working toward'],
      ['education', 'Education', 'Relevant study or training'],
      ['experience', 'Experience', 'Projects, internships, or work completed'],
      ['strengths', 'Strengths', 'Specific capabilities you can demonstrate'],
      ['goals', 'Career goals', 'The kind of contribution or opportunity you seek'],
    ],
  },
]

const projectPayloadFields = [
  'title', 'description', 'problem', 'solution', 'architecture', 'architectureNodes',
  'architectureEdges', 'results', 'category', 'technologies', 'url', 'repositoryUrl',
]

function getDestinations(toolId) {
  if (toolId === 'headline') return [['profile.headline', 'Professional headline']]
  if (toolId === 'project') return [['project.description', 'Project description']]
  if (toolId === 'resume') return [['resume.summary', 'Resume summary']]
  if (toolId === 'career') return [
    ['profile.careerObjective', 'Career objective'],
    ['profile.about', 'About section'],
  ]
  if (toolId === 'skills') return [
    ['profile.about', 'About section'],
    ['resume.summary', 'Resume summary'],
  ]
  return [['profile.about', 'About section']]
}

export default function AIPortfolioStudio() {
  const [selectedTool, setSelectedTool] = useState('about')
  const [values, setValues] = useState({})
  const [revision, setRevision] = useState(0)
  const [draft, setDraft] = useState('')
  const [destination, setDestination] = useState('profile.about')
  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState('')
  const [profile, setProfile] = useState(null)
  const [resumeSettings, setResumeSettings] = useState(null)
  const [usage, setUsage] = useState(null)
  const [providerConfigured, setProviderConfigured] = useState(null)
  const [loadErrors, setLoadErrors] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    const requests = Promise.allSettled([
      api('/ai/status'),
      api('/profile'),
      api('/items/project'),
      api('/resume/builder'),
    ])
    requests.then((results) => {
      if (!active) return
      const failures = []
      const [statusResult, profileResult, projectsResult, resumeResult] = results
      if (statusResult.status === 'fulfilled') {
        setProviderConfigured(statusResult.value.configured)
        setUsage(statusResult.value.usage)
      } else {
        failures.push(`AI status: ${statusResult.reason.message}`)
      }
      if (profileResult.status === 'fulfilled') setProfile(profileResult.value.profile)
      else failures.push(`Profile: ${profileResult.reason.message}`)
      if (projectsResult.status === 'fulfilled') setProjects(projectsResult.value.items || [])
      else failures.push(`Projects: ${projectsResult.reason.message}`)
      if (resumeResult.status === 'fulfilled') setResumeSettings(resumeResult.value.settings)
      else failures.push(`Resume builder: ${resumeResult.reason.message}`)
      setLoadErrors(failures)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const tool = tools.find((entry) => entry.id === selectedTool) || tools[0]
  const destinations = useMemo(() => getDestinations(selectedTool), [selectedTool])
  const requiredFieldsReady = selectedTool !== 'project' || Boolean(values.title?.trim())
  const hasContext = Object.values(values).some((value) => typeof value === 'string' && value.trim())
  const canGenerate = providerConfigured === true && !loading && requiredFieldsReady && hasContext
  const canSave = Boolean(draft.trim())
    && !saving
    && (destination.startsWith('profile.') ? Boolean(profile)
      : destination === 'resume.summary' ? Boolean(resumeSettings)
        : destination === 'project.description' ? Boolean(values.title?.trim()) : false)

  const changeTool = (nextTool) => {
    const next = tools.find((entry) => entry.id === nextTool)
    setSelectedTool(nextTool)
    setValues({})
    setDraft('')
    setProjectId('')
    setDestination(next?.target || 'profile.about')
    setRevision((value) => value + 1)
    setError('')
    setNotice('')
  }

  const updateValue = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setDraft('')
    setRevision((current) => current + 1)
    setError('')
    setNotice('')
  }

  const selectProject = (id) => {
    setProjectId(id)
    const project = projects.find((entry) => entry.id === id)
    if (project) {
      setValues({
        title: project.title || '',
        category: project.category || '',
        problem: project.problem || '',
        solution: project.solution || '',
        technologies: Array.isArray(project.technologies) ? project.technologies.join(', ') : '',
        results: project.results || '',
      })
    } else {
      setValues({})
    }
    setDraft('')
    setRevision((current) => current + 1)
  }

  const saveDraft = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (destination.startsWith('profile.')) {
        const key = destination.slice('profile.'.length)
        await api('/profile', { method: 'PATCH', body: jsonBody({ [key]: draft }) })
        setProfile((current) => ({ ...current, [key]: draft }))
      } else if (destination === 'resume.summary') {
        const result = await api('/resume/builder', {
          method: 'PUT',
          body: jsonBody({ ...resumeSettings, summary: draft }),
        })
        setResumeSettings(result.settings)
      } else if (destination === 'project.description') {
        const existing = projects.find((entry) => entry.id === projectId)
        const payload = existing
          ? Object.fromEntries(projectPayloadFields
            .filter((field) => existing[field] !== undefined)
            .map((field) => [field, existing[field]]))
          : {}
        payload.title = values.title.trim()
        payload.description = draft
        payload.category = values.category || ''
        payload.problem = values.problem || ''
        payload.solution = values.solution || ''
        payload.results = values.results || ''
        payload.technologies = (values.technologies || '').split(',').map((entry) => entry.trim()).filter(Boolean)
        const result = await api(`/items/project${existing ? `/${existing.id}` : ''}`, {
          method: existing ? 'PATCH' : 'POST',
          body: jsonBody({ payload, isPublic: existing ? existing.isPublic : false }),
        })
        const refreshed = await api('/items/project')
        setProjects(refreshed.items || [])
        if (!existing && result.item?.id) setProjectId(result.item.id)
      }
      setNotice('Draft saved to your selected portfolio destination.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="container dashboard ai-studio-page">
      <SectionTitle
        eyebrow="AI PORTFOLIO STUDIO"
        title="Create a stronger portfolio draft"
        description="Choose one focused writing tool, review its draft, then decide whether to save it to your portfolio."
      />
      {usage ? <p className="ai-studio-usage">Daily AI requests: <strong>{usage.remaining} of {usage.limit} remaining</strong></p> : null}
      {providerConfigured === false ? <Notice error>AI writing is unavailable because the server has no Gemini API key configured. Ask the administrator to configure it in the backend environment.</Notice> : null}
      {providerConfigured === true ? <Notice>Provider key is configured; availability is checked when you generate a draft.</Notice> : null}
      {loadErrors.map((message) => <Notice key={message} error>{message}</Notice>)}
      <section className="ai-studio-tool-picker" aria-label="Choose a writing tool">
        {tools.map((entry) => <button
          className={`ai-studio-tool${selectedTool === entry.id ? ' is-selected' : ''}`}
          key={entry.id}
          type="button"
          aria-pressed={selectedTool === entry.id}
          onClick={() => changeTool(entry.id)}
        >
          <span>{entry.title}</span><small>{entry.description}</small>
        </button>)}
      </section>
      <section className="ai-studio-workspace">
        <div className="ai-studio-editor">
          <div className="ai-studio-section-heading"><div><p className="eyebrow">SELECTED TOOL</p><h2>{tool.title}</h2></div></div>
          {selectedTool === 'project' ? <label className="ai-studio-field">Project to update
            <select value={projectId} onChange={(event) => selectProject(event.target.value)}>
              <option value="">Create a new private project</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select>
          </label> : null}
          <div className="ai-studio-context">
            {tool.fields.map(([key, label, placeholder]) => <label className="ai-studio-field" key={key}>
              {label}
              <textarea rows={key === 'title' ? 2 : 3} maxLength={key === 'title' ? 200 : 800} required={selectedTool === 'project' && key === 'title'} value={values[key] || ''} placeholder={placeholder} onChange={(event) => updateValue(key, event.target.value)} />
            </label>)}
          </div>
          {selectedTool === 'project' && !values.title?.trim() ? <p className="ai-studio-help">Enter a project title before generating or saving.</p> : null}
          {!hasContext ? <p className="ai-studio-help">Add relevant information before generating a draft.</p> : null}
          <AIWriter
            key={`${selectedTool}-${revision}`}
            task={tool.task}
            context={values}
            onAccept={(value) => { setDraft(value); setError(''); setNotice('') }}
            onUsage={setUsage}
            disabled={!canGenerate}
            label={`Generate ${tool.title.toLowerCase()}`}
          />
        </div>
        <div className="ai-studio-review">
          <p className="eyebrow">REVIEW BEFORE SAVING</p>
          <h2>Your draft</h2>
          <label className="ai-studio-field">Edit generated text
            <textarea rows={12} maxLength={12000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Generate a draft, then accept it here to edit and save." />
          </label>
          <label className="ai-studio-field">Save destination
            <select value={destination} onChange={(event) => setDestination(event.target.value)}>
              {destinations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {destination === 'project.description' ? <p className="ai-studio-help">{projectId ? 'Saving updates only the selected project description.' : 'Saving creates a new private project; it will not be published automatically.'}</p> : null}
          <div className="ai-studio-actions">
            <button className="button" type="button" disabled={!canSave} onClick={saveDraft}>{saving ? 'Saving…' : 'Save approved draft'}</button>
            <button className="button button-outline" type="button" disabled={!draft} onClick={() => { setDraft(''); setNotice(''); setError('') }}>Clear draft</button>
          </div>
          <Notice>{notice}</Notice><Notice error>{error}</Notice>
        </div>
      </section>
      {loading ? <p className="ai-studio-help" role="status">Loading your profile, projects, and provider status…</p> : null}
    </main>
  )
}
