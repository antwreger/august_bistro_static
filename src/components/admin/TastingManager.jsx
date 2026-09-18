import LoadError from '../LoadError'
import React, { useState, useEffect } from 'react'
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

export default function TastingManager() {
  const [items, setItems] = useState([])
  const [loadState, setLoadState] = useState('loading')

  // "Add Mode" uses a modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)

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
        if (active) { setItems(rows); setLoadState('ready') }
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
      const savedItems = await saveTastings(newData)
      setItems(savedItems)
      return true
    } catch (err) {
      console.error('Failed to save tastings', err)
      window.alert(
        err?.status === 413
          ? 'Bilden är fortfarande för stor för den tillfälliga lagringen. Testa en mindre bild.'
          : 'Kunde inte spara ändringen i databasen.'
      )
      return false
    }
  }

  const handleDelete = async (e, id) => {
    e.stopPropagation()
    if (!window.confirm('Ta bort denna provning?')) return
    await handleSave(items.filter((i) => i.id !== id))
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
  const handleSubmit = async (e) => {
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
      id: hasEditingId ? editingId : Date.now(),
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

  // Form rendering (left side of edit view or inside modal)
  const renderTastingForm = (onCancel) => {
    const handleImageUpload = async (e) => {
      const file = e.target.files?.[0]
      e.target.value = ''

      if (!file) {
        return
      }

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
        window.alert('Kunde inte förbereda bilden för uppladdning.')
      }
    }

    return (
      <form onSubmit={handleSubmit} className="grid-form-2">
        <div className="form-group span-2">
          <label className="form-label" htmlFor="tastingmanager-field-1">Titel</label>
          <input id="tastingmanager-field-1"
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
          <input id="tastingmanager-field-2"
            type="date"
            required
            className="form-control"
            value={formData.date}
            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="tastingmanager-field-3">Tid</label>
          <select id="tastingmanager-field-3"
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
          <input id="tastingmanager-field-4"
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
          <input id="tastingmanager-field-5"
            type="number"
            required
            className="form-control"
            value={formData.spots}
            onChange={(e) =>
              setFormData({ ...formData, spots: e.target.value })
            }
          />
        </div>

        <div className="form-group span-2">
          <label className="form-label">Bild</label>
          <div className="layout-flex gap-small">
            <label className="upload-box-label">
              <Upload size={14} className="mr-8" />
              {formData.thumbnail ? 'Ändra bild' : 'Ladda upp bild'}
              <input
                type="file"
                hidden
                onChange={handleImageUpload}
                accept="image/*"
              />
            </label>
            {formData.thumbnail && (
              <button
                type="button"
                className="btn-secondary danger"
                onClick={() =>
                  setFormData((current) => ({
                    ...current,
                    thumbnail: '',
                  }))
                }
              >
                <Trash2 size={14} className="mr-8" />
                Ta bort bild
              </button>
            )}
          </div>
        </div>

        <div className="form-group span-2">
          <label className="form-label" htmlFor="tastingmanager-field-6">Kort utdrag</label>
          <textarea id="tastingmanager-field-6"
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
          <label className="form-label">Beskrivning</label>
          <div className="quill-wrapper">
            <ReactQuill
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

        <div className="span-2 layout-flex gap-medium-small margin-top-medium justify-content-end">
          <button
            type="button"
            className="btn-secondary danger"
            onClick={onCancel}
          >
            Avbryt
          </button>
          <button type="submit" className="btn-primary">
            Spara
          </button>
        </div>
      </form>
    )
  }

  // Live preview rendering
  const renderLivePreview = () => (
    <div className="h-100 flex-column">
      <h2 className="preview-heading">Förhandsvisning</h2>

      {/* Mocking the public card style */}
      <div className="preview-card-mock">
        {formData.thumbnail && (
          <img
            src={formData.thumbnail}
            alt="preview"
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
    </div>
  )

  if (loadState !== 'ready') return loadState === 'error' ? <LoadError /> : <p role="status">Laddar…</p>

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header layout-row-between">
        <h1>Dryckesprovningar</h1>
        <button
          className="btn-primary layout-row-center gap-small"
          onClick={openAdd}
        >
          <Plus size={20} /> Skapa Ny
        </button>
      </div>

      <div className="manager-grid tasting-manager-grid">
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
              <div
                key={itemKey}
                className="manager-card full-width-card border-color-brand"
              >
                <div className="margin-bottom-xl">
                  <h2 className="text-color-brand margin-none">
                    Redigera: {item.title}
                  </h2>
                </div>

                <div className="split-layout">
                  {/* Left: Form */}
                  <div>
                    {renderTastingForm(cancelInlineEdit)}
                  </div>
                  {/* Right: Preview */}
                  <div>{renderLivePreview()}</div>
                </div>
              </div>
            )
          }

          // --- NORMAL / EXPANDED VIEW ---
          return (
            <div
              key={itemKey}
              className={`manager-card ${isExpanded ? 'card-active full-width-card' : 'cursor-pointer'}`}
              onClick={
                isExpanded ? undefined : () => toggleExpand(itemKey)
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
                    <button aria-label="Stäng"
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
                      className="ql-editor tasting-preview-rich-text"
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
                    <button aria-label="Förhandsgranska"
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
                  <button aria-label="Redigera"
                    className="btn-icon"
                    onClick={(e) => startInlineEdit(e, item)}
                  >
                    <Edit2 size={18} />
                  </button>
                  <button aria-label="Ta bort"
                    className="btn-icon text-alert"
                    onClick={(e) => handleDelete(e, item.id)}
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
        <div className="modal-overlay" onClick={() => setIsAddModalOpen(false)}>
          <div
            className="manager-card modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="layout-row-between margin-bottom-xl">
              <h2 className="margin-none">Ny Provning</h2>
              <button aria-label="Stäng"
                className="btn-icon text-alert"
                onClick={() => setIsAddModalOpen(false)}
              >
                <X size={24} />
              </button>
            </div>
            {/* For modal add, we might not need split view, keeping standard */}
            {renderTastingForm(() => setIsAddModalOpen(false))}
          </div>
        </div>
      )}
    </div>
  )
}
