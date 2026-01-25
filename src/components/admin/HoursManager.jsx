import React, { useState, useEffect } from 'react'
import { getHours, saveHours } from '../../utils/dataProvider'
import { Save, Clock } from 'lucide-react'

export default function HoursManager() {
  const [data, setData] = useState({ line1: '', line2: '', line3: '' })
  const [msg, setMsg] = useState('')

  useEffect(() => {
    setData(getHours())
  }, [])

  const handleChange = (key, val) => {
    setData((prev) => ({ ...prev, [key]: val }))
    setMsg('')
  }

  const handleSave = (e) => {
    e.preventDefault()
    saveHours(data)
    setMsg('Öppettider sparade!')
    setTimeout(() => setMsg(''), 3000)
  }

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
              <label className="form-label">Rad 1</label>
              <input
                value={data.line1}
                onChange={(e) => handleChange('line1', e.target.value)}
                placeholder="Ex: Tisdag - Torsdag: 16:00 - 22:00"
                className="form-control"
              />
            </div>

            <div className="form-group width-full">
              <label className="form-label">Rad 2</label>
              <input
                value={data.line2}
                onChange={(e) => handleChange('line2', e.target.value)}
                placeholder="Ex: Fredag - Lördag: 16:00 - 23:00"
                className="form-control"
              />
            </div>

            <div className="form-group width-full">
              <label className="form-label">Rad 3</label>
              <input
                value={data.line3}
                onChange={(e) => handleChange('line3', e.target.value)}
                placeholder="Ex: Söndag - Måndag: Stängt"
                className="form-control"
              />
            </div>

            <div className="form-actions width-full margin-top-large">
              <button
                type="submit"
                className="btn-primary width-full btn-flex justify-content-center"
              >
                <Save size={18} /> Spara Ändringar
              </button>
            </div>

            {msg && <p className="success-message">{msg}</p>}
          </form>
        </div>

        {/* Live Preview */}
        <div className="manager-card preview-card">
          <h3 className="preview-heading">Förhandsvisning</h3>
          <div className="preview-box">
            <h3 className="preview-box-title">Öppettider</h3>
            <p className="preview-box-content">
              {data.line1 || 'Rad 1...'}
              <br />
              {data.line2 || 'Rad 2...'}
              <br />
              {data.line3 || 'Rad 3...'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
