import DrinkCard from '../DrinkCard'
import CmsSaveButton from './CmsSaveButton'
import CmsPageHeader from './CmsPageHeader'
import BottleList from './BottleList'
import useCmsUnsavedChanges, { confirmDiscardChanges } from '../../hooks/useCmsUnsavedChanges'
import '../../dryck.css'
import LoadError from '../LoadError'
import React, { useState, useEffect, useRef } from 'react'
import { deleteTenantItem, getBottles, saveBottle } from '../../utils/dataProvider'
import { compareBottleNames } from '../../utils/bottleData'
import { Plus, Search, Edit2, Trash2, X, Eye, History, ArrowLeft } from 'lucide-react'

// Constants
const INITIAL_FORM_STATE = {
  isActive: true,
  pris: '',
  ålder: '',
  procent: '',
  fat: '',
  rökighet: '',
  destilleri: '',
  serie: '',
  flaska: '',
  lagerantal: '',
  region: '',
  land: '',
  importör: '',
  buteljerad: '',
  buteljerare: '',
  fritext: '',
  stil: '',
}

function composeBottleName({ destilleri, serie, flaska }) {
  return [destilleri, serie, flaska]
    .map((value) => (value || '').toString().trim())
    .filter(Boolean)
    .join(' ')
}

function formatBottleAge(value) {
  const age = (value || '').toString().trim()
  return /^\d+(?:[.,]\d+)?$/.test(age) ? `${age} år` : age
}

function getLegacyBottlePart(item, destilleri, serie) {
  if (item.flaska) return item.flaska

  const currentName = (item.namn || '').toString().trim()
  const existingPrefix = composeBottleName({ destilleri, serie, flaska: '' })

  if (
    !existingPrefix ||
    !currentName.toLocaleLowerCase('sv-SE').startsWith(
      existingPrefix.toLocaleLowerCase('sv-SE')
    )
  ) {
    return currentName
  }

  return currentName.slice(existingPrefix.length).trim() || currentName
}

function buildFormData(item = {}) {
  const destilleri = item.destilleri || ''
  const serie = item.serie || ''

  return {
    ...INITIAL_FORM_STATE,
    isActive: item.isActive !== false,
    pris: item.pris ?? '',
    ålder: item.ålder || '',
    procent: item.procent || '',
    fat: item.fat || '',
    rökighet: item.rökighet || '',
    destilleri,
    serie,
    flaska: getLegacyBottlePart(item, destilleri, serie),
    lagerantal: item.lagerantal ?? '',
    region: item.region || '',
    land: item.land || '',
    importör: item.importör || '',
    buteljerad: item.buteljerad || '',
    buteljerare: item.buteljerare || '',
    fritext: item.fritext || '',
    stil: item.stil || '',
  }
}

