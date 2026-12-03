import { useEffect, useState, useRef } from 'react'
import { localCmsRequest } from '../../src/utils/localCmsData'

const fieldGroups = [
  { title: 'Adress', fields: [
    { field: 'street', label: 'Gatuadress', wide: true },
    { field: 'postalCode', label: 'Postnummer' },
    { field: 'city', label: 'Ort' },
  ] },
  { title: 'Kontakt', fields: [
    { field: 'telephone', label: 'Telefon (+landsnummer)', help: 'Används när en besökare trycker på telefonlänken.' },
    { field: 'phoneDisplay', label: 'Telefon (visning)', help: 'Så skrivs numret på hemsidan.' },
    { field: 'email', label: 'E-post', wide: true },
  ] },
]
export default function ContactManager({ onSaved }) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [saved, setSaved] = useState(false), [busy, setBusy] = useState(false)
  const pending = useRef(false)
  useEffect(() => { let active = true; localCmsRequest('/content/contact').then(result => { if (active) setData(result) }).catch(err => { if (active) setError(err.message) }); return () => { active = false } }, [])
  async function save(event) {
    event.preventDefault(); if (pending.current) return
    pending.current = true; setBusy(true); setError(''); setSaved(false)
    try { setData(await localCmsRequest('/content/contact', { method: 'PUT', body: data })); setSaved(true); onSaved?.() }
    catch (err) { setError(err.message) }
    finally { pending.current = false; setBusy(false) }
  }
  return <div className="admin-content-area max-width-container">
    <div className="admin-page-header"><h1>Kontaktuppgifter</h1></div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Laddar kontaktuppgifter…</p>}
    {data && <form className="manager-card cms-contact-form" onSubmit={save}>
      {fieldGroups.map(({ title, fields }) => (
        <fieldset key={title} disabled={busy} className="bottle-editor-fields cms-contact-group">
          <legend className="cms-field-section">{title}</legend>
          <div className="grid-form-2 cms-form-grid">
            {fields.map(({ field, label, help, wide }) => (
              <div className={`form-group${wide ? ' span-2' : ''}`} key={field}>
                <label className="form-label" htmlFor={`contact-${field}`}>{label}</label>
                <input required id={`contact-${field}`} type={field === 'email' ? 'email' : 'text'} className="form-control"
                  aria-describedby={help ? `contact-help-${field}` : undefined}
                  value={data.value[field]} onChange={event => {
                    setData({ ...data, value: { ...data.value, [field]: event.target.value } })
                    setSaved(false)
                  }} />
                {help && <p className="cms-field-help" id={`contact-help-${field}`}>{help}</p>}
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="cms-form-actions">
        <p role="status">{saved && 'Kontaktuppgifter sparade. Publicera separat.'}</p>
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'Sparar…' : 'Spara kontaktuppgifter'}</button>
      </div>
    </form>}
  </div>
}
