import useCmsSectionRead from '../../hooks/useCmsSectionRead'
import useCmsOperations from '../../hooks/useCmsOperations'
import { useCmsConfirm, useCmsDiscard } from './CmsConfirmation'
import { useCmsWriteLock } from './cmsWriteLock'
import DrinkCard from '../DrinkCard'
import { focusCmsWorkspaceTarget } from '../../utils/cmsWorkspaceFocus'
import CmsSaveButton from './CmsSaveButton'
import CmsWorkspaceHeader from './CmsWorkspaceHeader'
import BottleList from './BottleList'
import useCmsUnsavedChanges from '../../hooks/useCmsUnsavedChanges'
import '../../dryck.css'
import LoadError from '../LoadError'
import React, { useState, useEffect, useRef } from 'react'
import { deleteTenantItem, getBottles, saveBottle } from '../../utils/dataProvider'
import { compareBottleNames } from '../../utils/bottleData'
import { Plus, Search, Edit2, Trash2, X, Eye, History } from 'lucide-react'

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

function mergeBottleUpdates(previous, changes) {
  return Object.fromEntries(Object.entries(previous).map(([category, rows]) => [
    category, [...rows.filter(row => !changes.some(([id]) => id === row.id)),
      ...changes.flatMap(([id, groups]) => groups[category].filter(row => row.id === id))].sort(compareBottleNames),
  ]))
}

