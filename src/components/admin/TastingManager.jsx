import CmsEditorLayout from './CmsEditorLayout'
import CmsDialog from './CmsDialog'
import CmsSaveButton from './CmsSaveButton'
import LoadError from '../LoadError'
import React, { useState, useEffect, useRef } from 'react'
import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'
import {
  loadTastings,
  saveTastings,
  uploadCmsImage,
} from '../../utils/dataProvider'
import {
  TEMP_DB_THUMBNAIL_IMAGE_OPTIONS,
  optimizeImageSource,
} from '../../utils/imageProcessing'
import { sanitizeRichTextHtml } from '../../utils/sanitizeHtml'
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Calendar,
  Users,
  Upload,
  Eye,
} from 'lucide-react'

const INITIAL_FORM = {
  title: '',
  date: '',
  time: '',
  excerpt: '',
  details: '',
  price: '',
  spots: '',
  thumbnail: '',
}

const DATA_IMAGE_SOURCE_PATTERN =
  /^data:image\/(?:avif|gif|jpeg|jpg|png|webp);base64,/i

const TIME_OPTIONS = Array.from({ length: 24 * 4 }, (_, index) => {
  const hours = Math.floor(index / 4)
    .toString()
    .padStart(2, '0')
  const minutes = ((index % 4) * 15).toString().padStart(2, '0')
  return `${hours}:${minutes}`
})

const TASTING_EDITOR_MODULES = {
  toolbar: [
    [{ header: [1, 2, false] }],
    ['bold', 'italic', 'underline', 'strike', 'blockquote'],
    [
      { list: 'ordered' },
      { list: 'bullet' },
      { indent: '-1' },
      { indent: '+1' },
    ],
    ['link'],
    ['clean'],
  ],
}

const TASTING_EDITOR_FORMATS = [
  'header',
  'bold',
  'italic',
  'underline',
  'strike',
  'blockquote',
  'list',
  'indent',
  'link',
]

