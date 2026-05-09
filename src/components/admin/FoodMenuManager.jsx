import React, { useState, useEffect } from 'react'
import { loadMenu, saveMenu } from '../../utils/dataProvider'
import {
  Trash2,
  Edit2,
  PlusCircle,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react'

export default function FoodMenuManager() {
  const [sections, setSections] = useState([])
  const [editingItem, setEditingItem] = useState(null)
  const [editingSectionIndex, setEditingSectionIndex] = useState(null)
  const [editingSectionTitle, setEditingSectionTitle] = useState('')
  const [newSectionTitle, setNewSectionTitle] = useState('')

  useEffect(() => {
    let active = true

    loadMenu({ admin: true })
      .then((rows) => {
        if (active) setSections(rows)
      })
      .catch(() => {
        if (active) setSections([])
      })

    return () => {
      active = false
    }
  }, [])

  async function saveAndExit(newSections) {
    try {
      await saveMenu(newSections)
      setSections(newSections)
      setEditingItem(null)
      setEditingSectionIndex(null)
      setEditingSectionTitle('')
      return true
    } catch (err) {
      console.error('Failed to save menu', err)
      window.alert('Kunde inte spara ändringen i databasen.')
      return false
    }
  }

  async function addSection() {
    if (!newSectionTitle.trim()) return
    const newSec = {
      title: newSectionTitle,
      items: [],
    }
    const updated = [...sections, newSec]
    const didSave = await saveAndExit(updated)
    if (didSave) {
      setNewSectionTitle('')
    }
  }

  function deleteSection(index) {
    if (
      !confirm(
        'Är du säker på att du vill ta bort hela sektionen och alla rätter i den?'
      )
    )
      return
    const updated = sections.filter((_, i) => i !== index)
    void saveAndExit(updated)
  }

  function moveSection(index, direction) {
    const updated = [...sections]
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= updated.length) return
    ;[updated[index], updated[targetIndex]] = [
      updated[targetIndex],
      updated[index],
    ]
    void saveAndExit(updated)
  }

  function updateSectionTitle(index, newTitle) {
    const updated = [...sections]
    updated[index].title = newTitle
    void saveAndExit(updated)
  }

  function startEditSectionTitle(index) {
    setEditingSectionIndex(index)
    setEditingSectionTitle(sections[index]?.title || '')
  }

  function cancelEditSectionTitle() {
    setEditingSectionIndex(null)
    setEditingSectionTitle('')
  }

  function saveSectionTitle(index) {
    const title = editingSectionTitle.trim()
    if (!title) return
    updateSectionTitle(index, title)
  }

  function deleteItem(sectionIndex, itemIndex) {
    if (!confirm('Ta bort rätt?')) return
    const updated = [...sections]
    updated[sectionIndex].items.splice(itemIndex, 1)
    void saveAndExit(updated)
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

    void saveAndExit(updated)
  }

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header">
        <h1>Matmeny</h1>
        <p className="text-color-muted margin-top-xs">
          Hantera sektioner och rätter.
        </p>
      </div>

      {sections.map((section, secIdx) => (
        <div
          key={secIdx}
          className="manager-card margin-bottom-xxl padding-none overflow-clip"
        >
          <div className="section-header layout-row-between">
            {editingSectionIndex === secIdx ? (
              <div className="layout-row-center gap-medium-small">
                <input
                  value={editingSectionTitle}
                  onChange={(e) => setEditingSectionTitle(e.target.value)}
                  className="section-title-input section-title-input-editing"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      saveSectionTitle(secIdx)
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      cancelEditSectionTitle()
                    }
                  }}
                />
                <button
                  onClick={() => saveSectionTitle(secIdx)}
                  className="btn-secondary small"
                  disabled={!editingSectionTitle.trim()}
                >
                  Spara
                </button>
                <button
                  onClick={cancelEditSectionTitle}
                  className="btn-secondary small danger"
                >
                  Avbryt
                </button>
              </div>
            ) : (
              <h3 className="margin-none font-title">{section.title}</h3>
            )}

            <div className="layout-row-center gap-medium-small">
              <button
                onClick={() => startEditSectionTitle(secIdx)}
                className="btn-icon"
                title="Redigera sektionsrubrik"
                disabled={editingSectionIndex !== null}
              >
                <Edit2 size={18} />
              </button>
              <button
                onClick={() => moveSection(secIdx, -1)}
                disabled={secIdx === 0}
                className={`btn-icon ${secIdx === 0 ? 'opacity-30' : ''}`}
              >
                <ChevronUp size={20} />
              </button>
              <button
                onClick={() => moveSection(secIdx, 1)}
                disabled={secIdx === sections.length - 1}
                className={`btn-icon ${secIdx === sections.length - 1 ? 'opacity-30' : ''}`}
              >
                <ChevronDown size={20} />
              </button>
              <button
                onClick={() => deleteSection(secIdx)}
                className="btn-icon text-alert margin-left-regular"
              >
                <Trash2 size={20} />
              </button>
            </div>
          </div>

          <div className="padding-large">
            {section.items.map((item, itemIdx) => (
              <div key={itemIdx} className="menu-item-row">
                <div className="flex-grow-1">
                  <div className="menu-item-name">
                    <span className="text-color-white">{item.name}</span>{' '}
                    <span className="text-color-brand margin-left-small">
                      {item.price}
                    </span>
                  </div>
                  {item.ingredients && (
                    <div className="menu-item-desc text-color-muted">
                      {item.ingredients}
                    </div>
                  )}
                  {item.addons &&
                    item.addons.map((add, ai) => (
                      <div key={ai} className="menu-item-addon">
                        + {add}
                      </div>
                    ))}
                </div>

                <div className="layout-flex gap-small margin-top-tiny">
                  <button
                    onClick={() => openEditItem(secIdx, itemIdx, item)}
                    className="btn-icon"
                    title="Redigera"
                  >
                    <Edit2 size={18} />
                  </button>
                  <button
                    onClick={() => deleteItem(secIdx, itemIdx)}
                    className="btn-icon text-alert"
                    title="Ta bort"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}

            <div className="margin-top-large">
              <button
                onClick={() => openEditItem(secIdx)}
                className="btn-secondary layout-row-center gap-small"
              >
                <PlusCircle size={16} /> Lägg till rätt
              </button>
            </div>
          </div>
        </div>
      ))}

      <div className="manager-card new-section-container">
        <input
          placeholder="Ny Sektionsrubrik (t.ex. Efterrätter)"
          value={newSectionTitle}
          onChange={(e) => setNewSectionTitle(e.target.value)}
          className="form-control flex-grow-1"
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

      {editingItem && (
        <div className="modal-overlay">
          <div
            className="manager-card modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="layout-row-between margin-bottom-large">
              <h3 className="margin-none">
                {editingItem.isNew ? 'Lägg till rätt' : 'Redigera rätt'}
              </h3>
              <button
                onClick={() => setEditingItem(null)}
                className="btn-icon text-alert"
              >
                <X size={24} />
              </button>
            </div>

            <div className="grid-gap-regular">
              <div>
                <label className="form-label">Maträtt</label>
                <input
                  value={editingItem.name}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, name: e.target.value })
                  }
                  className="form-control"
                  placeholder="T.ex. Toast Skagen"
                />
              </div>
              <div>
                <label className="form-label">Pris</label>
                <input
                  value={editingItem.price}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, price: e.target.value })
                  }
                  className="form-control"
                  placeholder="T.ex. 145kr"
                />
              </div>
              <div>
                <label className="form-label">Ingredienser / Beskrivning</label>
                <textarea
                  value={editingItem.ingredients}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      ingredients: e.target.value,
                    })
                  }
                  className="form-control"
                  rows={3}
                  placeholder="räkor - majjo - dill..."
                />
              </div>
              <div>
                <label className="form-label">Tillval (ett per rad)</label>
                <textarea
                  value={editingItem.addonsText}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      addonsText: e.target.value,
                    })
                  }
                  className="form-control monospace"
                  rows={3}
                  placeholder="Extra sås 20kr&#10;Glutenfritt bröd 10kr"
                />
              </div>
            </div>

            <div className="layout-flex gap-medium-small margin-top-large justify-content-end">
              <button
                onClick={() => setEditingItem(null)}
                className="btn-secondary danger"
              >
                Avbryt
              </button>
              <button className="btn-primary" onClick={saveItemEdit}>
                Spara
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
