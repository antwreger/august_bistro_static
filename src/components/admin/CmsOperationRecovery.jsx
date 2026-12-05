import { useRef, useState } from 'react'
import { localCmsRequest } from '../../utils/localCmsData'
import { finishCmsOperation } from '../../utils/cmsOperations'
import { useCmsConfirm } from './CmsConfirmation'

export default function CmsOperationRecovery({ entries, onConfirmed, labels, writeLock }) {
  const confirm = useCmsConfirm()
  const pending = useRef(new Set())
  const [checking, setChecking] = useState({})
  const [messages, setMessages] = useState({})
  const [feedback, setFeedback] = useState('')

  async function check(entry, cancel = false) {
    if (pending.current.has(entry.id)) return
    pending.current.add(entry.id)
    if (cancel && !await confirm('Om åtgärden redan är sparad visas det sparade resultatet. Annars stoppas den.', 'Avbryt obekräftad åtgärd', 'Avbryt åtgärden')) {
      pending.current.delete(entry.id)
      return
    }
    setChecking(previous => ({ ...previous, [entry.id]: true }))
    setMessages(previous => ({ ...previous, [entry.id]: '' }))
    try {
      const result = await localCmsRequest('/operations/' + entry.id + (cancel ? '/cancel' : ''), {
        ...(cancel ? { method: 'POST', body: {} } : {}),
        signal: AbortSignal.timeout(15000),
      })
      if (result.state === 'confirmed') {
        setFeedback(await onConfirmed(entry, result) || 'Ändringen är sparad.')
      } else if (result.state === 'cancelled') {
        setFeedback('Åtgärden har avbrutits.')
      } else if (result.state === 'rejected') {
        setFeedback(result.error || 'Ändringen avvisades.')
      } else {
        setMessages(previous => ({ ...previous, [entry.id]: 'Besked saknas fortfarande. Kontrollera igen eller avbryt åtgärden.' }))
        return
      }
      finishCmsOperation(entry.id)
    } catch (error) {
      setMessages(previous => ({ ...previous, [entry.id]: error.message }))
    } finally {
      pending.current.delete(entry.id)
      setChecking(previous => ({ ...previous, [entry.id]: false }))
    }
  }

  return <>
    {entries.length > 0 && <section className="manager-card cms-operation-recovery" aria-label="Sparåtgärder">
      <h2>Sparåtgärder</h2>
      <ul role="list">
        {entries.map(entry => <li key={entry.id}>
          <p role="status">{entry.label || labels[entry.scope] || (entry.scope.startsWith('bottles/') ? 'Flaska' : 'Bild')} · {entry.state === 'running' ? 'Sparar…' : 'Väntar på besked'}</p>
          {entry.state === 'unknown' && <div className="cms-form-actions">
            <button type="button" className="btn-secondary" disabled={checking[entry.id]} onClick={() => check(entry)}>
              {checking[entry.id] ? 'Kontrollerar…' : 'Kontrollera åtgärden'}
            </button>
            <button type="button" className="btn-secondary" disabled={checking[entry.id] || !!writeLock} onClick={() => check(entry, true)}>
              Avbryt om det inte sparats
            </button>
          </div>}
          {messages[entry.id] && <p role="alert">{messages[entry.id]}</p>}
        </li>)}
      </ul>
    </section>}
    <p className="cms-content-feedback" role="status">{feedback}</p>
  </>
}
