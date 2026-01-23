import React, { useState, useEffect } from 'react'
import { getBottles, saveBottles } from '../../utils/dataProvider'
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'

// Constants
const INITIAL_FORM_STATE = {
  namn: '',
  pris: '',
  ålder: '',
  procent: '',
  fat: '',
  rökighet: '',
  destilleri: '',
  region: '',
  land: '',
  importör: '',
  buteljerare: '',
  stil: '',
  tags: [],
}

export default function BottleManager() {
  const [data, setData] = useState({ whiskey: [], rums: [] })
  const [activeTab, setActiveTab] = useState('whiskey') // 'whiskey' | 'rums'
  const [searchTerm, setSearchTerm] = useState('')

  // UI State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)

  // View State
  const [expandedId, setExpandedId] = useState(null)

  // Form State
  const [formData, setFormData] = useState(INITIAL_FORM_STATE)
  const [tagInput, setTagInput] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  const loadData = () => {
    setData(getBottles())
  }

  const handleSaveData = (newData) => {
    saveBottles(newData)
    setData(newData)
  }

  // Filter items based on search
  const currentItems = data[activeTab] || []
  const filteredItems = currentItems.filter((item) => {
    const term = searchTerm.toLowerCase()
    return (
      item.namn?.toLowerCase().includes(term) ||
      item.destilleri?.toLowerCase().includes(term) ||
      item.region?.toLowerCase().includes(term) ||
      item.fat?.toLowerCase().includes(term) ||
      item.tags?.some((t) => t.toLowerCase().includes(term))
    )
  })

  // CRUD Operations
  const handleDelete = (e, id) => {
    e.stopPropagation()
    if (!window.confirm('Är du säker på att du vill ta bort denna flaska?'))
      return

    const updatedList = currentItems.filter((item) => item.id !== id)
    handleSaveData({
      ...data,
      [activeTab]: updatedList,
    })
  }

  const openAddModal = () => {
    setEditingId(null)
    setFormData(INITIAL_FORM_STATE)
    setTagInput('')
    setIsModalOpen(true)
  }

  const openEditModal = (e, item) => {
    e.stopPropagation()
    setEditingId(item.id)
    setFormData({
      ...INITIAL_FORM_STATE,
      ...item,
      tags: item.tags || [],
    })
    setTagInput('')
    setIsModalOpen(true)
  }

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id)
  }

  const handleSubmit = (e) => {
    e.preventDefault()

    const itemToSave = {
      ...formData,
      pris: Number(formData.pris),
      id: editingId || Date.now(),
    }

    let updatedList
    if (editingId) {
      updatedList = currentItems.map((item) =>
        item.id === editingId ? itemToSave : item
      )
    } else {
      updatedList = [itemToSave, ...currentItems]
    }

    handleSaveData({
      ...data,
      [activeTab]: updatedList,
    })
    setIsModalOpen(false)
  }

  // Tag Handling
  const handleAddTag = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      const val = tagInput.trim().replace(',', '')
      if (val && !formData.tags.includes(val)) {
        setFormData({ ...formData, tags: [...formData.tags, val] })
      }
      setTagInput('')
    }
  }

  const removeTag = (tagToRemove) => {
    setFormData({
      ...formData,
      tags: formData.tags.filter((t) => t !== tagToRemove),
    })
  }

  return (
    <div className="manager-container">
      <div className="manager-header">
        <h1>Dryckeshanterare</h1>
        <div className="tab-switcher">
          <button
            className={`tab-btn ${activeTab === 'whiskey' ? 'active' : ''}`}
            onClick={() => setActiveTab('whiskey')}
          >
            Whiskey
          </button>
          <button
            className={`tab-btn ${activeTab === 'rums' ? 'active' : ''}`}
            onClick={() => setActiveTab('rums')}
          >
            Rom
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-bar">
          <Search size={20} />
          <input
            type="text"
            placeholder="Sök på namn, destilleri, taggar..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button className="primary-btn" onClick={openAddModal}>
          <Plus size={20} />
          Lägg till Ny
        </button>
      </div>

      <div className="items-grid">
        {filteredItems.map((item) => {
          const isExpanded = expandedId === item.id
          return (
            <div
              key={item.id}
              className={`admin-card clickable-card ${isExpanded ? 'active-card' : ''}`}
              onClick={() => toggleExpand(item.id)}
            >
              <div className="card-header">
                <h3>{item.namn}</h3>
                <span className="price-badge">{item.pris} kr/cl</span>
              </div>

              <div className="card-meta">
                <span>{item.destilleri}</span>
                {item.ålder && <span>• {item.ålder}</span>}
                {item.procent && <span>• {item.procent}</span>}
              </div>

              {item.tags && item.tags.length > 0 && (
                <div className="card-tags">
                  {item.tags.map((t) => (
                    <span key={t} className="tag-pill small">
                      {t}
                    </span>
                  ))}
                </div>
              )}

              {/* Expanded Details (Preview) */}
              {isExpanded && (
                <div
                  className="card-expanded-content"
                  style={{
                    marginTop: 12,
                    paddingTop: 12,
                    borderTop: '1px solid #333',
                    color: '#ccc',
                    fontSize: '0.9rem',
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 8,
                    }}
                  >
                    {item.fat && (
                      <div>
                        <strong>Fat:</strong> {item.fat}
                      </div>
                    )}
                    {item.rökighet && (
                      <div>
                        <strong>Rökighet:</strong> {item.rökighet}
                      </div>
                    )}
                    {item.region && (
                      <div>
                        <strong>Region:</strong> {item.region}
                      </div>
                    )}
                    {item.land && (
                      <div>
                        <strong>Land:</strong> {item.land}
                      </div>
                    )}
                    {item.stil && (
                      <div>
                        <strong>Stil:</strong> {item.stil}
                      </div>
                    )}
                    {item.importör && (
                      <div>
                        <strong>Importör:</strong> {item.importör}
                      </div>
                    )}
                    {item.buteljerare && (
                      <div>
                        <strong>Buteljerare:</strong> {item.buteljerare}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Actions at bottom */}
              <div
                className="card-actions"
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  marginTop: 16,
                  paddingTop: isExpanded ? 12 : 0,
                  borderTop: isExpanded ? '1px solid #333' : 'none',
                }}
              >
                <button
                  className="icon-btn"
                  onClick={(e) => openEditModal(e, item)}
                  title="Redigera"
                >
                  <Edit2 size={16} />
                </button>
                <button
                  className="icon-btn danger"
                  onClick={(e) => handleDelete(e, item.id)}
                  title="Ta bort"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          )
        })}

        {filteredItems.length === 0 && (
          <div className="empty-state">
            <p>Inga flaskor hittades.</p>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div
            className="modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>
                {editingId ? 'Redigera Flaska' : 'Lägg till Flaska'} (
                {activeTab === 'whiskey' ? 'Whiskey' : 'Rom'})
              </h2>
              <button
                className="close-btn"
                onClick={() => setIsModalOpen(false)}
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form grid-form">
              <div className="form-group full-width">
                <label>Namn *</label>
                <input
                  required
                  value={formData.namn}
                  onChange={(e) =>
                    setFormData({ ...formData, namn: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Pris (kr/cl) *</label>
                <input
                  type="number"
                  required
                  value={formData.pris}
                  onChange={(e) =>
                    setFormData({ ...formData, pris: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Destilleri</label>
                <input
                  value={formData.destilleri}
                  onChange={(e) =>
                    setFormData({ ...formData, destilleri: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Ålder</label>
                <input
                  placeholder="t.ex. 12 år"
                  value={formData.ålder}
                  onChange={(e) =>
                    setFormData({ ...formData, ålder: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Procent (ABV)</label>
                <input
                  placeholder="t.ex. 40 %vol"
                  value={formData.procent}
                  onChange={(e) =>
                    setFormData({ ...formData, procent: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Fat (Cask)</label>
                <input
                  value={formData.fat}
                  onChange={(e) =>
                    setFormData({ ...formData, fat: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Rökighet</label>
                <input
                  value={formData.rökighet}
                  onChange={(e) =>
                    setFormData({ ...formData, rökighet: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Region</label>
                <input
                  value={formData.region}
                  onChange={(e) =>
                    setFormData({ ...formData, region: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Land</label>
                <input
                  value={formData.land}
                  onChange={(e) =>
                    setFormData({ ...formData, land: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Stil</label>
                <input
                  value={formData.stil}
                  onChange={(e) =>
                    setFormData({ ...formData, stil: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Importör</label>
                <input
                  value={formData.importör}
                  onChange={(e) =>
                    setFormData({ ...formData, importör: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>Buteljerare</label>
                <input
                  value={formData.buteljerare}
                  onChange={(e) =>
                    setFormData({ ...formData, buteljerare: e.target.value })
                  }
                />
              </div>

              {/* Tag System */}
              <div className="form-group full-width">
                <label className="flex-label">
                  <Tag size={16} /> Taggar (Tryck Enter för att lägga till)
                </label>
                <div className="tag-input-container">
                  <div className="active-tags">
                    {formData.tags?.map((tag) => (
                      <span key={tag} className="tag-chip">
                        {tag}
                        <button type="button" onClick={() => removeTag(tag)}>
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="Lägg till tagg..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                  />
                </div>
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
                  Spara Flaska
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
