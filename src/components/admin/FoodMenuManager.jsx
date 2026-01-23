import React, { useState, useEffect } from 'react'
import { getMenu, saveMenu } from '../../utils/dataProvider'
import {
  Trash2,
  Edit,
  Plus,
  Save,
  ChevronUp,
  ChevronDown,
  PlusCircle,
  X,
} from 'lucide-react'

export default function FoodMenuManager() {
  const [sections, setSections] = useState([])
  const [editingItem, setEditingItem] = useState(null)

  // New section state
  const [newSectionTitle, setNewSectionTitle] = useState('')

  useEffect(() => {
    setSections(getMenu())
  }, [])

  function saveAndExit(newSections) {
    setSections(newSections)
    saveMenu(newSections)
    setEditingItem(null)
  }

  // --- SECTION HANDLERS ---
  function addSection() {
    if (!newSectionTitle.trim()) return
    const newSec = {
      title: newSectionTitle,
      items: [],
    }
    const updated = [...sections, newSec]
    saveAndExit(updated)
    setNewSectionTitle('')
  }

  function deleteSection(index) {
    if (
      !confirm(
        'Är du säker på att du vill ta bort hela sektionen och alla rätter i den?'
      )
    )
      return
    const updated = sections.filter((_, i) => i !== index)
    saveAndExit(updated)
  }

  function moveSection(index, direction) {
    const updated = [...sections]
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= updated.length) return

    ;[updated[index], updated[targetIndex]] = [
      updated[targetIndex],
      updated[index],
    ]
    saveAndExit(updated)
  }

  function updateSectionTitle(index, newTitle) {
    const updated = [...sections]
    updated[index].title = newTitle
    saveAndExit(updated)
  }

  // --- ITEM HANDLERS ---
  function deleteItem(sectionIndex, itemIndex) {
    if (!confirm('Ta bort rätt?')) return
    const updated = [...sections]
    updated[sectionIndex].items.splice(itemIndex, 1)
    saveAndExit(updated)
  }

  function openEditItem(sectionIndex, itemIndex, item = null) {
    const isNew = item === null
    const initialData = item || {
      name: '',
      price: '',
      ingredients: '',
      addons: [],
    }

    // Flatten addons for textarea editing
    const addonsText = initialData.addons ? initialData.addons.join('\n') : ''

    setEditingItem({
      sectionIndex,
      itemIndex, // if isNew, this will be strictly undefined or ignored in "save" logic
      isNew,
      ...initialData,
      addonsText,
    })
  }

  function saveItemEdit() {
    const updated = [...sections]
    const secIdx = editingItem.sectionIndex

    // Convert addons text back to array
    const addonsArray = editingItem.addonsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)

    const newItem = {
      name: editingItem.name,
      price: editingItem.price,
      ingredients: editingItem.ingredients,
      addons: addonsArray.length ? addonsArray : undefined,
    }

    if (editingItem.isNew) {
      updated[secIdx].items.push(newItem)
    } else {
      updated[secIdx].items[editingItem.itemIndex] = newItem
    }

    saveAndExit(updated)
  }

  // --- RENDER ---
  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="admin-page-header">
        <h1>Matmeny</h1>
        <p style={{ color: '#666', marginTop: 5 }}>
          Hantera sektioner och rätter.
        </p>
      </div>

      {/* RENDER SECTIONS */}
      {sections.map((section, secIdx) => (
        <div
          key={secIdx}
          className="manager-card"
          style={{ marginBottom: 30, padding: 0, overflow: 'hidden' }}
        >
          {/* Section Header */}
          <div
            style={{
              background: '#f8f9fa',
              padding: '15px 20px',
              borderBottom: '1px solid #eee',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <input
              value={section.title}
              onChange={(e) => updateSectionTitle(secIdx, e.target.value)}
              style={{
                fontSize: '1.2rem',
                fontWeight: 'bold',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px dashed #ccc',
                color: '#333',
              }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => moveSection(secIdx, -1)}
                disabled={secIdx === 0}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  opacity: secIdx === 0 ? 0.3 : 1,
                }}
              >
                <ChevronUp size={20} />
              </button>
              <button
                onClick={() => moveSection(secIdx, 1)}
                disabled={secIdx === sections.length - 1}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  opacity: secIdx === sections.length - 1 ? 0.3 : 1,
                }}
              >
                <ChevronDown size={20} />
              </button>
              <button
                onClick={() => deleteSection(secIdx)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#d32f2f',
                  marginLeft: 10,
                }}
              >
                <Trash2 size={20} />
              </button>
            </div>
          </div>

          {/* Section Items */}
          <div style={{ padding: 20 }}>
            {section.items.map((item, itemIdx) => (
              <div
                key={itemIdx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  borderBottom:
                    itemIdx === section.items.length - 1
                      ? 'none'
                      : '1px solid #eee',
                  paddingBottom: 12,
                  marginBottom: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '1.05rem' }}>
                    {item.name}{' '}
                    <span
                      style={{ fontWeight: 400, color: '#888', marginLeft: 8 }}
                    >
                      {item.price}
                    </span>
                  </div>
                  {item.ingredients && (
                    <div
                      style={{
                        fontSize: '0.9rem',
                        color: '#555',
                        marginTop: 4,
                      }}
                    >
                      {item.ingredients}
                    </div>
                  )}
                  {item.addons &&
                    item.addons.map((add, ai) => (
                      <div
                        key={ai}
                        style={{
                          fontSize: '0.85rem',
                          color: '#d4af37',
                          marginTop: 2,
                        }}
                      >
                        + {add}
                      </div>
                    ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => openEditItem(secIdx, itemIdx, item)}
                    style={{
                      padding: 6,
                      borderRadius: 4,
                      border: '1px solid #ddd',
                      cursor: 'pointer',
                      background: 'white',
                    }}
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    onClick={() => deleteItem(secIdx, itemIdx)}
                    style={{
                      padding: 6,
                      borderRadius: 4,
                      border: '1px solid #ffcccc',
                      cursor: 'pointer',
                      background: '#fff0f0',
                      color: '#d32f2f',
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}

            <button
              onClick={() => openEditItem(secIdx)}
              className="btn-secondary"
              style={{
                marginTop: 10,
                width: '100%',
                padding: 10,
                border: '2px dashed #ddd',
                background: '#fafafa',
                color: '#666',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <PlusCircle size={18} /> Lägg till rätt
            </button>
          </div>
        </div>
      ))}

      {/* Add New Section */}
      <div
        className="manager-card"
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginTop: 20,
        }}
      >
        <input
          placeholder="Ny Sektionsrubrik (t.ex. Efterrätter)"
          value={newSectionTitle}
          onChange={(e) => setNewSectionTitle(e.target.value)}
          style={{
            flex: 1,
            padding: 10,
            border: '1px solid #ddd',
            borderRadius: 4,
          }}
          onKeyDown={(e) => e.key === 'Enter' && addSection()}
        />
        <button
          className="btn-primary"
          onClick={addSection}
          disabled={!newSectionTitle}
        >
          Lägg till sektion
        </button>
      </div>

      {/* EDIT ITEM MODAL */}
      {editingItem && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div className="manager-card" style={{ width: 500, maxWidth: '90%' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 20,
              }}
            >
              <h3>{editingItem.isNew ? 'Lägg till rätt' : 'Redigera rätt'}</h3>
              <button
                onClick={() => setEditingItem(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <X size={24} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 15 }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 5,
                    fontSize: '0.9rem',
                    fontWeight: 500,
                  }}
                >
                  Maträtt
                </label>
                <input
                  value={editingItem.name}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, name: e.target.value })
                  }
                  style={{
                    width: '100%',
                    padding: 10,
                    border: '1px solid #ddd',
                    borderRadius: 4,
                  }}
                  placeholder="T.ex. Toast Skagen"
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 5,
                    fontSize: '0.9rem',
                    fontWeight: 500,
                  }}
                >
                  Pris
                </label>
                <input
                  value={editingItem.price}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, price: e.target.value })
                  }
                  style={{
                    width: '100%',
                    padding: 10,
                    border: '1px solid #ddd',
                    borderRadius: 4,
                  }}
                  placeholder="T.ex. 145kr"
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 5,
                    fontSize: '0.9rem',
                    fontWeight: 500,
                  }}
                >
                  Ingredienser / Beskrivning
                </label>
                <textarea
                  value={editingItem.ingredients}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      ingredients: e.target.value,
                    })
                  }
                  style={{
                    width: '100%',
                    padding: 10,
                    border: '1px solid #ddd',
                    borderRadius: 4,
                  }}
                  rows={3}
                  placeholder="räkor - majjo - dill..."
                />
              </div>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 5,
                    fontSize: '0.9rem',
                    fontWeight: 500,
                  }}
                >
                  Tillval (ett per rad)
                </label>
                <textarea
                  value={editingItem.addonsText}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      addonsText: e.target.value,
                    })
                  }
                  style={{
                    width: '100%',
                    padding: 10,
                    border: '1px solid #ddd',
                    borderRadius: 4,
                    fontFamily: 'monospace',
                  }}
                  rows={3}
                  placeholder="Extra sås 20kr&#10;Glutenfritt bröd 10kr"
                />
              </div>
            </div>

            <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
              <button
                className="btn-primary"
                onClick={saveItemEdit}
                style={{ flex: 1 }}
              >
                Spara
              </button>
              <button
                onClick={() => setEditingItem(null)}
                style={{
                  flex: 1,
                  padding: 10,
                  background: '#eee',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
