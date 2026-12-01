import { useEffect, useState, useRef } from 'react'
import { localCmsRequest } from '../../src/utils/localCmsData'

const labels = { street: 'Gatuadress', postalCode: 'Postnummer', city: 'Ort', telephone: 'Telefon (+landsnummer)', phoneDisplay: 'Telefon (visning)', email: 'E-post' }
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
    {data && <form className="manager-card grid-form" onSubmit={save}>
      <fieldset disabled={busy} className="bottle-editor-fields">
        {Object.entries(labels).map(([field, label]) => <div className="form-group" key={field}>
          <label className="form-label" htmlFor={'contact-' + field}>{label}</label>
          <input required id={'contact-' + field} type={field === 'email' ? 'email' : 'text'} className="form-control" value={data.value[field]} onChange={event => { setData({ ...data, value: { ...data.value, [field]: event.target.value } }); setSaved(false) }} />
        </div>)}
        <button className="btn-primary" type="submit">Spara kontaktuppgifter</button>
        {saved && <p role="status">Kontaktuppgifter sparade. Publicera separat.</p>}
      </fieldset>
    </form>}
  </div>
}