export default function BottleManager({ onHistory, onSaved, onDeletingChange, onDirtyChange, onSavingChange, workspace = false, pageActions, bottleUpdates, restoring, hosted, reload, onReadRevision }) {
  const confirm = useCmsConfirm()
  const confirmDiscardChanges = useCmsDiscard()
  const writeLock = useCmsWriteLock()
  const [loadState, setLoadState] = useState('loading')
  const [data, setData] = useState({ whiskey: [], rums: [] })
  const [activeTab, setActiveTab] = useState('whiskey')
  const [searchTerm, setSearchTerm] = useState('')

  // UI State
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [pendingIds, setPendingIds] = useState({})
  const pendingMutations = useRef(new Set())
  const operations = useCmsOperations()
  const seenUpdates = useRef(bottleUpdates)
  const updatesDuringLoad = useRef(new Map())
  const editBase = useRef(null)
  const [failedDrafts, setFailedDrafts] = useState({})
  const mutationLock = id => !!pendingIds[id] || !!restoring?.['bottles/' + id] ||
    (hosted && operations.some(entry => entry.scope === 'bottles/' + id))
  function setPending(id, action) {
    if (action) pendingMutations.current.add(id)
    else pendingMutations.current.delete(id)
    setPendingIds(previous => {
      const next = { ...previous }
      if (action) next[id] = action
      else delete next[id]
      return next
    })
  }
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
  const dirty = Object.keys(failedDrafts).length > 0 || (isEditorOpen && JSON.stringify(formData) !== initialForm.current)
  useCmsUnsavedChanges(dirty, onDirtyChange)
  const pendingActions = Object.values(pendingIds)
  const anySaving = saving || pendingActions.includes('save')
  const anyDeleting = pendingActions.includes('delete')
  useEffect(() => { onSavingChange?.(anySaving) }, [anySaving, onSavingChange])
  useEffect(() => { onDeletingChange?.(anyDeleting) }, [anyDeleting, onDeletingChange])
  useEffect(() => {
    const changed = Object.entries(bottleUpdates || {}).filter(([id, groups]) => seenUpdates.current?.[id] !== groups)
    seenUpdates.current = bottleUpdates
    if (!changed.length) return
    if (loadState === 'loading') {
      for (const [id, groups] of changed) updatesDuringLoad.current.set(id, groups)
    } else setData(previous => mergeBottleUpdates(previous, changed))
  }, [bottleUpdates, loadState])
  useEffect(() => {
    if (!workspace || !message || anyDeleting) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [workspace, message, anyDeleting])
  const hasEditingId = editingId !== null && editingId !== undefined

  useCmsSectionRead({
    reload, blocked: isEditorOpen || anySaving || anyDeleting, onReadRevision,
    load: signal => getBottles({ activeOnly: false, admin: true, signal }),
    apply: loaded => {
      const updates = [...updatesDuringLoad.current]
      updatesDuringLoad.current.clear()
      setData(updates.length ? mergeBottleUpdates(loaded, updates) : loaded)
      setLoadState('ready')
    },
    fail: () => setLoadState(current => current === 'ready' ? current : 'error'),
  })

  const closeEditor = async () => {
    if (!pendingSave.current && await confirmDiscardChanges(JSON.stringify(formData) !== initialForm.current)) setIsEditorOpen(false)
  }

  useEffect(() => {
    if (!isEditorOpen) {
      const opener = editorOpener.current
      if (opener) {
        const target = opener.isConnected && opener.getClientRects().length ? opener : listTitle.current
        focusCmsWorkspaceTarget(target)
        editorOpener.current = null
      }
      return
    }

    if (workspace) return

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
    if (writeLock || mutationLock(item.id) || pendingMutations.current.has(item.id) || (!workspace && anyDeleting)) return
    const opener = event.currentTarget
    if (!await confirm(`Vill du ta bort ${item.namn}?`) || pendingMutations.current.has(item.id)) return
    setPending(item.id, 'delete')
    if (workspace) requestAnimationFrame(() => {
      if (document.activeElement === opener || document.activeElement === document.body) {
        focusCmsWorkspaceTarget(listTitle.current)
      }
    })
    setDeleteError('')
    setMessage(`Tar bort ${item.namn}…`)
    const omitBottle = previous => Object.fromEntries(Object.entries(previous).map(([category, rows]) => [
      category, rows.filter(bottle => bottle.id !== item.id),
    ]))
    if (!workspace) setData(omitBottle)
    try {
      await deleteTenantItem(item.id, item.revision, workspace ? AbortSignal.timeout(60000) : undefined, item.namn)
      if (workspace) setData(omitBottle)
      setExpandedId(previous => previous === item.id ? null : previous)
      setMessage(`${item.namn} har tagits bort i dashboarden.`)
      onSaved?.()
    } catch (error) {
      setMessage('')
      if (!error.unconfirmed) setDeleteError(error.message)
      if (!workspace) {
        try {
          const groups = await getBottles({ activeOnly: false, admin: true })
          setData(previous => mergeBottleUpdates(previous, [[item.id, groups]]))
        } catch { setDeleteError('Borttagningen kunde inte bekräftas.') }
      }
    } finally { setPending(item.id, null) }
  }

  const openAddEditor = event => {
    editorOpener.current = event.currentTarget
    setMessage('')
    setEditingId(null)
    editBase.current = null
    const next = buildFormData()
    initialForm.current = JSON.stringify(next)
    newItemId.current = crypto.randomUUID()
    setSaveError('')
    setFormData(next)
    setIsEditorOpen(true)
  }

  const openEditEditor = (event, item) => {
    event.stopPropagation()
    if (mutationLock(item.id)) return
    editorOpener.current = event.currentTarget
    setMessage('')
    editBase.current = item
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
    const id = hasEditingId ? editingId : newItemId.current
    if (writeLock || pendingSave.current || mutationLock(id) || pendingMutations.current.has(id)) return
    setSaveError('')
    const existingItem = editBase.current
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
      id,
      revision: existingItem?.revision,
    }

    const draft = { formData, base: existingItem, category: activeTab, initial: initialForm.current }
    setPending(id, 'save')
    if (workspace) {
      setIsEditorOpen(false)
      setMessage(`Sparar ${bottleName}…`)
      setFailedDrafts(previous => {
        const next = { ...previous }
        delete next[id]
        return next
      })
    } else {
      pendingSave.current = true
      setSaving(true)
    }
    try {
      const saved = await saveBottle(itemToSave, activeTab === 'whiskey' ? 'whiskey' : 'rum')
      setData(previous => {
        const updated = hasEditingId
          ? previous[activeTab].map(item => item.id === saved.id ? saved : item)
          : [saved, ...previous[activeTab]]
        return { ...previous, [activeTab]: workspace ? updated.sort(compareBottleNames) : updated }
      })
      if (!workspace) setIsEditorOpen(false)
      if (workspace) setMessage(`${saved.namn} sparades.`)
      onSaved?.()
    } catch (error) {
      if (workspace) {
        setMessage('')
        setFailedDrafts(previous => ({ ...previous, [id]: { ...draft, name: bottleName, error: error.unconfirmed ? undefined : error.message } }))
      } else setSaveError(error.message || 'Kunde inte spara. Dina ändringar finns kvar i formuläret.')
    } finally {
      setPending(id, null)
      pendingSave.current = false
      setSaving(false)
    }
  }

  function reopenDraft(id, draft, event) {
    if (mutationLock(id)) return
    editorOpener.current = event.currentTarget
    editBase.current = draft.base
    initialForm.current = draft.initial
    newItemId.current = id
    setEditingId(draft.base?.id ?? null)
    setActiveTab(draft.category)
    setFormData(draft.formData)
    setSaveError(draft.error)
    setIsEditorOpen(true)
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
          <CmsSaveButton saving={saving} disabled={mutationLock(editingId || newItemId.current)} />
        </div>
      </fieldset>
    </form>
  )

  return (
    <div className="admin-content-area max-width-container">
      {workspace && !isEditorOpen && Object.entries(failedDrafts).map(([id, draft]) => <div key={id} className="manager-card">
        <p role="status">{draft.name} · {draft.error || 'Utkastet är kvar.'}</p>
        <div className="cms-form-actions">
          <button type="button" className="btn-secondary" disabled={mutationLock(id)} onClick={event => reopenDraft(id, draft, event)}>Öppna utkastet</button>
          <button type="button" className="btn-secondary" onClick={async () => {
            if (!await confirmDiscardChanges(true)) return
            setFailedDrafts(previous => {
              const next = { ...previous }
              delete next[id]
              return next
            })
          }}>Ta bort utkastet</button>
        </div>
      </div>)}
      {workspace ? <BottleList
        visible={!isEditorOpen} titleRef={listTitle} activeTab={activeTab} categorySize={currentItems.length}
        searchTerm={searchTerm} items={filteredItems} expandedId={expandedId} isLocked={mutationLock} pendingAction={id => pendingIds[id]} deleteBlocked={!!writeLock}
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
                    disabled={anyDeleting || mutationLock(item.id)}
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
        <CmsWorkspaceHeader title={editorLabel} titleRef={editorTitle} busy={saving} onBack={closeEditor} />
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
