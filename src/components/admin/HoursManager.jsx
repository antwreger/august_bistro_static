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
    <div className="manager-container">
      <div className="manager-header">
        <h1>Öppettider</h1>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 32,
          alignItems: 'start',
        }}
      >
        {/* Editor Form */}
        <div className="admin-card" style={{ padding: 24 }}>
          <h2>Redigera Tider</h2>
          <p style={{ color: '#aaa', marginBottom: 20 }}>
            Dessa rader visas i "Hitta Oss"-sektionen.
          </p>

          <form onSubmit={handleSave} className="grid-form">
            <div className="form-group full-width">
              <label>Rad 1</label>
              <input
                value={data.line1}
                onChange={(e) => handleChange('line1', e.target.value)}
                placeholder="Ex: Tisdag - Torsdag: 16:00 - 22:00"
              />
            </div>

            <div className="form-group full-width">
              <label>Rad 2</label>
              <input
                value={data.line2}
                onChange={(e) => handleChange('line2', e.target.value)}
                placeholder="Ex: Fredag - Lördag: 16:00 - 23:00"
              />
            </div>

            <div className="form-group full-width">
              <label>Rad 3</label>
              <input
                value={data.line3}
                onChange={(e) => handleChange('line3', e.target.value)}
                placeholder="Ex: Söndag - Måndag: Stängt"
              />
            </div>

            <div className="form-actions full-width" style={{ marginTop: 20 }}>
              <button type="submit" className="primary-btn full-width">
                <Save size={18} /> Spara Ändringar
              </button>
            </div>

            {msg && (
              <p
                style={{
                  color: '#d4af37',
                  textAlign: 'center',
                  marginTop: 12,
                  fontWeight: 'bold',
                }}
              >
                {msg}
              </p>
            )}
          </form>
        </div>

        {/* Live Preview */}
        <div
          className="admin-card"
          style={{
            padding: 24,
            textAlign: 'center',
            border: '1px dashed #444',
          }}
        >
          <h3 style={{ marginBottom: 20, color: '#aaa' }}>Förhandsvisning</h3>
          <div style={{ background: '#111', padding: 20, borderRadius: 8 }}>
            <h3 style={{ color: '#d4af37', marginBottom: 12 }}>Öppettider</h3>
            <p style={{ color: '#fff', lineHeight: 1.8 }}>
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
