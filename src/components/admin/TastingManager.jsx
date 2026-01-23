import React, { useState, useEffect } from 'react'
import { getTastings, saveTastings } from '../../utils/dataProvider'
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Calendar,
  DollarSign,
  Users,
} from 'lucide-react'

import './manager.css'

const INITIAL_FORM = {
  title: '',
  date: '',
  excerpt: '',
  details: '',
  price: '',
  spots: '',
  thumbnail: '/images/august.avif', // Default placeholder
}

export default function TastingManager() {
  const [items, setItems] = useState([])

  // "Add Mode" uses a modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)

  // "Edit Mode"
  const [editingId, setEditingId] = useState(null)

  // "Preview Mode" (Viewing details in list)
  const [expandedId, setExpandedId] = useState(null)

  const [formData, setFormData] = useState(INITIAL_FORM)

  useEffect(() => {
    setItems(getTastings())
  }, [])

  const handleSave = (newData) => {
    saveTastings(newData)
    setItems(newData)
  }

  const handleDelete = (e, id) => {
    e.stopPropagation()
    if (!window.confirm('Ta bort denna provning?')) return
    handleSave(items.filter((i) => i.id !== id))
  }

  // --- Add Handling ---
  const openAdd = () => {
    setEditingId(null)
    setFormData(INITIAL_FORM)
    setIsAddModalOpen(true)
  }

  // --- Edit Handling ---
  const startInlineEdit = (e, item) => {
    e.stopPropagation()
    setIsAddModalOpen(false)
    setExpandedId(null) // Collapse preview if open
    setEditingId(item.id)
    setFormData({
      ...item,
      thumbnail: item.thumbnail || '',
      spots: item.spots || '',
      price: item.price || '',
    })
  }

  const cancelInlineEdit = () => {
    setEditingId(null)
    setFormData(INITIAL_FORM)
  }

  const toggleExpand = (id) => {
    if (editingId) return // Don't toggle if editing
    setExpandedId(expandedId === id ? null : id)
  }

  // Shared Submit
  const handleSubmit = (e) => {
    e.preventDefault()

    const newItem = {
      ...formData,
      id: editingId || Date.now(),
      spots: Number(formData.spots),
      price: Number(formData.price),
    }

    if (editingId) {
      // Update existing
      handleSave(items.map((i) => (i.id === editingId ? newItem : i)))
      setEditingId(null)
    } else {
      // Create new
      handleSave([newItem, ...items]) // Newest first
      setIsAddModalOpen(false)
    }
  }

  // Form Component (Left side of Edit View or inside Modal)
  const TastingForm = ({ onCancel, isModal }) => (
    <form onSubmit={handleSubmit} className="modal-form grid-form">
      <div className="form-group full-width">
        <label>Titel</label>
        <input
          required
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
        />
      </div>

      <div className="form-group">
        <label>Datum</label>
        <input
          type="date"
          required
          value={formData.date}
          onChange={(e) => setFormData({ ...formData, date: e.target.value })}
        />
      </div>

      <div className="form-group">
        <label>Bild-URL</label>
        <input
          value={formData.thumbnail}
          placeholder="/images/august.avif"
          onChange={(e) =>
            setFormData({ ...formData, thumbnail: e.target.value })
          }
        />
      </div>

      <div className="form-group">
        <label>Pris (kr)</label>
        <input
          type="number"
          required
          value={formData.price}
          onChange={(e) => setFormData({ ...formData, price: e.target.value })}
        />
      </div>

      <div className="form-group">
        <label>Platser</label>
        <input
          type="number"
          required
          value={formData.spots}
          onChange={(e) => setFormData({ ...formData, spots: e.target.value })}
        />
      </div>

      <div className="form-group full-width">
        <label>Kort utdrag</label>
        <textarea
          required
          rows={2}
          maxLength={150}
          value={formData.excerpt}
          onChange={(e) =>
            setFormData({ ...formData, excerpt: e.target.value })
          }
        />
      </div>

      <div className="form-group full-width">
        <label>Beskrivning</label>
        <textarea
          rows={5}
          required
          value={formData.details}
          onChange={(e) =>
            setFormData({ ...formData, details: e.target.value })
          }
        />
      </div>

      <div className="form-actions full-width">
        <button type="button" className="secondary-btn" onClick={onCancel}>
          Avbryt
        </button>
        <button type="submit" className="primary-btn">
          Spara
        </button>
      </div>
    </form>
  )

  // Live Preview Component
  const LivePreview = () => (
    <div className="live-preview-container">
      <h3
        style={{
          color: '#aaa',
          marginBottom: 12,
          textTransform: 'uppercase',
          fontSize: '0.8rem',
          letterSpacing: 1,
        }}
      >
        Live Preview
      </h3>

      {/* Mocking the public card style */}
      <div className="preview-card-mock">
        {formData.thumbnail && (
          <img
            src={formData.thumbnail}
            alt="preview"
            style={{
              width: '100%',
              height: 200,
              objectFit: 'cover',
              borderRadius: '4px 4px 0 0',
            }}
          />
        )}
        <div
          style={{
            padding: 16,
            background: '#1c1c1c',
            color: 'white',
            border: '1px solid #333',
            borderRadius: '0 0 4px 4px',
          }}
        >
          <small style={{ color: '#aaa', display: 'block', marginBottom: 4 }}>
            {formData.date || 'ÅÅÅÅ-MM-DD'}
          </small>
          <h3
            style={{
              color: '#d4af37',
              marginTop: 0,
              marginBottom: 8,
              fontSize: '1.2rem',
            }}
          >
            {formData.title || 'Titel'}
          </h3>
          <p style={{ fontSize: '0.9rem', color: '#ccc', lineHeight: 1.5 }}>
            {formData.excerpt || 'Kort utdrag...'}
          </p>

          <div
            style={{
              display: 'flex',
              gap: 12,
              marginTop: 12,
              borderTop: '1px solid #333',
              paddingTop: 12,
            }}
          >
            <span style={{ fontSize: '0.85rem', color: '#888' }}>
              Pris: {formData.price} kr
            </span>
            <span style={{ fontSize: '0.85rem', color: '#888' }}>
              Platser: {formData.spots}
            </span>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="manager-container">
      <div className="manager-header">
        <h1>Dryckesprovningar</h1>
        <button className="primary-btn" onClick={openAdd}>
          <Plus size={20} /> Skapa Ny
        </button>
      </div>

      <div className="items-grid">
        {items.map((item) => {
          const isEditing = editingId === item.id
          const isExpanded = expandedId === item.id

          // --- EDIT MODE (Two Columns) ---
          if (isEditing) {
            return (
              <div
                key={item.id}
                className="admin-card editing-card full-width-card"
                style={{ gridColumn: '1 / -1' }}
              >
                <div className="card-header">
                  <h3>Redigera: {item.title}</h3>
                </div>

                <div
                  className="edit-layout-split"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr', // Split in half
                    gap: 32,
                    marginTop: 20,
                  }}
                >
                  {/* Left: Form */}
                  <div className="edit-left">
                    <TastingForm onCancel={cancelInlineEdit} />
                  </div>
                  {/* Right: Preview */}
                  <div className="edit-right">
                    <LivePreview />
                  </div>
                </div>
              </div>
            )
          }

          // --- NORMAL / EXPANDED VIEW ---
          return (
            <div
              key={item.id}
              className={`admin-card clickable-card ${isExpanded ? 'active-card' : ''}`}
              onClick={() => toggleExpand(item.id)}
            >
              <div className="card-header">
                <h3>{item.title}</h3>
                <span className="date-badge">
                  <Calendar size={12} style={{ marginRight: 4 }} />
                  {item.date}
                </span>
              </div>

              {!isExpanded && <p className="card-excerpt">{item.excerpt}</p>}

              {/* Expanded Details (Preview) */}
              {isExpanded && (
                <div
                  className="card-expanded-content"
                  style={{
                    marginTop: 12,
                    paddingTop: 12,
                    borderTop: '1px solid #333',
                    color: '#ccc',
                  }}
                >
                  <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
                    {item.thumbnail && (
                      <img
                        src={item.thumbnail}
                        alt=""
                        style={{
                          width: 80,
                          height: 80,
                          objectFit: 'cover',
                          borderRadius: 4,
                        }}
                      />
                    )}
                    <div>
                      <p>
                        <strong>Utdrag:</strong> {item.excerpt}
                      </p>
                    </div>
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap' }}>
                    <strong>Detaljer:</strong>
                    <br />
                    {item.details}
                  </p>
                </div>
              )}

              <div className="card-actions-wrapper" style={{ marginTop: 16 }}>
                <div className="card-meta" style={{ marginBottom: 12 }}>
                  <span>
                    <DollarSign size={14} /> {item.price} kr
                  </span>
                  <span style={{ marginLeft: 16 }}>
                    <Users size={14} /> {item.spots} platser
                  </span>
                </div>

                <div
                  className="card-actions"
                  style={{ display: 'flex', gap: 12 }}
                >
                  <button
                    className="secondary-btn small"
                    onClick={(e) => startInlineEdit(e, item)}
                  >
                    <Edit2 size={14} style={{ marginRight: 6 }} /> Redigera
                  </button>
                  <button
                    className="secondary-btn small danger"
                    onClick={(e) => handleDelete(e, item.id)}
                  >
                    <Trash2 size={14} style={{ marginRight: 6 }} /> Ta bort
                  </button>
                </div>
              </div>
            </div>
          )
        })}

        {items.length === 0 && (
          <div className="empty-state">Inga provningar inlagda.</div>
        )}
      </div>

      {/* Add Modal */}
      {isAddModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>Ny Provning</h2>
              <button
                className="close-btn"
                onClick={() => setIsAddModalOpen(false)}
              >
                <X size={24} />
              </button>
            </div>
            {/* For modal add, we might not need split view, keeping standard */}
            <TastingForm onCancel={() => setIsAddModalOpen(false)} isModal />
          </div>
        </div>
      )}
    </div>
  )
}