export default function BottleManager({ onHistory, onSaved, onDeletingChange, onDirtyChange, onSavingChange, workspace = false, pageActions }) {
  const [loadState, setLoadState] = useState('loading')
  const [data, setData] = useState({ whiskey: [], rums: [] })
  const [activeTab, setActiveTab] = useState('whiskey')
  const [searchTerm, setSearchTerm] = useState('')

  // UI State
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [message, setMessage] = useState('')

  // View State
  const [expandedId, setExpandedId] = useState(null)

  // Form State
  const [formData, setFormData] = useState(INITIAL_FORM_STATE)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const pendingSave = useRef(false)
  const newItemId = useRef(null)
  const initialForm = useRef('')
  const dialogRef = useRef(null)
  const listTitle = useRef(null)
  const editorTitle = useRef(null)
  const editorOpener = useRef(null)
  const dirty = isEditorOpen && JSON.stringify(formData) !== initialForm.current
  useCmsUnsavedChanges(dirty, onDirtyChange)
  useEffect(() => { onSavingChange?.(saving) }, [saving, onSavingChange])
  useEffect(() => {
    if (!workspace || !message || deletingId !== null) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [workspace, message, deletingId])
  const hasEditingId = editingId !== null && editingId !== undefined

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const loaded = await getBottles({ activeOnly: false, admin: true })
      setData(loaded)
      setLoadState('ready')
    } catch (_err) {
      setLoadState('error')
    }
  }

  const closeEditor = () => {
    if (!pendingSave.current && confirmDiscardChanges(dirty)) setIsEditorOpen(false)
  }

  useEffect(() => {
    if (!isEditorOpen) {
      const opener = editorOpener.current
      if (opener) {
        const target = opener.isConnected && opener.getClientRects().length ? opener : listTitle.current
        target?.focus()
        editorOpener.current = null
      }
      return
    }

    if (workspace) {
      const title = editorTitle.current
      title?.focus({ preventScroll: true })
      const frame = requestAnimationFrame(() => title?.scrollIntoView({ block: 'start' }))
      return () => cancelAnimationFrame(frame)
    }

    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [isEditorOpen, workspace])

  // Filter items based on search
  const currentItems = data[activeTab] || []
  const term = (workspace ? searchTerm.trim() : searchTerm).toLocaleLowerCase('sv-SE')
  const filteredItems = !term ? currentItems : currentItems.filter((item) => {
    return (
      item.namn?.toLowerCase().includes(term) ||
      item.destilleri?.toLowerCase().includes(term) ||
      item.serie?.toLowerCase().includes(term) ||
      item.flaska?.toLowerCase().includes(term) ||
      item.buteljerad?.toString().toLowerCase().includes(term) ||
      item.buteljerare?.toLowerCase().includes(term) ||
      item.region?.toLowerCase().includes(term) ||
      item.fat?.toLowerCase().includes(term) ||
      item.fritext?.toLowerCase().includes(term)
    )
  })

  // CRUD Operations
  const handleDelete = async (event, item) => {
    event.stopPropagation()
    if (deletingId !== null || !window.confirm(`Vill du ta bort ${item.namn}?`)) return

    if (workspace) listTitle.current?.focus()
    const previousIndex = currentItems.findIndex(bottle => bottle.id === item.id)
    setDeletingId(item.id)
    onDeletingChange?.(true)
    setDeleteError('')
    setMessage(`Tar bort ${item.namn}…`)
    setData(previous => ({
      ...previous,
      [activeTab]: previous[activeTab].filter(bottle => bottle.id !== item.id),
    }))
    try {
      await deleteTenantItem(item.id, item.revision)
      setExpandedId(previous => previous === item.id ? null : previous)
      setMessage(`${item.namn} har tagits bort i dashboarden.`)
      onSaved?.()
    } catch (error) {
      setData(previous => ({
        ...previous,
        [activeTab]: [...previous[activeTab].slice(0, previousIndex), item, ...previous[activeTab].slice(previousIndex)],
      }))
      setMessage('')
      setDeleteError(error.message || 'Kunde inte ta bort flaskan.')
    } finally {
      setDeletingId(null)
      onDeletingChange?.(false)
    }
  }

  const openAddEditor = event => {
    editorOpener.current = event.currentTarget
    setMessage('')
    setEditingId(null)
    const next = buildFormData()
    initialForm.current = JSON.stringify(next)
    newItemId.current = crypto.randomUUID()
    setSaveError('')
    setFormData(next)
    setIsEditorOpen(true)
  }

  const openEditEditor = (event, item) => {
    event.stopPropagation()
    editorOpener.current = event.currentTarget
    setMessage('')
    setEditingId(item.id)
    const next = buildFormData(item)
    initialForm.current = JSON.stringify(next)
    setSaveError('')
    setFormData(next)
    setIsEditorOpen(true)
  }

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (pendingSave.current) return
    setSaveError('')
    const existingItem = hasEditingId
      ? currentItems.find((item) => item.id === editingId)
      : null
    const existingFormData = existingItem ? buildFormData(existingItem) : null
    const identityChanged = existingFormData
      ? ['destilleri', 'serie', 'flaska'].some(
          (field) =>
            formData[field].trim() !== existingFormData[field].trim()
        )
      : true
    const composedName = composeBottleName(formData)
    const bottleName =
      existingItem && !existingItem.flaska && !identityChanged
        ? existingItem.namn
        : composedName

    if (!bottleName.trim()) { setSaveError('Ange ett namn för flaskan.'); return }
    const itemToSave = {
      namn: bottleName,
      pris: Number(formData.pris),
      ålder: formData.ålder,
      procent: formData.procent,
      fat: formData.fat,
      rökighet: formData.rökighet,
      destilleri: formData.destilleri,
      serie: formData.serie,
      flaska:
        existingItem && !existingItem.flaska && !identityChanged
          ? existingItem.flaska
          : formData.flaska,
      lagerantal:
        formData.lagerantal === '' ? '' : Number(formData.lagerantal),
      region: formData.region,
      land: formData.land,
      importör: formData.importör,
      fritext: formData.fritext,
      buteljerad: formData.buteljerad,
      buteljerare: formData.buteljerare,
      stil: formData.stil,
      isActive: formData.isActive,
      id: hasEditingId ? editingId : newItemId.current,
      revision: existingItem?.revision,
    }

    pendingSave.current = true
    setSaving(true)
    try {
      const saved = await saveBottle(itemToSave, activeTab === 'whiskey' ? 'whiskey' : 'rum')
      setData(previous => {
        const updated = hasEditingId
          ? previous[activeTab].map(item => item.id === saved.id ? saved : item)
          : [saved, ...previous[activeTab]]
        return { ...previous, [activeTab]: workspace ? updated.sort(compareBottleNames) : updated }
      })
      setIsEditorOpen(false)
      if (workspace) setMessage(`${saved.namn} sparades.`)
      onSaved?.()
    } catch (error) {
      setSaveError(error.message || 'Kunde inte spara. Dina ändringar finns kvar i formuläret.')
    } finally {
      pendingSave.current = false
      setSaving(false)
    }
  }

  const editorLabel = `${hasEditingId ? 'Redigera flaska' : 'Lägg till flaska'} (${activeTab === 'whiskey' ? 'Whiskey' : 'Rom'})`

  if (loadState !== 'ready') return loadState === 'error' ? <LoadError /> : <p role="status">Laddar…</p>

  const editorForm = (
    <form onSubmit={handleSubmit}>
      {saveError && <p role="alert">{saveError}</p>}
      <fieldset disabled={saving} className="bottle-editor-fields">
        <fieldset className="bottle-editor-fields cms-bottle-field-group">
          <legend className="cms-field-section">Flaskans namn</legend>
          <div className="grid-form-2 cms-form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-1">Destilleri</label>
              <input id="bottlemanager-field-1"
                className="form-control"
                value={formData.destilleri}
                onChange={(e) =>
                  setFormData({ ...formData, destilleri: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-2">Serie</label>
              <input id="bottlemanager-field-2"
                className="form-control"
                value={formData.serie}
                onChange={(e) =>
                  setFormData({ ...formData, serie: e.target.value })
                }
              />
            </div>

            <div className="form-group span-2">
              <label className="form-label" htmlFor="bottlemanager-field-3">Flaska</label>
              <input id="bottlemanager-field-3"
                className="form-control"
                value={formData.flaska}
                onChange={(e) =>
                  setFormData({ ...formData, flaska: e.target.value })
                }
              />
            </div>

            {workspace && <p className="cms-field-help span-2">Namnet sätts samman av destilleri, serie och flaska.</p>}
          </div>
        </fieldset>
        <fieldset className="bottle-editor-fields cms-bottle-field-group">
          <legend className="cms-field-section">Pris och synlighet</legend>
          <div className="grid-form-2 cms-form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-4">Pris (kr/cl) *</label>
              <input id="bottlemanager-field-4"
                type="number"
                min="0"
                step="0.01"
                required
                className="form-control"
                value={formData.pris}
                onChange={(e) =>
                  setFormData({ ...formData, pris: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-5">Antal på lager</label>
              <input id="bottlemanager-field-5"
                type="number"
                min="0"
                step="1"
                className="form-control"
                value={formData.lagerantal}
                onChange={(e) =>
                  setFormData({ ...formData, lagerantal: e.target.value })
                }
              />
              <small className="display-block font-tiny text-color-muted margin-top-xs">
                Syns enbart för er
              </small>
            </div>

            <label className="span-2 cms-checkbox">
              <input type="checkbox" checked={workspace ? !formData.isActive : formData.isActive}
                onChange={event => setFormData({ ...formData, isActive: workspace ? !event.target.checked : event.target.checked })} />
              {workspace ? 'Dölj i den publika dryckeslistan' : 'Visa i den publika dryckeslistan'}
            </label>
          </div>
        </fieldset>
        <fieldset className="bottle-editor-fields cms-bottle-field-group">
          <legend className="cms-field-section">Flaskdetaljer</legend>
          <div className="grid-form-2 cms-form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-6">Ålder</label>
              <input id="bottlemanager-field-6"
                className="form-control"
                placeholder="t.ex. 12 år"
                value={formData.ålder}
                onChange={(e) =>
                  setFormData({ ...formData, ålder: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-7">Procent (ABV)</label>
              <input id="bottlemanager-field-7"
                className="form-control"
                placeholder="t.ex. 40 %vol"
                value={formData.procent}
                onChange={(e) =>
                  setFormData({ ...formData, procent: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-8">Fat (Cask)</label>
              <input id="bottlemanager-field-8"
                className="form-control"
                value={formData.fat}
                onChange={(e) =>
                  setFormData({ ...formData, fat: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-9">Rökighet</label>
              <input id="bottlemanager-field-9"
                className="form-control"
                value={formData.rökighet}
                onChange={(e) =>
                  setFormData({ ...formData, rökighet: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-10">Region</label>
              <input id="bottlemanager-field-10"
                className="form-control"
                value={formData.region}
                onChange={(e) =>
                  setFormData({ ...formData, region: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-11">Land</label>
              <input id="bottlemanager-field-11"
                className="form-control"
                value={formData.land}
                onChange={(e) =>
                  setFormData({ ...formData, land: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-12">Stil</label>
              <input id="bottlemanager-field-12"
                className="form-control"
                value={formData.stil}
                onChange={(e) =>
                  setFormData({ ...formData, stil: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-13">Buteljerad (år)</label>
              <input id="bottlemanager-field-13"
                type="number"
                className="form-control"
                value={formData.buteljerad}
                onChange={(e) =>
                  setFormData({ ...formData, buteljerad: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-14">Buteljerare</label>
              <input id="bottlemanager-field-14"
                className="form-control"
                value={formData.buteljerare}
                onChange={(e) =>
                  setFormData({ ...formData, buteljerare: e.target.value })
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bottlemanager-field-15">Fritext</label>
              <input id="bottlemanager-field-15"
                className="form-control"
                value={formData.fritext}
                onChange={(e) =>
                  setFormData({ ...formData, fritext: e.target.value })
                }
              />
            </div>
          </div>
        </fieldset>
        <div className="cms-form-actions layout-flex gap-medium-small justify-content-end">
          <button
            type="button"
            className="btn-secondary"
            onClick={closeEditor}
          >
            Avbryt
          </button>
          <CmsSaveButton saving={saving} />
        </div>
      </fieldset>
    </form>
  )

  return (
    <div className="admin-content-area max-width-container">
      {workspace ? <BottleList
        visible={!isEditorOpen} titleRef={listTitle} activeTab={activeTab} categorySize={currentItems.length}
        searchTerm={searchTerm} items={filteredItems} expandedId={expandedId} deleting={deletingId !== null}
        onCategoryChange={setActiveTab} onSearch={setSearchTerm} onPreview={toggleExpand}
        onAdd={openAddEditor} onEdit={openEditEditor} onHistory={onHistory} onDelete={handleDelete}
        deleteError={deleteError} status={message} formatAge={formatBottleAge} pageActions={pageActions}
      /> : <>
        <div className="admin-page-header layout-row-between">
          <h1>Dryckeshanterare</h1>
          <div className="tab-group">
            <button
              className={`tab-btn ${activeTab === 'whiskey' ? 'active' : ''}`}
              onClick={() => setActiveTab('whiskey')}
            >
              Whiskey ({data.whiskey.length})
            </button>
            <button
              className={`tab-btn ${activeTab === 'rums' ? 'active' : ''}`}
              onClick={() => setActiveTab('rums')}
            >
              Rom ({data.rums.length})
            </button>
          </div>
        </div>

        <div className="search-bar-row" role="search">
          <Search size={20} color="#666" />
          <input
            type="text"
            className="search-input-field"
            aria-label="Sök flaskor"
            placeholder="Sök på destilleri, serie, flaska, extra info..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button
            type="button"
            className="btn-primary layout-row-center gap-small"
            onClick={openAddEditor}
          >
            <Plus size={18} />
            Lägg till ny
          </button>
        </div>

        <div role="status">{message}</div>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="manager-grid list-view">
          {filteredItems.map((item) => {
            const isExpanded = expandedId === item.id
            const summaryMetadata = [
              formatBottleAge(item.ålder),
              item.procent,
              item.pris !== undefined && item.pris !== null && item.pris !== ''
                ? `${item.pris} kr/cl`
                : '',
              item.lagerantal !== undefined &&
              item.lagerantal !== null &&
              item.lagerantal !== ''
                ? `Antal på lager: ${item.lagerantal}`
                : '',
            ]
              .filter(Boolean)
              .join(' • ')

            return (
              <div
                key={item.id}
                className={`manager-card cursor-pointer ${isExpanded ? 'card-active' : ''}`}
                onClick={() => toggleExpand(item.id)}
              >
                <div className="bottle-summary">
                  <h2 className="margin-none font-title">{item.namn}</h2>
                  <div className="bottle-summary-meta text-color-muted font-small">
                    {summaryMetadata}
                  </div>
                </div>

                {isExpanded && (
                  <div className="bottle-public-preview cms-public-preview" onClick={event => event.stopPropagation()}>
                    <p>Förhandsvisning av den publika dryckeslistan</p>
                    <ul className="dryck-list"><DrinkCard item={item} defaultExpanded /></ul>
                  </div>
                )}

                <div className="card-actions-bottom">
                  <button aria-label="Förhandsgranska"
                    type="button"
                    className="btn-icon"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleExpand(item.id)
                    }}
                    title="Förhandsgranska"
                  >
                    <Eye size={18} />
                  </button>
                  <button aria-label="Redigera"
                    type="button"
                    className="btn-icon cms-row-edit"
                    onClick={(e) => openEditEditor(e, item)}
                    title="Redigera"
                  >
                    <Edit2 size={16} aria-hidden="true" /><span className="cms-row-action-label">Redigera</span>
                  </button>
                  {onHistory && <button type="button" className="btn-icon" aria-label="Historik"
                    onClick={event => { event.stopPropagation(); onHistory(item) }} title="Historik"><History size={18} /></button>}
                  <button aria-label="Ta bort"
                    type="button"
                    className="btn-icon text-alert"
                    disabled={deletingId !== null}
                    onClick={(e) => handleDelete(e, item)}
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
      </>}

      {isEditorOpen && (workspace ? <section className="cms-bottle-editor" aria-label={editorLabel}>
        <CmsPageHeader title={editorLabel} titleRef={editorTitle}>
          <button type="button" className="cms-back-button" disabled={saving} onClick={closeEditor}>
            <ArrowLeft size={16} aria-hidden="true" /> Dryckeslista
          </button>
        </CmsPageHeader>
        <div className="manager-card cms-editor-card">{editorForm}</div>
      </section> : <dialog ref={dialogRef} className="bottle-editor-dialog" aria-labelledby="bottle-editor-title"
        onCancel={event => { event.preventDefault(); closeEditor() }}>
        <div className="manager-card modal-content large cms-editor-card">
          <div className="layout-row-between editor-header cms-editor-header">
            <h2 id="bottle-editor-title" className="margin-none">{editorLabel}</h2>
            <button type="button" aria-label="Stäng" className="btn-icon text-alert" onClick={closeEditor}>
              <X size={24} aria-hidden="true" />
            </button>
          </div>
          {editorForm}
        </div>
      </dialog>)}
    </div>
  )
}
