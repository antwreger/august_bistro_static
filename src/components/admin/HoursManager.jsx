import CmsEditorLayout from './CmsEditorLayout'
import LoadError from '../LoadError'
import React, { useState, useEffect, useRef } from 'react'
import { getAdminHours, saveHours } from '../../utils/dataProvider'
import { Save, Trash2, Plus } from 'lucide-react'

export default function HoursManager({ onSaved }) {
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [data, setData] = useState({
    line1: '',
    line2: '',
    line3: '',
    extraLines: [],
  })
  const [loadState, setLoadState] = useState('loading')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let active = true

    getAdminHours()
      .then((loaded) => {
        if (!active) return
        if (!loaded.extraLines) loaded.extraLines = []
        setData(loaded)
        setLoadState('ready')
      })
      .catch(() => {
        if (!active) return
        setLoadState('error')
      })

    return () => {
      active = false
    }
  }, [])

  const handleChange = (key, val) => {
    setData((prev) => ({ ...prev, [key]: val }))
    setMsg('')
  }

  const handleExtraLineChange = (index, value) => {
    const newLines = [...(data.extraLines || [])]
    newLines[index] = value
    setData({ ...data, extraLines: newLines })
  }

  const addExtraLine = () => {
    setData({ ...data, extraLines: [...(data.extraLines || []), ''] })
  }

  const removeExtraLine = (event, index) => {
    if (pending.current || event.detail > 1) return
    const newLines = [...(data.extraLines || [])]
    newLines.splice(index, 1)
    setData({ ...data, extraLines: newLines })
    setMsg('Raden är borttagen i formuläret. Spara ändringarna för att behålla det.')
  }

  const handleSave = (e) => {
    e.preventDefault()
    if (pending.current) return
    pending.current = true; setSaving(true)
    saveHours(data)
      .then((saved) => {
        setData(saved); onSaved?.()
        setMsg('Öppettider sparade!')
        setTimeout(() => setMsg(''), 3000)
      })
      .catch((err) => {
        console.error('Failed to save hours', err)
        setMsg(err.message || 'Kunde inte spara öppettiderna.')
      }).finally(() => { pending.current = false; setSaving(false) })
  }

  if (loadState !== 'ready') return loadState === 'error' ? <LoadError /> : <p role="status">Laddar…</p>

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header">
        <h1>Öppettider</h1>
      </div>

      <CmsEditorLayout previewLabel="Så visas öppettiderna" preview={
          <div className="preview-box">
            <h2 className="preview-box-title">Öppettider</h2>
            <p className="preview-box-content">
              {data.line1 || 'Rad 1...'}
              <br />
              {data.line2 || 'Rad 2...'}
              <br />
              {data.line3 || 'Rad 3...'}
            </p>
            {data.extraLines && data.extraLines.length > 0 && (
              <div className="margin-top-medium">
                {data.extraLines.map((l, i) => (
                  <p key={i} className="preview-box-content text-color-brand">
                    {l}
                  </p>
                ))}
              </div>
            )}
          </div>
      }>
        <div className="manager-card">
          <h2>Ordinarie öppettider</h2>
          <p className="cms-field-help cms-form-intro">
            Dessa rader visas i "Hitta Oss"-sektionen.
          </p>

          <form onSubmit={handleSave} className="grid-form">
            <div className="form-group width-full">
              <label className="form-label" htmlFor="hoursmanager-field-1">Rad 1</label>
              <input disabled={saving} id="hoursmanager-field-1"
                value={data.line1}
                onChange={(e) => handleChange('line1', e.target.value)}
                placeholder="Ex: Tisdag - Torsdag: 16:00 - 22:00"
                className="form-control"
              />
            </div>

            <div className="form-group width-full">
              <label className="form-label" htmlFor="hoursmanager-field-2">Rad 2</label>
              <input disabled={saving} id="hoursmanager-field-2"
                value={data.line2}
                onChange={(e) => handleChange('line2', e.target.value)}
                placeholder="Ex: Fredag - Lördag: 16:00 - 23:00"
                className="form-control"
              />
            </div>

            <div className="form-group width-full">
              <label className="form-label" htmlFor="hoursmanager-field-3">Rad 3</label>
              <input disabled={saving} id="hoursmanager-field-3"
                value={data.line3}
                onChange={(e) => handleChange('line3', e.target.value)}
                placeholder="Ex: Söndag - Måndag: Stängt"
                className="form-control"
              />
            </div>

            {/* Extra Info Section */}
            <div className="cms-form-section">
              <h3 className="cms-field-section">Avvikande öppettider och information</h3>
              {data.extraLines &&
                data.extraLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="layout-flex gap-small margin-bottom-small extras"
                  >
                    <input disabled={saving} aria-label={`Extrarad ${idx + 1}`}
                      value={line}
                      onChange={(e) =>
                        handleExtraLineChange(idx, e.target.value)
                      }
                      placeholder="Extra information..."
                      className="form-control"
                    />
                    <button disabled={saving} aria-label="Ta bort rad"
                      type="button"
                      onClick={event => removeExtraLine(event, idx)}
                      className="btn-icon text-alert"
                      title="Ta bort rad"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}

              <button disabled={saving}
                type="button"
                onClick={addExtraLine}
                className="btn-secondary btn-small margin-top-small layout-row-center gap-small"
              >
                <Plus size={16} /> Lägg till rad
              </button>
            </div>

            <div className="form-actions cms-form-actions">
              <button disabled={saving}
                type="submit"
                className="btn-primary btn-flex"
              >
                <Save size={16} aria-hidden="true" /> {saving ? 'Sparar…' : 'Spara ändringar'}
              </button>
            </div>

            {msg && <p role="status">{msg}</p>}
          </form>
        </div>
      </CmsEditorLayout>
    </div>
  )
}
