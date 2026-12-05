import useCmsSectionRead from '../../src/hooks/useCmsSectionRead'
import { useCmsWriteLock } from '../../src/components/admin/cmsWriteLock'
import { useEffect, useState, useRef } from 'react'
import useCmsUnsavedChanges from '../../src/hooks/useCmsUnsavedChanges'
import CmsSaveButton from '../../src/components/admin/CmsSaveButton'
import CmsPageHeader from '../../src/components/admin/CmsPageHeader'
import { localCmsRequest } from '../../src/utils/localCmsData'

const fieldGroups = [
  { title: 'Adress', fields: [
    { field: 'street', label: 'Gatuadress', wide: true },
    { field: 'postalCode', label: 'Postnummer' },
    { field: 'city', label: 'Ort' },
  ] },
  { title: 'Kontakt', fields: [
    { field: 'telephone', label: 'Nummer för telefonlänk', help: 'Ange inklusive landsnummer, till exempel +46701234567.', type: 'tel' },
    { field: 'phoneDisplay', label: 'Nummer som visas', help: 'Skriv så som numret ska visas, till exempel 070-123 45 67.', type: 'tel' },
    { field: 'email', label: 'E-post', wide: true },
  ] },
]
export default function ContactManager({ onSaved, onDirtyChange, onSavingChange, pageActions, reload, onReadRevision }) {
  const writeLock = useCmsWriteLock()
  const [data, setData] = useState(null), [error, setError] = useState(''), [saved, setSaved] = useState(false), [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const pending = useRef(false)
  const savedValue = useRef(null)
  const dirty = data !== null && JSON.stringify(data.value) !== savedValue.current
  useCmsUnsavedChanges(dirty, onDirtyChange)
  useEffect(() => { onSavingChange?.(busy) }, [busy, onSavingChange])

  useCmsSectionRead({
    reload, attempt, blocked: dirty || busy, onReadRevision,
    load: signal => localCmsRequest('/content/contact', { signal }),
    apply: result => {
      savedValue.current = JSON.stringify(result.value)
      setData(result)
      setError('')
    },
    fail: err => setError(err.message),
  })
  async function save(event) {
    event.preventDefault(); if (writeLock || pending.current) return
    pending.current = true; setBusy(true); setError(''); setSaved(false)
    try {
      const result = await localCmsRequest('/content/contact', { method: 'PUT', body: data })
      savedValue.current = JSON.stringify(result.value)
      setData(result)
      setSaved(true)
      onSaved?.(result.revision)
    }
    catch (err) { if (!err.unconfirmed) setError(err.message) }
    finally { pending.current = false; setBusy(false) }
  }
  return <div className="admin-content-area max-width-container">
    <CmsPageHeader title="Kontaktuppgifter" context={pageActions} />
    {!data && error && <div>
      <p role="alert">{error}</p>
      <button type="button" className="btn-secondary" onClick={() => { setError(''); setAttempt(value => value + 1) }}>Försök igen</button>
    </div>}
    {!data && !error && <p role="status">Laddar kontaktuppgifter…</p>}
    {data && <form className="manager-card cms-contact-form" onSubmit={save}>
      {fieldGroups.map(({ title, fields }) => (
        <fieldset key={title} disabled={busy} className="bottle-editor-fields cms-contact-group">
          <legend className="cms-field-section">{title}</legend>
          <div className="grid-form-2 cms-form-grid">
            {fields.map(({ field, label, help, wide, type }) => (
              <div className={`form-group${wide ? ' span-2' : ''}`} key={field}>
                <label className="form-label" htmlFor={`contact-${field}`}>{label}</label>
                <input required id={`contact-${field}`} type={type || (field === 'email' ? 'email' : 'text')} className="form-control"
                  aria-invalid={fieldErrors[field] ? true : undefined}
                  aria-describedby={[help && `contact-help-${field}`, fieldErrors[field] && `contact-error-${field}`].filter(Boolean).join(' ') || undefined}
                  onInvalid={event => {
                    const message = event.currentTarget.validity.valueMissing ? `Fyll i ${label.toLocaleLowerCase('sv-SE')}.` : 'Ange en giltig e-postadress.'
                    setFieldErrors(previous => ({ ...previous, [field]: message }))
                  }}
                  value={data.value[field]} onChange={event => {
                    setData({ ...data, value: { ...data.value, [field]: event.target.value } })
                    setSaved(false)
                    setFieldErrors(previous => ({ ...previous, [field]: '' }))
                  }} />
                {help && <p className="cms-field-help" id={`contact-help-${field}`}>{help}</p>}
                {fieldErrors[field] && <p className="cms-field-error" id={`contact-error-${field}`}>{fieldErrors[field]}</p>}
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="cms-form-actions">
        <p role="status">{saved && 'Kontaktuppgifterna sparades.'}</p>
        <CmsSaveButton saving={busy} />
      </div>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>
}
