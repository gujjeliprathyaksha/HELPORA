import { useEffect, useState } from 'react'
import { api, jsonBody } from './api.js'
import { Loading, Notice, SectionTitle } from './components.jsx'

const blankQuestion = () => ({ prompt: '', options: ['', ''], correctOption: 0, skill: '' })
const blankAssessment = () => ({
  title: '',
  description: '',
  durationMinutes: 30,
  passingScore: 60,
  assignToAll: true,
  assignedStudentIds: '',
  isActive: false,
  questions: [blankQuestion()],
})

function StudentAssessments() {
  const [items, setItems] = useState([])
  const [history, setHistory] = useState([])
  const [attempt, setAttempt] = useState(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = async () => {
    const [available, attempts] = await Promise.all([
      api('/intelligence/assessments'),
      api('/intelligence/assessments/attempts/mine'),
    ])
    setItems(available.items)
    setHistory(attempts.items)
  }

  useEffect(() => {
    refresh().catch((requestError) => setError(requestError.message)).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return undefined
    const timer = window.setInterval(async () => {
      setNow(Date.now())
      if (Date.now() < new Date(attempt.deadlineAt).getTime()) return
      window.clearInterval(timer)
      try {
        const result = await api(`/intelligence/assessments/attempts/${attempt.id}`)
        setAttempt(result.attempt)
        await refresh()
      } catch (requestError) {
        setError(requestError.message)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [attempt?.id, attempt?.status])

  const remainingSeconds = attempt?.status === 'in_progress'
    ? Math.max(0, Math.ceil((new Date(attempt.deadlineAt).getTime() - now) / 1000))
    : 0
  const currentQuestion = attempt?.questions[questionIndex]
  const selectedOption = currentQuestion
    ? attempt.answers.find((answer) => answer.questionId === currentQuestion.id)?.selectedOption
    : null
  const formattedTime = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`

  const openAttempt = async (item) => {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = item.latestAttempt?.status === 'in_progress'
        ? await api(`/intelligence/assessments/attempts/${item.latestAttempt.id}`)
        : await api(`/intelligence/assessments/${item.id}/start`, { method: 'POST' }).then((response) => ({ attempt: response.attempt }))
      setAttempt(result.attempt)
      setQuestionIndex(0)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const answer = async (optionIndex) => {
    if (!currentQuestion || !attempt || attempt.status !== 'in_progress') return
    setBusy(true); setError('')
    try {
      const result = await api(`/intelligence/assessments/attempts/${attempt.id}/answer`, {
        method: 'PATCH',
        body: jsonBody({ questionId: currentQuestion.id, selectedOption: optionIndex }),
      })
      setAttempt(result.attempt)
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.message.includes('Time expired')) {
        const refreshed = await api(`/intelligence/assessments/attempts/${attempt.id}`).catch(() => null)
        if (refreshed) setAttempt(refreshed.attempt)
      }
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!attempt || attempt.status !== 'in_progress') return
    if (!window.confirm('Submit this assessment now? Unanswered questions will be scored as incorrect.')) return
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await api(`/intelligence/assessments/attempts/${attempt.id}/submit`, { method: 'POST' })
      setAttempt(result.attempt)
      await refresh()
      setNotice('Assessment submitted and scored.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const closeAttempt = () => {
    setAttempt(null)
    refresh().catch((requestError) => setError(requestError.message))
  }

  if (loading) return <Loading />

  return <main className="container dashboard assessment-page">
    <SectionTitle eyebrow="SKILL DEVELOPMENT" title="Assessments" description="Take timed assessments, save answers as you go, and review your skill-wise results." />
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    {attempt ? <section className="assessment-panel">
      <div className="card-heading"><div><p className="eyebrow">{attempt.status === 'submitted' ? 'ASSESSMENT RESULT' : 'TIMED ASSESSMENT'}</p><h2>{attempt.title}</h2></div><div className={attempt.status === 'submitted' ? 'status-pill live' : 'assessment-clock'}>{attempt.status === 'submitted' ? `Score ${attempt.score}%` : `Time ${formattedTime}`}</div></div>
      {attempt.status === 'submitted'
        ? <><div className={`assessment-result ${attempt.passed ? 'assessment-result--pass' : 'assessment-result--fail'}`}><strong>{attempt.passed ? 'Passed' : 'Not passed'}</strong><span>{attempt.correctCount} of {attempt.totalQuestions} correct · {attempt.score}%</span></div>{attempt.skillScores?.length ? <div className="assessment-skill-results"><h3>Skill-wise performance</h3>{attempt.skillScores.map((skill) => <p key={skill.skill}><strong>{skill.skill}</strong><span>{skill.correct}/{skill.total} · {skill.score}%</span></p>)}</div> : null}<button className="button button-outline" type="button" onClick={closeAttempt}>Back to assessments</button></>
        : currentQuestion ? <><div className="assessment-question-nav">{attempt.questions.map((question, index) => <button key={question.id} type="button" className={index === questionIndex ? 'is-current' : attempt.answers.some((answerItem) => answerItem.questionId === question.id) ? 'is-answered' : ''} onClick={() => setQuestionIndex(index)} aria-label={`Question ${index + 1}`}>{index + 1}</button>)}</div><article className="assessment-question"><p className="eyebrow">QUESTION {questionIndex + 1} OF {attempt.questions.length}{currentQuestion.skill ? ` · ${currentQuestion.skill}` : ''}</p><h3>{currentQuestion.prompt}</h3><div className="assessment-options">{currentQuestion.options.map((option, index) => <label className={selectedOption === index ? 'assessment-option is-selected' : 'assessment-option'} key={`${currentQuestion.id}-${index}`}><input type="radio" name={`answer-${currentQuestion.id}`} checked={selectedOption === index} disabled={busy || attempt.status !== 'in_progress'} onChange={() => answer(index)} /><span>{option}</span></label>)}</div></article><div className="assessment-controls"><button className="button button-outline" type="button" disabled={questionIndex === 0} onClick={() => setQuestionIndex((index) => index - 1)}>Previous</button><span>Question {questionIndex + 1} of {attempt.questions.length}</span>{questionIndex < attempt.questions.length - 1 ? <button className="button button-outline" type="button" onClick={() => setQuestionIndex((index) => index + 1)}>Next</button> : <button className="button" type="button" disabled={busy} onClick={submit}>Submit assessment</button>}</div></>
        : null}
    </section> : <>
      <section className="assessment-panel"><div className="card-heading"><div><p className="eyebrow">AVAILABLE</p><h2>Assigned assessments</h2></div></div>
        {items.length ? <div className="assessment-list">{items.map((item) => <article className="assessment-list-item" key={item.id}><div><h3>{item.title}</h3><p className="muted">{item.description || 'Skills assessment'} · {item.questionCount} questions · {item.durationMinutes} minutes · Pass {item.passingScore}%</p>{item.latestAttempt?.status === 'submitted' ? <p className="assessment-last-result">Latest result: {item.latestAttempt.score}% · {item.latestAttempt.passed ? 'Passed' : 'Not passed'}</p> : item.latestAttempt ? <p className="assessment-last-result">Attempt in progress</p> : null}</div><button className="button small" type="button" disabled={busy} onClick={() => openAttempt(item)}>{item.latestAttempt?.status === 'in_progress' ? 'Resume' : item.latestAttempt?.status === 'submitted' ? 'Start another attempt' : 'Start assessment'}</button></article>)}</div> : <p className="muted">No assessments are currently assigned.</p>}
      </section>
      <section className="assessment-panel"><div className="card-heading"><div><p className="eyebrow">HISTORY</p><h2>Assessment attempts</h2></div></div>
        {history.length ? <div className="assessment-history">{history.map((entry) => <article key={entry.id}><div><strong>{entry.title}</strong><small>{new Date(entry.startedAt).toLocaleString()}</small></div><span className={entry.status === 'submitted' ? 'status-pill live' : 'status-pill'}>{entry.status === 'submitted' ? `${entry.score}%` : 'In progress'}</span><button className="button button-outline small" type="button" disabled={busy} onClick={async () => { try { const result = await api(`/intelligence/assessments/attempts/${entry.id}`); setAttempt(result.attempt); setQuestionIndex(0) } catch (requestError) { setError(requestError.message) } }}>View</button></article>)}</div> : <p className="muted">Completed and in-progress attempts will appear here.</p>}
      </section>
    </>}
  </main>
}

function AdminAssessments() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(blankAssessment)
  const [editingId, setEditingId] = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = () => api('/intelligence/admin/assessments').then((response) => setItems(response.items))
  useEffect(() => {
    refresh().catch((requestError) => setError(requestError.message)).finally(() => setLoading(false))
  }, [])

  const updateQuestion = (index, key, value) => setForm((current) => ({
    ...current,
    questions: current.questions.map((question, questionIndex) => questionIndex === index ? { ...question, [key]: value } : question),
  }))

  const updateOption = (questionIndex, optionIndex, value) => setForm((current) => ({
    ...current,
    questions: current.questions.map((question, index) => index === questionIndex
      ? { ...question, options: question.options.map((option, optionPosition) => optionPosition === optionIndex ? value : option) }
      : question),
  }))

  const edit = (assessment) => {
    setEditingId(assessment.id)
    setResults(null)
    setForm({
      title: assessment.title,
      description: assessment.description || '',
      durationMinutes: assessment.durationMinutes,
      passingScore: assessment.passingScore,
      assignToAll: assessment.assignToAll,
      assignedStudentIds: assessment.assignedStudentIds.map(String).join('\n'),
      isActive: assessment.isActive,
      questions: assessment.questions.map((question) => ({
        prompt: question.prompt,
        options: [...question.options],
        correctOption: question.correctOption,
        skill: question.skill || '',
      })),
    })
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    const payload = {
      ...form,
      durationMinutes: Number(form.durationMinutes),
      passingScore: Number(form.passingScore),
      assignedStudentIds: form.assignToAll ? [] : form.assignedStudentIds.split(/[\s,]+/).filter(Boolean),
      questions: form.questions.map((question) => ({
        ...question,
        correctOption: Number(question.correctOption),
        options: question.options.map((option) => option.trim()).filter(Boolean),
      })),
    }
    try {
      await api(editingId ? `/intelligence/admin/assessments/${editingId}` : '/intelligence/admin/assessments', {
        method: editingId ? 'PUT' : 'POST',
        body: jsonBody(payload),
      })
      setForm(blankAssessment())
      setEditingId('')
      setNotice('Assessment saved.')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const showResults = async (id) => {
    setBusy(true); setError('')
    try {
      const result = await api(`/intelligence/admin/assessments/${id}/results`)
      setResults(result)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Loading />
  return <main className="container dashboard assessment-page">
    <SectionTitle eyebrow="ADMINISTRATION" title="Skill assessments" description="Author and assign assessments, manage publication, and review server-scored results." />
    <Notice>{notice}</Notice><Notice error>{error}</Notice>
    <section className="assessment-panel">
      <div className="card-heading"><div><p className="eyebrow">{editingId ? 'EDIT ASSESSMENT' : 'ASSESSMENT AUTHORING'}</p><h2>{editingId ? 'Update assessment' : 'Create assessment'}</h2></div>{editingId ? <button className="button button-outline small" type="button" onClick={() => { setEditingId(''); setForm(blankAssessment()) }}>Cancel edit</button> : null}</div>
      <form className="assessment-editor" onSubmit={save}>
        <div className="form-grid"><label>Title<input required maxLength="180" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label>Duration (minutes)<input required type="number" min="1" max="240" value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })} /></label><label>Passing score (%)<input required type="number" min="0" max="100" value={form.passingScore} onChange={(event) => setForm({ ...form, passingScore: event.target.value })} /></label><label>Description<textarea rows="2" maxLength="4000" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label></div>
        <label className="check"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />Publish and make available to assigned students</label>
        <label className="check"><input type="checkbox" checked={form.assignToAll} onChange={(event) => setForm({ ...form, assignToAll: event.target.checked })} />Assign to all active students</label>
        {!form.assignToAll ? <label>Active student account IDs (one per line)<textarea required rows="3" value={form.assignedStudentIds} onChange={(event) => setForm({ ...form, assignedStudentIds: event.target.value })} /><small>Use student account IDs from the admin directory. Invalid or inactive IDs are rejected.</small></label> : null}
        <div className="assessment-editor-questions"><div className="card-heading"><h3>Questions ({form.questions.length})</h3><button className="button button-outline small" type="button" disabled={form.questions.length >= 100} onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}>Add question</button></div>
          {form.questions.map((question, questionIndex) => <fieldset className="assessment-question-editor" key={questionIndex}><legend>Question {questionIndex + 1}</legend><label>Prompt<textarea required rows="2" maxLength="1200" value={question.prompt} onChange={(event) => updateQuestion(questionIndex, 'prompt', event.target.value)} /></label><label>Skill category<input maxLength="120" value={question.skill} onChange={(event) => updateQuestion(questionIndex, 'skill', event.target.value)} /></label><div className="assessment-option-editor">{question.options.map((option, optionIndex) => <label key={optionIndex}>Option {optionIndex + 1}<input required maxLength="300" value={option} onChange={(event) => updateOption(questionIndex, optionIndex, event.target.value)} /><span><input type="radio" name={`correct-${questionIndex}`} checked={Number(question.correctOption) === optionIndex} onChange={() => updateQuestion(questionIndex, 'correctOption', optionIndex)} /> Correct answer</span></label>)}</div><div className="actions">{question.options.length < 6 ? <button className="button button-outline small" type="button" onClick={() => updateQuestion(questionIndex, 'options', [...question.options, ''])}>Add option</button> : null}{question.options.length > 2 ? <button className="button button-outline small" type="button" onClick={() => { const options = question.options.filter((_, optionIndex) => optionIndex !== question.options.length - 1); updateQuestion(questionIndex, 'options', options); if (Number(question.correctOption) >= options.length) updateQuestion(questionIndex, 'correctOption', 0) }}>Remove last option</button> : null}{form.questions.length > 1 ? <button className="button button-danger small" type="button" onClick={() => setForm({ ...form, questions: form.questions.filter((_, index) => index !== questionIndex) })}>Remove question</button> : null}</div></fieldset>)}
        </div>
        <button className="button" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save assessment' : 'Create assessment'}</button>
      </form>
    </section>
    <section className="assessment-panel"><div className="card-heading"><div><p className="eyebrow">ASSESSMENT LIBRARY</p><h2>Assessments ({items.length})</h2></div></div>
      {items.length ? <div className="assessment-list">{items.map((item) => <article className="assessment-list-item" key={item.id}><div><h3>{item.title}</h3><p className="muted">{item.questionCount} questions · {item.durationMinutes} min · {item.attempts} attempts · {item.submitted} submitted{item.averageScore == null ? '' : ` · Avg ${item.averageScore}%`}</p><span className={item.isActive ? 'status-pill live' : 'status-pill'}>{item.isActive ? 'Published' : 'Inactive'}</span></div><div className="actions"><button className="button button-outline small" type="button" disabled={busy} onClick={() => edit(item)}>Edit</button><button className="button button-outline small" type="button" disabled={busy} onClick={() => showResults(item.id)}>Results</button></div></article>)}</div> : <p className="muted">No assessments have been created.</p>}
    </section>
    {results ? <section className="assessment-panel"><div className="card-heading"><div><p className="eyebrow">ASSESSMENT RESULTS</p><h2>{results.title}</h2></div><button className="button button-outline small" type="button" onClick={() => setResults(null)}>Close</button></div>{results.items.length ? <div className="table-wrap"><table><thead><tr><th>Student</th><th>Status</th><th>Score</th><th>Result</th><th>Submitted</th></tr></thead><tbody>{results.items.map((entry) => <tr key={entry.id}><td>{entry.student?.name || 'Student'}<br /><small>{entry.student?.email || 'Account unavailable'}</small></td><td>{entry.status}</td><td>{entry.score == null ? '—' : `${entry.score}%`}</td><td>{entry.passed == null ? '—' : entry.passed ? 'Passed' : 'Not passed'}</td><td>{entry.submittedAt ? new Date(entry.submittedAt).toLocaleString() : '—'}</td></tr>)}</tbody></table></div> : <p className="muted">No attempts have been submitted.</p>}</section> : null}
  </main>
}

export default function AssessmentPage({ admin = false }) {
  return admin ? <AdminAssessments /> : <StudentAssessments />
}
