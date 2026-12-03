import CmsEditorLayout from './CmsEditorLayout'
import LoadError from '../LoadError'
import React, { useEffect, useRef, useState, useMemo } from 'react'
import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'
import { loadNews, saveNews, uploadCmsImage } from '../../utils/dataProvider'
import {
  normalizeEmbeddedImages,
  TEMP_DB_INLINE_IMAGE_OPTIONS,
  optimizeImageSource,
} from '../../utils/imageProcessing'
import { sanitizeRichTextHtml } from '../../utils/sanitizeHtml'
import { Trash2, Edit2, Plus, Save, X, Eye } from 'lucide-react'

const toolbarOptions = [
  [{ header: [1, 2, false] }],
  ['bold', 'italic', 'underline', 'strike', 'blockquote'],
  [
    { list: 'ordered' },
    { list: 'bullet' },
    { indent: '-1' },
    { indent: '+1' },
  ],
  ['link', 'image'],
  ['clean'],
]

export default function NewsManager({ onSaved, onDeletingChange }) {
  const revision = useRef(null), pending = useRef(false), newItemId = useRef(null)
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState('')
  const uploads = useRef(0)
  const [uploading, setUploading] = useState(false)
  const [news, setNews] = useState([])
  const [removing, setRemoving] = useState(false)
  const [loadState, setLoadState] = useState('loading')
  const [isEditing, setIsEditing] = useState(false)
  const [previewItem, setPreviewItem] = useState(null)
  const [formData, setFormData] = useState(initialFormState())
  const quillRef = useRef(null)

  useEffect(() => {
    let active = true

    loadNews({ admin: true })
      .then((rows) => {
        if (active) { revision.current = rows.revision; setNews(rows); setLoadState('ready') }
      })
      .catch(() => {
        if (active) setLoadState('error')
      })

    return () => {
      active = false
    }
  }, [])

  function initialFormState() {
    return {
      id: null,
      title: '',
      date: new Date().toISOString().split('T')[0],
      excerpt: '',
      content: '',
    }
  }

  function handleAddNew() {
    newItemId.current = crypto.randomUUID(); setSaveError('')
    setFormData(initialFormState())
    setIsEditing(true)
  }

  function handleEdit(item) {
    setSaveError(''); setFormData({ ...item })
    setIsEditing(true)
  }

  function hasItemId(value) {
    return value !== null && value !== undefined && value !== ''
  }

  async function insertOptimizedEditorImage(file) {
    uploads.current += 1; setUploading(true)
    try {
      const quill = quillRef.current?.getEditor()

      if (!quill) {
        return
      }

      const optimized = await optimizeImageSource(
        file,
        TEMP_DB_INLINE_IMAGE_OPTIONS
      )
      const imageUrl = await uploadCmsImage(optimized.blob, 'news')

      quill.focus()
      const selection = quill.getSelection(true)
      const insertIndex = selection ? selection.index : quill.getLength()

      quill.insertEmbed(insertIndex, 'image', imageUrl, 'user')
      quill.setSelection(insertIndex + 1, 0, 'silent')
    } catch (err) {
      console.error('Failed to prepare inline news image', err)
      setSaveError(err.message || 'Kunde inte förbereda bilden för uppladdning.')
    } finally { uploads.current -= 1; setUploading(uploads.current > 0) }
  }

  async function handleEditorImageSelection() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'

    input.addEventListener(
      'change',
      () => {
        const file = input.files?.[0]

        if (file) {
          void insertOptimizedEditorImage(file)
        }

        input.remove()
      },
      { once: true }
    )

    input.click()
  }

  const modules = useMemo(() => ({
    toolbar: {
      container: toolbarOptions,
      handlers: {
        image: () => {
          void handleEditorImageSelection()
        },
      },
    },
  }), [])

  useEffect(() => {
    if (!isEditing) {
      return undefined
    }

    const quill = quillRef.current?.getEditor()

    if (!quill) {
      return undefined
    }

    const root = quill.root

    const handlePaste = (event) => {
      const file = Array.from(event.clipboardData?.items || [])
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
        .find((item) => item && item.type.startsWith('image/'))

      if (!file) {
        return
      }

      event.preventDefault()
      void insertOptimizedEditorImage(file)
    }

    const handleDragOver = (event) => {
      if (Array.from(event.dataTransfer?.types || []).includes('Files')) {
        event.preventDefault()
      }
    }

    const handleDrop = (event) => {
      const file = Array.from(event.dataTransfer?.files || []).find((item) =>
        item.type.startsWith('image/')
      )

      if (!file) {
        return
      }

      event.preventDefault()
      void insertOptimizedEditorImage(file)
    }

    root.addEventListener('paste', handlePaste)
    root.addEventListener('dragover', handleDragOver)
    root.addEventListener('drop', handleDrop)

    return () => {
      root.removeEventListener('paste', handlePaste)
      root.removeEventListener('dragover', handleDragOver)
      root.removeEventListener('drop', handleDrop)
    }
  }, [isEditing])

  async function handleDelete(item) {
    if (pending.current || uploads.current) return
    if (!window.confirm(`Vill du ta bort ”${item.title}”?`)) return
    pending.current = true; setSaving(true); setSaveError('')
    setRemoving(true)
    onDeletingChange?.(true)
    const updated = news.filter(article => article.id !== item.id)
    setNews(updated)
    try {
      const savedNews = await saveNews(updated, { revision: revision.current })
      revision.current = savedNews.revision; setNews(savedNews); onSaved?.()
    } catch (err) {
      setNews(news)
      setSaveError(err.message || 'Kunde inte ta bort nyheten.')
    } finally {
      pending.current = false
      setSaving(false)
      setRemoving(false)
      onDeletingChange?.(false)
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    if (pending.current || uploads.current) return
    pending.current = true; setSaving(true); setSaveError('')
    try {
      const normalizedContent = await normalizeEmbeddedImages(
        formData.content,
        TEMP_DB_INLINE_IMAGE_OPTIONS,
        (optimized) => uploadCmsImage(optimized.blob, 'news')
      )
      const nextFormData =
        normalizedContent === formData.content
          ? formData
          : { ...formData, content: normalizedContent }

      if (nextFormData !== formData) {
        setFormData((current) =>
          current.content === formData.content
            ? { ...current, content: normalizedContent }
            : current
        )
      }

      let updatedNews
      if (hasItemId(nextFormData.id)) {
        updatedNews = news.map((n) =>
          n.id === nextFormData.id ? nextFormData : n
        )
      } else {
        const newArticle = { ...nextFormData, id: newItemId.current }
        updatedNews = [newArticle, ...news]
      }

      const savedNews = await saveNews(updatedNews, { revision: revision.current })
      revision.current = savedNews.revision; setNews(savedNews); onSaved?.()
      setIsEditing(false)
    } catch (err) {
      console.error('Failed to save news', err)
      setSaveError(err.message || 'Kunde inte spara. Dina ändringar finns kvar.')
    } finally { pending.current = false; setSaving(false) }
  }

  // --- PREVIEW MODAL ---
  if (previewItem) {
    return (
      <div className="manager-card position-relative">
        <div className="admin-page-header layout-row-between editor-header">
          <h2>Förhandsgranska nyhet</h2>
          <button disabled={saving || uploading} aria-label="Stäng" className="btn-icon" onClick={() => setPreviewItem(null)}>
            <X size={24} />
          </button>
        </div>
        <div className="cms-public-preview">
          <div className="news-preview-header">
            <h1 className="news-preview-title">{previewItem.title}</h1>
            <small className="news-meta">{previewItem.date}</small>
            <p className="news-excerpt">{previewItem.excerpt}</p>
          </div>
          <div
            className="ql-editor"
            dangerouslySetInnerHTML={{
              __html: sanitizeRichTextHtml(previewItem.content),
            }}
          />
        </div>
      </div>
    )
  }

  // --- EDIT MODE ---
  if (loadState !== 'ready') return loadState === 'error' ? <LoadError /> : <p role="status">Laddar…</p>

  if (isEditing) {
    return (
      <div className="manager-card cms-editor-card">
        <div className="layout-row-between editor-header cms-editor-header">
          <h2>{hasItemId(formData.id) ? 'Redigera nyhet' : 'Nyhet'}</h2>
          <button type="button" disabled={saving || uploading} aria-label="Stäng"
            className="btn-icon"
            onClick={() => setIsEditing(false)}
          >
            <X size={24} />
          </button>
        </div>

        <CmsEditorLayout previewLabel="Så visas nyheten i listan" preview={
          <article className="news-card">
            <div className="news-wrapper">
              <small className="news-date">{formData.date}</small>
              <h3 className="news-title">{formData.title || 'Rubrik'}</h3>
              <p className="news-excerpt">{formData.excerpt || 'Kort utdrag'}</p>
            </div>
          </article>
        }>
          <form onSubmit={handleSave} className="grid-form-2 cms-form-grid">
            {saveError && <p role="alert" className="span-2">{saveError}</p>}
            <div className="form-group span-2">
              <label className="form-label" htmlFor="newsmanager-field-1">Rubrik</label>
              <input disabled={saving} id="newsmanager-field-1"
                required
                value={formData.title}
                onChange={(e) =>
                  setFormData({ ...formData, title: e.target.value })
                }
                className="form-control"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="newsmanager-field-2">Datum</label>
              <input disabled={saving} id="newsmanager-field-2"
                type="date"
                required
                value={formData.date}
                onChange={(e) =>
                  setFormData({ ...formData, date: e.target.value })
                }
                className="form-control"
              />
            </div>

            <div className="form-group span-2">
              <label className="form-label" htmlFor="newsmanager-field-3">Kort utdrag (visas i listan)</label>
              <textarea disabled={saving} id="newsmanager-field-3"
                required
                rows={3}
                value={formData.excerpt}
                onChange={(e) =>
                  setFormData({ ...formData, excerpt: e.target.value })
                }
                className="form-control"
              />
            </div>

            <div className="form-group span-2">
              <span className="form-label" id="news-editor-label">Innehåll</span>
              <div className="quill-wrapper" role="group" aria-labelledby="news-editor-label">
                <ReactQuill
                  readOnly={saving}
                  ref={quillRef}
                  theme="snow"
                  modules={modules}
                  value={formData.content}
                  onChange={(val) => setFormData({ ...formData, content: val })}
                  className="quill-editor-custom"
                />
              </div>
            </div>

            <div className="span-2 cms-form-actions form-actions layout-flex gap-regular">
              {uploading && <p role="status" className="cms-field-help">Bearbetar bilden…</p>}
              <button disabled={saving || uploading}
                type="button"
                onClick={() => setIsEditing(false)}
                className="btn-secondary"
              >
                Avbryt
              </button>
              <button disabled={saving || uploading} type="submit" className="btn-primary btn-flex">
                <Save size={16} aria-hidden="true" /> {saving ? 'Sparar…' : 'Spara'}
              </button>
            </div>
          </form>
        </CmsEditorLayout>
      </div>
    )
  }

  return (
    <div>
      <div className="admin-page-header layout-row-between">
        <h1>Aktuellt</h1>
        <button disabled={saving || uploading} className="btn-primary btn-flex" onClick={handleAddNew}>
          <Plus size={18} /> Lägg till nyhet
        </button>
      </div>

      <div role="status">{removing && 'Tar bort nyheten…'}</div>
      {saveError && <p role="alert">{saveError}</p>}
      <div className="manager-grid cms-editorial-grid">
        {news.map((item) => (
          <div
            key={item.id}
            className="manager-card event-card cursor-pointer cms-editorial-item"
            onClick={saving ? undefined : () => setPreviewItem(item)}
          >
            <div className="layout-row-between margin-bottom-small">
              <h2 className="news-item-title margin-none">{item.title}</h2>
            </div>
            <small className="news-meta display-block margin-bottom-medium">
              {item.date}
            </small>
            <p className="news-item-excerpt margin-bottom-large">
              {item.excerpt}
            </p>
            <div className="card-actions-bottom">
              <button disabled={saving || uploading} aria-label="Förhandsgranska"
                onClick={(e) => {
                  e.stopPropagation()
                  setPreviewItem(item)
                }}
                className="btn-icon"
                title="Förhandsgranska"
              >
                <Eye size={18} />
              </button>
              <button disabled={saving || uploading} aria-label="Redigera"
                onClick={(e) => {
                  e.stopPropagation()
                  handleEdit(item)
                }}
                className="btn-icon cms-row-edit"
                title="Redigera"
              >
                <Edit2 size={16} aria-hidden="true" /><span className="cms-row-action-label">Redigera</span>
              </button>
              <button disabled={saving || uploading} aria-label="Ta bort"
                onClick={(e) => {
                  e.stopPropagation()
                  handleDelete(item)
                }}
                className="btn-icon text-alert"
                title="Ta bort"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}
        {news.length === 0 && (
          <div className="full-width-card text-align-center text-color-muted margin-top-large">
            Inga händelser inlagda.
          </div>
        )}
      </div>
    </div>
  )
}
