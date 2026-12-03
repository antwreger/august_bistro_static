import CmsDialog from './CmsDialog'
import React, { useState, useEffect, useRef } from 'react'
import { loadMenu, saveMenu } from '../../utils/dataProvider'
import {
  Trash2,
  Edit2,
  PlusCircle,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react'

export default function FoodMenuManager({ onSaved, onDeletingChange }) {
  const revision = useRef(null)
  const [saveError, setSaveError] = useState('')
  const [removalMessage, setRemovalMessage] = useState('')
  const [sections, setSections] = useState([])
  const [loadState, setLoadState] = useState('loading')
  const [retry, setRetry] = useState(0)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const itemTrigger = useRef(null)
  const [editingItem, setEditingItem] = useState(null)
  const [editingSectionIndex, setEditingSectionIndex] = useState(null)
  const [editingSectionTitle, setEditingSectionTitle] = useState('')
  const [newSectionTitle, setNewSectionTitle] = useState('')

  useEffect(() => {
    let active = true

    setLoadState('loading')
    loadMenu({ admin: true })
      .then((rows) => {
        if (active) { revision.current = rows.revision; setSections(rows); setLoadState('ready') }
      })
      .catch(() => {
        if (active) setLoadState('error')
      })

    return () => {
      active = false
    }
  }, [retry])

  async function saveAndExit(newSections, removal = '') {
    if (loadState !== 'ready' || savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    if (removal) {
      setRemovalMessage(removal)
      onDeletingChange?.(true)
      setSections(newSections)
    }
    try {
      setSaveError('')
      const saved = await saveMenu(newSections, { revision: revision.current })
      revision.current = saved.revision
      setSections(saved)
      onSaved?.()
      setEditingItem(null)
      setEditingSectionIndex(null)
      setEditingSectionTitle('')
      return true
    } catch (err) {
      console.error('Failed to save menu', err)
      if (removal) setSections(sections)
      setSaveError(err.message || 'Kunde inte spara. Dina ändringar finns kvar.')
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
      if (removal) {
        setRemovalMessage('')
        onDeletingChange?.(false)
      }
    }
  }

  async function addSection() {
    if (!newSectionTitle.trim()) return
    const newSec = {
      id: crypto.randomUUID(),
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
    if (savingRef.current) return
    if (!window.confirm(`Vill du ta bort sektionen ”${sections[index].title}” och alla rätter i den?`)) return
    const updated = sections.filter((_, sectionIndex) => sectionIndex !== index)
    void saveAndExit(updated, 'Tar bort sektionen…')
  }

  function moveSection(index, direction) {
    const updated = sections.map(section => ({ ...section, items: [...section.items] }))
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= updated.length) return
    ;[updated[index], updated[targetIndex]] = [
      updated[targetIndex],
      updated[index],
    ]
    void saveAndExit(updated)
  }

  function updateSectionTitle(index, newTitle) {
    const updated = sections.map(section => ({ ...section, items: [...section.items] }))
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
    if (savingRef.current) return
    const item = sections[sectionIndex].items[itemIndex]
    if (!window.confirm(`Vill du ta bort ”${item.name}”?`)) return
    const updated = sections.map(section => ({ ...section, items: [...section.items] }))
    updated[sectionIndex].items.splice(itemIndex, 1)
    void saveAndExit(updated, 'Tar bort rätten…')
  }

  function openEditItem(event, sectionIndex, itemIndex, item = null) {
    itemTrigger.current = event.currentTarget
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
    const updated = sections.map(section => ({ ...section, items: [...section.items] }))
    const secIdx = editingItem.sectionIndex

    // Convert addons text back to array
    const addonsArray = editingItem.addonsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)

    const newItem = {
      id: editingItem.id || crypto.randomUUID(),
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

  if (loadState !== 'ready') return (
    <div className="admin-content-area">
      <h1>Matmeny</h1>
      <p role="status">{loadState === 'error' ? 'Kunde inte ladda matmenyn. Försök igen innan du redigerar.' : 'Laddar matmenyn…'}</p>
      {loadState === 'error' && <button onClick={() => setRetry(n => n + 1)}>Försök igen</button>}
    </div>
  )
  return (
    <fieldset disabled={saving} className="admin-content-area max-width-container menu-editor">
      <div className="admin-page-header">
        <h1>Matmeny</h1>
        <p className="text-color-muted margin-top-xs">
          Hantera sektioner och rätter.
        </p>
      </div>

      <div role="status">{removalMessage}</div>
      {saveError && <p role="alert">{saveError}</p>}
      {sections.map((section, secIdx) => (
        <div
          key={section.id ?? secIdx}
          className="manager-card cms-menu-section margin-bottom-xxl padding-none overflow-clip"
        >
          <div className="section-header layout-row-between">
            {!removalMessage && editingSectionIndex === secIdx ? (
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
              <h2 className="margin-none font-title">{section.title}</h2>
            )}

            <div className="layout-row-center gap-medium-small">
              <button aria-label="Redigera sektionsrubrik"
                onClick={() => startEditSectionTitle(secIdx)}
                className="btn-icon"
                title="Redigera sektionsrubrik"
                disabled={editingSectionIndex !== null}
              >
                <Edit2 size={18} />
              </button>
              <button aria-label="Flytta upp"
                onClick={() => moveSection(secIdx, -1)}
                disabled={secIdx === 0}
                className={`btn-icon ${secIdx === 0 ? 'opacity-30' : ''}`}
              >
                <ChevronUp size={20} />
              </button>
              <button aria-label="Flytta ner"
                onClick={() => moveSection(secIdx, 1)}
                disabled={secIdx === sections.length - 1}
                className={`btn-icon ${secIdx === sections.length - 1 ? 'opacity-30' : ''}`}
              >
                <ChevronDown size={20} />
              </button>
              <button aria-label="Ta bort"
                onClick={() => deleteSection(secIdx)}
                className="btn-icon text-alert margin-left-regular"
              >
                <Trash2 size={20} />
              </button>
            </div>
          </div>

          <div className="padding-large">
            {section.items.map((item, itemIdx) => (
              <div key={item.id ?? itemIdx} className="menu-item-row">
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
                  <button aria-label="Redigera"
                    onClick={event => openEditItem(event, secIdx, itemIdx, item)}
                    className="btn-icon"
                    title="Redigera"
                  >
                    <Edit2 size={18} />
                  </button>
                  <button aria-label="Ta bort"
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
                onClick={event => openEditItem(event, secIdx)}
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
        <CmsDialog titleId="dish-editor-title" onClose={() => setEditingItem(null)}
          opener={itemTrigger.current} busy={saving}>
          <div className="manager-card modal-content cms-editor-card cms-dish-editor">
            <div className="layout-row-between editor-header cms-editor-header">
              <h2 id="dish-editor-title" className="margin-none">
                {editingItem.isNew ? 'Lägg till rätt' : 'Redigera rätt'}
              </h2>
              <button type="button" aria-label="Stäng" disabled={saving}
                onClick={() => setEditingItem(null)}
                className="btn-icon"
              >
                <X size={24} />
              </button>
            </div>

            {saveError && <p role="alert">{saveError}</p>}
            <form onSubmit={event => { event.preventDefault(); saveItemEdit() }}>
              <div className="grid-gap-regular">
                <div>
                  <label className="form-label" htmlFor="foodmenumanager-field-1">Maträtt</label>
                  <input id="foodmenumanager-field-1"
                    value={editingItem.name}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, name: e.target.value })
                    }
                    className="form-control"
                    placeholder="T.ex. Toast Skagen"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="foodmenumanager-field-2">Pris</label>
                  <input id="foodmenumanager-field-2"
                    value={editingItem.price}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: e.target.value })
                    }
                    className="form-control"
                    placeholder="T.ex. 145kr"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="foodmenumanager-field-3">Ingredienser / Beskrivning</label>
                  <textarea id="foodmenumanager-field-3"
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
                  <label className="form-label" htmlFor="foodmenumanager-field-4">Tillval (ett per rad)</label>
                  <textarea id="foodmenumanager-field-4"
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

              <div className="cms-form-actions layout-flex gap-medium-small margin-top-large justify-content-end">
                <button type="button" disabled={saving}
                  onClick={() => setEditingItem(null)}
                  className="btn-secondary"
                >
                  Avbryt
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Sparar…' : 'Spara'}
                </button>
              </div>
            </form>
          </div>
        </CmsDialog>
      )}
    </fieldset>
  )
}
