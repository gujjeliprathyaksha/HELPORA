import { useState } from 'react'
import { api, jsonBody } from './api.js'
import { Notice } from './components.jsx'
import './AIWriter.css'

export default function AIWriter({ task, context, onAccept, onUsage, disabled = false, label = 'Generate draft' }) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const generate = async () => {
    setBusy(true)
    setDraft('')
    setError('')
    try {
      const result = await api('/ai/write', {
        method: 'POST',
        body: jsonBody({ task, context }),
      })
      if (result.usage) onUsage?.(result.usage)
      setDraft(result.draft)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const accept = () => {
    onAccept(draft)
    setDraft('')
  }

  return (
    <div className="ai-writer">
      <button className="button button-outline small" type="button" disabled={disabled || busy} onClick={generate}>
        {busy ? 'Drafting…' : label}
      </button>
      {error ? <Notice error>{error}</Notice> : null}
      {draft ? (
        <div className="ai-writer__draft">
          <div className="ai-writer__field"><span>Review and edit the AI draft</span><textarea rows="5" maxLength="12000" aria-label="Review and edit the AI draft" value={draft} onChange={(event) => setDraft(event.target.value)} /></div>
          <div className="actions">
            <button className="button button-outline small" type="button" disabled={!draft.trim()} onClick={accept}>Use this draft</button>
            <button className="button button-outline small" type="button" onClick={() => setDraft('')}>Discard</button>
          </div>
          <small>Nothing is saved until you choose the form’s Save action.</small>
        </div>
      ) : null}
    </div>
  )
}