export default function TastingManager({ onSaved, onDeletingChange }) {
  const revision = useRef(null), pending = useRef(false), newItemId = useRef(null)
  const [removing, setRemoving] = useState(false)
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState('')
  const uploads = useRef(0)
  const [uploading, setUploading] = useState(false)
  const [items, setItems] = useState([])
  const [loadState, setLoadState] = useState('loading')

  // "Add Mode" uses a modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const addTrigger = useRef(null)

  // "Edit Mode"
  const [editingId, setEditingId] = useState(null)

  // "Preview Mode" (Viewing details in list)
  const [expandedId, setExpandedId] = useState(null)

  const [formData, setFormData] = useState(INITIAL_FORM)
  const hasEditingId = editingId !== null && editingId !== undefined

  useEffect(() => {
    let active = true

    loadTastings({ admin: true })
      .then((rows) => {
        if (active) { revision.current = rows.revision; setItems(rows); setLoadState('ready') }
      })
      .catch(() => {
        if (active) setLoadState('error')
      })

    return () => {
      active = false
    }
  }, [])

  const handleSave = async (newData) => {
    try {
      const savedItems = await saveTastings(newData, { revision: revision.current })
      revision.current = savedItems.revision; setItems(savedItems); onSaved?.()
      return true
    } catch (err) {
      console.error('Failed to save tastings', err)
      setSaveError(err.message || 'Kunde inte spara. Dina ändringar finns kvar.')
      return false
    }
  }

  const handleDelete = async (event, item) => {
    event.stopPropagation()
    if (pending.current || uploads.current) return
    if (!window.confirm(`Vill du ta bort ”${item.title}”?`)) return
    pending.current = true; setSaving(true); setSaveError('')
    setRemoving(true)
    onDeletingChange?.(true)
    const updated = items.filter(tasting => tasting.id !== item.id)
    setItems(updated)
    setExpandedId(null)
    try {
      if (!(await handleSave(updated))) {
        setItems(items)
        setExpandedId(expandedId)
      }
    } finally {
      pending.current = false
      setSaving(false)
      setRemoving(false)
      onDeletingChange?.(false)
    }
  }

  // --- Add Handling ---
  const openAdd = event => {
    addTrigger.current = event.currentTarget
    newItemId.current = crypto.randomUUID(); setSaveError('')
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
      time: item.time || '',
      spots: item.spots || '',
      price: item.price || '',
    })
  }

  const cancelInlineEdit = () => {
    setEditingId(null)
    setFormData(INITIAL_FORM)
  }

  const toggleExpand = (id) => {
    if (hasEditingId) return // Don't toggle if editing
    setExpandedId(expandedId === id ? null : id)
  }

  // Shared Submit
  const submitForm = async (e) => {
    e.preventDefault()

    let thumbnail = formData.thumbnail
    const details = sanitizeRichTextHtml(formData.details)
    const detailsText = new window.DOMParser()
      .parseFromString(details, 'text/html')
      .body.textContent.trim()

    if (!detailsText) {
      window.alert('Beskrivning måste fyllas i.')
      return
    }

    try {
      if (DATA_IMAGE_SOURCE_PATTERN.test(thumbnail)) {
        const optimized = await optimizeImageSource(
          thumbnail,
          TEMP_DB_THUMBNAIL_IMAGE_OPTIONS
        )
        thumbnail = await uploadCmsImage(optimized.blob, 'tastings')
      }
    } catch (err) {
      console.error('Failed to upload tasting thumbnail', err)
      window.alert('Kunde inte ladda upp bilden.')
      return
    }

    const newItem = {
      ...formData,
      details,
      thumbnail,
      id: hasEditingId ? editingId : newItemId.current,
      spots: Number(formData.spots),
      price: Number(formData.price),
    }

    if (hasEditingId) {
      const didSave = await handleSave(
        items.map((i) => (i.id === editingId ? newItem : i))
      )
      if (didSave) {
        setEditingId(null)
      }
    } else {
      const didSave = await handleSave([newItem, ...items])
      if (didSave) {
        setIsAddModalOpen(false)
      }
    }
  }

  const handleSubmit = async event => {
    event.preventDefault(); if (pending.current || uploads.current) return
    pending.current = true; setSaving(true); setSaveError('')
    try { await submitForm(event) } finally { pending.current = false; setSaving(false) }
  }

  // Form rendering (left side of edit view or inside modal)
  const renderTastingForm = (onCancel) => {
    const handleImageUpload = async (e) => {
      const file = e.target.files?.[0]
      e.target.value = ''

      if (!file) {
        return
      }

      uploads.current += 1; setUploading(true)
      try {
        const optimized = await optimizeImageSource(
          file,
          TEMP_DB_THUMBNAIL_IMAGE_OPTIONS
        )
        const imageUrl = await uploadCmsImage(optimized.blob, 'tastings')

        setFormData((current) => ({
          ...current,
          thumbnail: imageUrl,
        }))
      } catch (err) {
        console.error('Failed to prepare tasting thumbnail', err)
        setSaveError(err.message || 'Kunde inte förbereda bilden för uppladdning.')
      } finally { uploads.current -= 1; setUploading(uploads.current > 0) }
    }

    return (
      <form onSubmit={handleSubmit} className="grid-form-2 cms-form-grid">
        {saveError && <p role="alert" className="span-2">{saveError}</p>}
        <h3 className="cms-field-section span-2">Tillfälle</h3>
        <div className="form-group span-2">
          <label className="form-label" htmlFor="tastingmanager-field-1">Titel</label>
          <input disabled={saving} id="tastingmanager-field-1"
            required
            className="form-control"
            value={formData.title}
            onChange={(e) =>
              setFormData({ ...formData, title: e.target.value })
            }
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="tastingmanager-field-2">Datum</label>
          <input disabled={saving} id="tastingmanager-field-2"
            type="date"
            required
            className="form-control"
            value={formData.date}
            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="tastingmanager-field-3">Tid</label>
          <select disabled={saving} id="tastingmanager-field-3"
            required
            className="form-control"
            value={formData.time}
            onChange={(e) => setFormData({ ...formData, time: e.target.value })}
          >
            <option value="" disabled>
              Välj tid
            </option>
            {TIME_OPTIONS.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="tastingmanager-field-4">Pris (kr)</label>
          <input disabled={saving} id="tastingmanager-field-4"
            type="number"
            required
            className="form-control"
            value={formData.price}
            onChange={(e) =>
              setFormData({ ...formData, price: e.target.value })
            }
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="tastingmanager-field-5">Platser</label>
          <input disabled={saving} id="tastingmanager-field-5"
            type="number"
            required
            className="form-control"
            value={formData.spots}
            onChange={(e) =>
              setFormData({ ...formData, spots: e.target.value })
            }
          />
        </div>

        <h3 className="cms-field-section span-2">Innehåll</h3>
        <div className="form-group span-2">
          <span className="form-label">Bild</span>
          <div className="cms-image-field">
            {formData.thumbnail && <img className="cms-image-thumb" src={formData.thumbnail} alt="" />}
            <div className="cms-image-actions">
              <label className="upload-box-label cms-image-select">
                <Upload size={16} aria-hidden="true" />
                {formData.thumbnail ? 'Byt bild' : 'Ladda upp bild'}
                <input type="file" disabled={saving || uploading} onChange={handleImageUpload}
                  accept="image/*" />
              </label>
              {formData.thumbnail && (
                <button disabled={saving || uploading} type="button" className="btn-secondary danger"
                  onClick={() => setFormData(current => ({ ...current, thumbnail: '' }))}>
                  <Trash2 size={16} aria-hidden="true" />
                  Ta bort bild
                </button>
              )}
              {uploading && <p role="status" className="cms-field-help">Bearbetar bilden…</p>}
            </div>
          </div>
        </div>

        <div className="form-group span-2">
          <label className="form-label" htmlFor="tastingmanager-field-6">Kort utdrag</label>
          <textarea disabled={saving} id="tastingmanager-field-6"
            required
            className="form-control"
            rows={3}
            maxLength={150}
            value={formData.excerpt}
            onChange={(e) =>
              setFormData({ ...formData, excerpt: e.target.value })
            }
          />
        </div>

        <div className="form-group span-2">
          <span className="form-label" id="tasting-editor-label">Beskrivning</span>
          <div className="quill-wrapper" role="group" aria-labelledby="tasting-editor-label">
            <ReactQuill
              readOnly={saving}
              theme="snow"
              modules={TASTING_EDITOR_MODULES}
              formats={TASTING_EDITOR_FORMATS}
              value={formData.details}
              onChange={(details) =>
                setFormData((current) => ({ ...current, details }))
              }
              className="quill-editor-custom"
            />
          </div>
        </div>

        <div className="span-2 cms-form-actions layout-flex gap-medium-small justify-content-end">
          <button disabled={saving || uploading}
            type="button"
            className="btn-secondary"
            onClick={onCancel}
          >
            Avbryt
          </button>
          <CmsSaveButton saving={saving} disabled={uploading} />
        </div>
      </form>
    )
  }

  // Live preview rendering
  const renderLivePreview = () => (
    <div className="preview-card-mock">
      {formData.thumbnail && (
        <img
          src={formData.thumbnail}
          alt=""
          className="preview-image"
        />
      )}
      <div className="preview-card-body">
        <h2 className="preview-title">{formData.title || 'Titel'}</h2>
        <p className="preview-excerpt">
          {formData.excerpt || 'Kort utdrag...'}
        </p>

        <div className="preview-footer">
          <span className="preview-meta">
            Datum: {formData.date || 'ÅÅÅÅ-MM-DD'}
          </span>
          <span className="preview-meta">
            Tid: {formData.time || 'TT:MM'}
          </span>
          <span className="preview-meta">Pris: {formData.price} kr</span>
          <span className="preview-meta">Platser: {formData.spots}</span>
        </div>
      </div>
    </div>
  )

  if (loadState !== 'ready') return loadState === 'error' ? <LoadError /> : <p role="status">Laddar…</p>

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header layout-row-between">
        <h1>Dryckesprovningar</h1>
        {!hasEditingId && (
          <button type="button" disabled={saving || uploading}
            className="btn-primary layout-row-center gap-small"
            onClick={openAdd}
          >
            <Plus size={18} aria-hidden="true" /> Ny provning
          </button>
        )}
      </div>

      <div role="status">{removing && 'Tar bort provningen…'}</div>
      {saveError && !hasEditingId && !isAddModalOpen && <p role="alert">{saveError}</p>}
      <div className="manager-grid tasting-manager-grid cms-editorial-grid">
        {items.map((item, index) => {
          const itemKey = `${item.id ?? 'missing-id'}-${index}`
          const isEditing = hasEditingId && editingId === item.id
          const isExpanded = expandedId === itemKey

          if (
            (expandedId !== null && !isExpanded) ||
            (hasEditingId && !isEditing)
          ) {
            return null
          }

          // --- EDIT MODE (Two Columns) ---
          if (isEditing) {
            return (
              <div key={itemKey} className="manager-card full-width-card cms-editor-card">
                <h2 className="cms-editor-title">Redigera provning</h2>
                <CmsEditorLayout preview={renderLivePreview()} previewLabel="Så visas provningen">
                  {renderTastingForm(cancelInlineEdit)}
                </CmsEditorLayout>
              </div>
            )
          }

          // --- NORMAL / EXPANDED VIEW ---
          return (
            <div
              key={itemKey}
              className={`manager-card ${isExpanded ? 'card-active full-width-card' : 'cursor-pointer cms-editorial-item'}`}
              onClick={
                saving || isExpanded ? undefined : () => toggleExpand(itemKey)
              }
            >
              <div className="layout-row-between margin-bottom-xl">
                <h2 className="margin-none font-title">{item.title}</h2>
                <div className="layout-row-center gap-small">
                  <span className="text-color-muted layout-row-center gap-small font-tiny">
                    <Calendar size={14} />
                    {item.date}
                    {item.time ? ` ${item.time}` : ''}
                  </span>
                  {isExpanded && (
                    <button disabled={saving || uploading} aria-label="Stäng"
                      className="btn-icon"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleExpand(itemKey)
                      }}
                      title="Stäng"
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              </div>

              {!isExpanded && (
                <p className="text-color-muted font-small line-height-normal margin-bottom-xl">
                  {item.excerpt}
                </p>
              )}

              {/* Expanded Details (Preview) */}
              {isExpanded && (
                <div className="margin-top-large padding-large border-top-dark">
                  <div className="layout-flex gap-large margin-bottom-medium">
                    {item.thumbnail && (
                      <img
                        src={item.thumbnail}
                        alt=""
                        className="thumbnail-small"
                      />
                    )}
                    <div>
                      <p className="text-color-muted margin-none">
                        {item.excerpt}
                      </p>
                    </div>
                  </div>
                  <div className="text-color-muted line-height-relaxed">
                    <div
                      className="ql-editor tasting-preview-rich-text cms-public-preview"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeRichTextHtml(item.details),
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="card-actions-bottom">
                <div className="flex-grow-1 tasting-card-meta layout-flex align-items-center gap-regular dryck justify-content-start">
                  <span className="layout-row-center gap-small">
                    {item.price} kr
                  </span>
                  <span className="layout-row-center gap-small">
                    <Users size={14} /> {item.spots} platser
                  </span>
                </div>

                <div className="layout-flex gap-small">
                  {!isExpanded && (
                    <button disabled={saving || uploading} aria-label="Förhandsgranska"
                      className="btn-icon"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleExpand(itemKey)
                      }}
                      title="Förhandsgranska"
                    >
                      <Eye size={18} />
                    </button>
                  )}
                  <button disabled={saving || uploading} aria-label="Redigera"
                    className="btn-icon cms-row-edit"
                    onClick={(e) => startInlineEdit(e, item)}
                  >
                    <Edit2 size={16} aria-hidden="true" /><span className="cms-row-action-label">Redigera</span>
                  </button>
                  <button disabled={saving || uploading} aria-label="Ta bort"
                    className="btn-icon text-alert"
                    onClick={(e) => handleDelete(e, item)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}

        {items.length === 0 && (
          <div className="text-align-center text-color-muted margin-top-large">
            Inga provningar inlagda.
          </div>
        )}
      </div>

      {/* Add Modal */}
      {isAddModalOpen && (
        <CmsDialog titleId="new-tasting-title" onClose={() => setIsAddModalOpen(false)}
          opener={addTrigger.current} busy={saving || uploading} closeOnBackdrop>
          <div className="manager-card modal-content large cms-editor-card">
            <div className="layout-row-between editor-header cms-editor-header">
              <h2 id="new-tasting-title">Ny provning</h2>
              <button type="button" disabled={saving || uploading} aria-label="Stäng"
                className="btn-icon" onClick={() => setIsAddModalOpen(false)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <CmsEditorLayout preview={renderLivePreview()} previewLabel="Så visas provningen">
              {renderTastingForm(() => setIsAddModalOpen(false))}
            </CmsEditorLayout>
          </div>
        </CmsDialog>
      )}
    </div>
  )
}
