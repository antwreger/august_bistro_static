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
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [formData, setFormData] = useState(INITIAL_FORM)

  useEffect(() => {
    setItems(getTastings())
  }, [])

  const handleSave = (newData) => {
    saveTastings(newData)
    setItems(newData)
  }

  const handleDelete = (id) => {
    if (!window.confirm('Ta bort denna provning?')) return
    handleSave(items.filter((i) => i.id !== id))
  }

  const openAdd = () => {
    setEditingId(null)
    setFormData(INITIAL_FORM)
    setIsModalOpen(true)
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setFormData({
      ...item,
      // Ensure we have all fields
      thumbnail: item.thumbnail || '',
      spots: item.spots || '',
      price: item.price || '',
    })
    setIsModalOpen(true)
  }

  const handleSubmit = (e) => {
    e.preventDefault()

    const newItem = {
      ...formData,
      id: editingId || Date.now(),
      spots: Number(formData.spots),
      price: Number(formData.price),
    }

    if (editingId) {
      handleSave(items.map((i) => (i.id === editingId ? newItem : i)))
    } else {
      handleSave([newItem, ...items]) // Newest first
    }
    setIsModalOpen(false)
  }

  return (
    <div className="manager-container">
      <div className="manager-header">
        <h1>Dryckesprovningar</h1>
        <button className="primary-btn" onClick={openAdd}>
          <Plus size={20} /> Skapa Ny
        </button>
      </div>

      <div className="items-grid">
        {items.map((item) => (
          <div key={item.id} className="admin-card">
            <div className="card-header">
              <h3>{item.title}</h3>
              <span className="date-badge">
                <Calendar size={12} style={{ marginRight: 4 }} />
                {item.date}
              </span>
            </div>

            <p className="card-excerpt">{item.excerpt}</p>

            <div className="card-meta">
              <span>
                <DollarSign size={14} /> {item.price} kr
              </span>
              <span>
                <Users size={14} /> {item.spots} platser
              </span>
            </div>
            <div className="card-actions">
              <button className="icon-btn" onClick={() => openEdit(item)}>
                <Edit2 size={16} />
              </button>
              <button
                className="icon-btn danger"
                onClick={() => handleDelete(item.id)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}

        {items.length === 0 && (
          <div className="empty-state">Inga provningar inlagda.</div>
        )}
      </div>

      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div
            className="modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>{editingId ? 'Redigera Provning' : 'Ny Provning'}</h2>
              <button
                className="close-btn"
                onClick={() => setIsModalOpen(false)}
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form grid-form">
              <div className="form-group full-width">
                <label>Titel</label>
                <input
                  required
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Datum (YYYY-MM-DD)</label>
                <input
                  type="date"
                  required
                  value={formData.date}
                  onChange={(e) =>
                    setFormData({ ...formData, date: e.target.value })
                  }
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
                  onChange={(e) =>
                    setFormData({ ...formData, price: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Antal Platser</label>
                <input
                  type="number"
                  required
                  value={formData.spots}
                  onChange={(e) =>
                    setFormData({ ...formData, spots: e.target.value })
                  }
                />
              </div>

              <div className="form-group full-width">
                <label>Kort beskrivning (Visas i listan)</label>
                <input
                  required
                  maxLength={150}
                  value={formData.excerpt}
                  onChange={(e) =>
                    setFormData({ ...formData, excerpt: e.target.value })
                  }
                />
              </div>

              <div className="form-group full-width">
                <label>Detaljerad Beskrivning (Visas på detaljsidan)</label>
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
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setIsModalOpen(false)}
                >
                  Avbryt
                </button>
                <button type="submit" className="primary-btn">
                  Spara
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
