import React, { useState, useEffect } from 'react'
import { deleteTenantItem, getBottles, saveBottles } from '../../utils/dataProvider'
import { Plus, Search, Edit2, Trash2, X, Eye } from 'lucide-react'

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
  fritext: '',
  buteljerare: '',
  stil: '',
}

function buildFormData(item = {}) {
  return {
    ...INITIAL_FORM_STATE,
    namn: item.namn || '',
    pris: item.pris ?? '',
    ålder: item.ålder || '',
    procent: item.procent || '',
    fat: item.fat || '',
    rökighet: item.rökighet || '',
    destilleri: item.destilleri || '',
    region: item.region || '',
    land: item.land || '',
    importör: item.importör || '',
    fritext: item.fritext || '',
    buteljerare: item.buteljerare || '',
    stil: item.stil || '',
  }
}

export default function BottleManager() {
  const [data, setData] = useState({ whiskey: [], rums: [] })
  const [activeTab, setActiveTab] = useState('whiskey')
  const [searchTerm, setSearchTerm] = useState('')

  // UI State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)

  // View State
  const [expandedId, setExpandedId] = useState(null)

  // Form State
  const [formData, setFormData] = useState(INITIAL_FORM_STATE)
  const hasEditingId = editingId !== null && editingId !== undefined

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const loaded = await getBottles({ activeOnly: false, admin: true })
      setData(loaded)
    } catch (_err) {
      setData({ whiskey: [], rums: [] })
    }
  }

  const handleSaveData = async (newData) => {
    try {
      await saveBottles(newData)
      await loadData()
      return true
    } catch (err) {
      console.error('Failed to save bottles', err)
      window.alert('Kunde inte spara ändringen i databasen.')
      return false
    }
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
      item.fritext?.toLowerCase().includes(term)
    )
  })

  // CRUD Operations
  const handleDelete = async (e, id) => {
    e?.preventDefault?.()
    e?.stopPropagation?.()
    if (!window.confirm('Är du säker på att du vill ta bort denna flaska?'))
      return

    try {
      await deleteTenantItem(id)
      await loadData()
    } catch (err) {
      console.error('Failed to delete bottle', err)
      window.alert('Kunde inte ta bort flaskan från databasen.')
    }
  }

  const openAddModal = () => {
    setEditingId(null)
    setFormData(buildFormData())
    setIsModalOpen(true)
  }

  const openEditModal = (e, item) => {
    e.stopPropagation()
    setEditingId(item.id)
    setFormData(buildFormData(item))
    setIsModalOpen(true)
  }

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const existingItem = hasEditingId
      ? currentItems.find((item) => item.id === editingId)
      : null

    const itemToSave = {
      namn: formData.namn,
      pris: Number(formData.pris),
      ålder: formData.ålder,
      procent: formData.procent,
      fat: formData.fat,
      rökighet: formData.rökighet,
      destilleri: formData.destilleri,
      region: formData.region,
      land: formData.land,
      importör: formData.importör,
      fritext: formData.fritext,
      buteljerare: formData.buteljerare,
      stil: formData.stil,
      isActive: existingItem?.isActive ?? true,
      id: hasEditingId ? editingId : Date.now(),
    }

    let updatedList
    if (hasEditingId) {
      updatedList = currentItems.map((item) =>
        item.id === editingId ? itemToSave : item
      )
    } else {
      updatedList = [itemToSave, ...currentItems]
    }

    const didSave = await handleSaveData({
      ...data,
      [activeTab]: updatedList,
    })
    if (didSave) {
      setIsModalOpen(false)
    }
  }

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header layout-row-between">
        <h1>Dryckeshanterare</h1>
        <div className="tab-group">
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

      <div className="search-bar-row">
        <Search size={20} color="#666" />
        <input
          type="text"
          className="search-input-field"
          placeholder="Sök på namn, destilleri, extra info..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <button
          type="button"
          className="btn-primary layout-row-center gap-small"
          onClick={openAddModal}
        >
          <Plus size={18} />
          Lägg till ny
        </button>
      </div>

      <div className="manager-grid list-view">
        {filteredItems.map((item) => {
          const isExpanded = expandedId === item.id
          return (
            <div
              key={item.id}
              className={`manager-card cursor-pointer ${isExpanded ? 'card-active' : ''}`}
              onClick={() => toggleExpand(item.id)}
            >
              <div className="layout-row-between margin-bottom-small">
                <h3 className="margin-none font-title">{item.namn}</h3>
                <span className="text-color-brand">{item.pris} kr/cl</span>
              </div>

              <div className="text-color-muted font-small margin-bottom-small">
                <span>{item.destilleri}</span>
                {item.ålder && <span> • {item.ålder}</span>}
                {item.procent && <span> • {item.procent}</span>}
              </div>

              {isExpanded && (
                <div className="detail-grid-2">
                  {item.fat && (
                    <div>
                      <strong className="text-color-brand">Fat:</strong>{' '}
                      {item.fat}
                    </div>
                  )}
                  {item.rökighet && (
                    <div>
                      <strong className="text-color-brand">Rökighet:</strong>{' '}
                      {item.rökighet}
                    </div>
                  )}
                  {item.region && (
                    <div>
                      <strong className="text-color-brand">Region:</strong>{' '}
                      {item.region}
                    </div>
                  )}
                  {item.land && (
                    <div>
                      <strong className="text-color-brand">Land:</strong>{' '}
                      {item.land}
                    </div>
                  )}
                  {item.stil && (
                    <div>
                      <strong className="text-color-brand">Stil:</strong>{' '}
                      {item.stil}
                    </div>
                  )}
                  {item.importör && (
                    <div>
                      <strong className="text-color-brand">Importör:</strong>{' '}
                      {item.importör}
                    </div>
                  )}
                  {item.fritext && (
                    <div>
                      <strong className="text-color-brand">Mer info:</strong>{' '}
                      {item.fritext}
                    </div>
                  )}
                  {item.buteljerare && (
                    <div>
                      <strong className="text-color-brand">Buteljerare:</strong>{' '}
                      {item.buteljerare}
                    </div>
                  )}
                </div>
              )}

              <div className="card-actions-bottom">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleExpand(item.id)
                  }}
                  title="Förhandsgrandska"
                >
                  <Eye size={18} />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={(e) => openEditModal(e, item)}
                  title="Redigera"
                >
                  <Edit2 size={18} />
                </button>
                <button
                  type="button"
                  className="btn-icon text-alert"
                  onClick={(e) => handleDelete(e, item.id)}
                  title="Ta bort"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          )
        })}

        {filteredItems.length === 0 && (
          <div className="text-align-center text-color-muted margin-top-large">
            <p>Inga flaskor hittades.</p>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div
            className="manager-card modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="layout-row-between margin-bottom-xl">
              <h2 className="margin-none">
                {hasEditingId ? 'Redigera Flaska' : 'Lägg till Flaska'} (
                {activeTab === 'whiskey' ? 'Whiskey' : 'Rom'})
              </h2>
              <button
                type="button"
                className="btn-icon text-alert"
                onClick={() => setIsModalOpen(false)}
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="grid-form-2">
              <div className="form-group span-2">
                <label className="form-label">Namn *</label>
                <input
                  required
                  className="form-control"
                  value={formData.namn}
                  onChange={(e) =>
                    setFormData({ ...formData, namn: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Pris (kr/cl) *</label>
                <input
                  type="number"
                  required
                  className="form-control"
                  value={formData.pris}
                  onChange={(e) =>
                    setFormData({ ...formData, pris: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Destilleri</label>
                <input
                  className="form-control"
                  value={formData.destilleri}
                  onChange={(e) =>
                    setFormData({ ...formData, destilleri: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Ålder</label>
                <input
                  className="form-control"
                  placeholder="t.ex. 12 år"
                  value={formData.ålder}
                  onChange={(e) =>
                    setFormData({ ...formData, ålder: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Procent (ABV)</label>
                <input
                  className="form-control"
                  placeholder="t.ex. 40 %vol"
                  value={formData.procent}
                  onChange={(e) =>
                    setFormData({ ...formData, procent: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Fat (Cask)</label>
                <input
                  className="form-control"
                  value={formData.fat}
                  onChange={(e) =>
                    setFormData({ ...formData, fat: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Rökighet</label>
                <input
                  className="form-control"
                  value={formData.rökighet}
                  onChange={(e) =>
                    setFormData({ ...formData, rökighet: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Region</label>
                <input
                  className="form-control"
                  value={formData.region}
                  onChange={(e) =>
                    setFormData({ ...formData, region: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Land</label>
                <input
                  className="form-control"
                  value={formData.land}
                  onChange={(e) =>
                    setFormData({ ...formData, land: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Stil</label>
                <input
                  className="form-control"
                  value={formData.stil}
                  onChange={(e) =>
                    setFormData({ ...formData, stil: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Importör</label>
                <input
                  className="form-control"
                  value={formData.importör}
                  onChange={(e) =>
                    setFormData({ ...formData, importör: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Fritext</label>
                <input
                  className="form-control"
                  value={formData.fritext}
                  onChange={(e) =>
                    setFormData({ ...formData, fritext: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Buteljerare</label>
                <input
                  className="form-control"
                  value={formData.buteljerare}
                  onChange={(e) =>
                    setFormData({ ...formData, buteljerare: e.target.value })
                  }
                />
              </div>

              <div className="span-2 layout-flex gap-medium-small margin-top-medium justify-content-end">
                <button
                  type="button"
                  className="btn-secondary danger"
                  onClick={() => setIsModalOpen(false)}
                >
                  Avbryt
                </button>
                <button type="submit" className="btn-primary">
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
