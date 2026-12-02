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

      <div className="hours-grid">
        {/* Editor Form */}
        <div className="manager-card">
          <h2>Redigera Tider</h2>
          <p className="text-color-muted margin-bottom-large">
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
            <div className="margin-top-large border-top-dark padding-top-large">
              <label className="form-label margin-bottom-medium info">
                Extra Information (t.ex. Helgdagar)
              </label>
              {data.extraLines &&
                data.extraLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="layout-flex gap-small margin-bottom-small extras"
                  >
                    <input disabled={saving}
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

            <div className="form-actions width-full margin-top-large">
              <button disabled={saving}
                type="submit"
                className="btn-primary width-full btn-flex justify-content-center"
              >
                <Save size={18} /> Spara Ändringar
              </button>
            </div>

            {msg && <p role="status">{msg}</p>}
          </form>
        </div>

        {/* Live Preview */}
        <div className="manager-card preview-card">
          <h2 className="preview-heading">Förhandsvisning</h2>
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
        </div>
      </div>
    </div>
  )
}
