import React, { useState, useEffect } from 'react'
import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'
import { loadNews, saveNews } from '../../utils/dataProvider'
import { Trash2, Edit2, Plus, Save, X, Eye } from 'lucide-react'

// Quill modules for image handling
const modules = {
  toolbar: [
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
  ],
}

export default function NewsManager() {
  const [news, setNews] = useState([])
  const [isEditing, setIsEditing] = useState(false)
  const [previewItem, setPreviewItem] = useState(null)
  const [formData, setFormData] = useState(initialFormState())

  useEffect(() => {
    let active = true

    loadNews()
      .then((rows) => {
        if (active) setNews(rows)
      })
      .catch(() => {
        if (active) setNews([])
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
    setFormData(initialFormState())
    setIsEditing(true)
  }

  function handleEdit(item) {
    setFormData({ ...item })
    setIsEditing(true)
  }

  function hasItemId(value) {
    return value !== null && value !== undefined && value !== ''
  }

  async function handleDelete(id) {
    if (!confirm('Är du säker på att du vill ta bort denna nyhet?')) return
    const updated = news.filter((n) => n.id !== id)
    try {
      await saveNews(updated)
      setNews(updated)
    } catch (err) {
      console.error('Failed to delete news item', err)
      window.alert('Kunde inte spara ändringen i databasen.')
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    let updatedNews
    if (hasItemId(formData.id)) {
      // Update existing
      updatedNews = news.map((n) => (n.id === formData.id ? formData : n))
    } else {
      // Create new
      const newArticle = { ...formData, id: Date.now() }
      updatedNews = [newArticle, ...news]
    }

    try {
      await saveNews(updatedNews)
      setNews(updatedNews)
      setIsEditing(false)
    } catch (err) {
      console.error('Failed to save news', err)
      window.alert('Kunde inte spara ändringen i databasen.')
    }
  }

  // --- PREVIEW MODAL ---
  if (previewItem) {
    return (
      <div className="manager-card position-relative">
        <div className="admin-page-header layout-row-between">
          <h2>Förhandsgrandska</h2>
          <button className="btn-icon" onClick={() => setPreviewItem(null)}>
            <X size={24} />
          </button>
        </div>
        <div className="news-preview-header">
          <h1 className="news-preview-title">{previewItem.title}</h1>
          <small className="news-meta">{previewItem.date}</small>
          <p className="news-excerpt">{previewItem.excerpt}</p>
        </div>
        <div
          className="ql-editor"
          dangerouslySetInnerHTML={{ __html: previewItem.content }}
        />
        <div className="margin-top-large">
          <button onClick={() => setPreviewItem(null)} className="btn-primary">
            Stäng
          </button>
        </div>
      </div>
    )
  }

  // --- EDIT MODE ---
  if (isEditing) {
    return (
      <div className="manager-card">
        <div className="admin-page-header layout-row-between">
          <h2>{hasItemId(formData.id) ? 'Redigera Nyhet' : 'Skapa Nyhet'}</h2>
          <button className="btn-icon" onClick={() => setIsEditing(false)}>
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="form-group">
            <label className="form-label">Rubrik</label>
            <input
              required
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              className="form-control"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Datum</label>
            <input
              type="date"
              required
              value={formData.date}
              onChange={(e) =>
                setFormData({ ...formData, date: e.target.value })
              }
              className="form-control"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Kort utdrag (visas i listan)</label>
            <textarea
              required
              rows={3}
              value={formData.excerpt}
              onChange={(e) =>
                setFormData({ ...formData, excerpt: e.target.value })
              }
              className="form-control"
            />
          </div>

          <div className="form-group margin-bottom-xl">
            <label className="form-label">Innehåll</label>
            <div className="quill-wrapper">
              <ReactQuill
                theme="snow"
                modules={modules}
                value={formData.content}
                onChange={(val) => setFormData({ ...formData, content: val })}
                className="quill-editor-custom"
              />
            </div>
          </div>

          <div className="form-actions layout-flex gap-regular">
            <button type="submit" className="btn-primary btn-flex">
              <Save size={18} /> Spara
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="btn-secondary"
            >
              Avbryt
            </button>
          </div>
        </form>
      </div>
    )
  }

  return (
    <div>
      <div className="admin-page-header layout-row-between">
        <h1>Aktuellt</h1>
        <button className="btn-primary btn-flex" onClick={handleAddNew}>
          <Plus size={18} /> Skapa händelse
        </button>
      </div>

      <div className="manager-grid">
        {news.map((item) => (
          <div key={item.id} className="manager-card event-card">
            <div className="layout-row-between margin-bottom-small">
              <h3 className="news-item-title margin-none">{item.title}</h3>
            </div>
            <small className="news-meta display-block margin-bottom-medium">
              {item.date}
            </small>
            <p className="news-item-excerpt margin-bottom-large">
              {item.excerpt}
            </p>
            <div className="card-actions-bottom">
              <button
                onClick={() => setPreviewItem(item)}
                className="btn-icon"
                title="Förhandsgranska"
              >
                <Eye size={18} />
              </button>
              <button
                onClick={() => handleEdit(item)}
                className="btn-icon"
                title="Redigera"
              >
                <Edit2 size={18} />
              </button>
              <button
                onClick={() => handleDelete(item.id)}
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
