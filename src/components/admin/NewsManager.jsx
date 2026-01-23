import React, { useState, useEffect } from 'react'
import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'
import { getNews, saveNews } from '../../utils/dataProvider'
import { Trash2, Edit, Plus, Save, X, Eye } from 'lucide-react'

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
    // Load data on mount
    setNews(getNews())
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

  function handleDelete(id) {
    if (!confirm('Är du säker på att du vill ta bort denna nyhet?')) return
    const updated = news.filter((n) => n.id !== id)
    setNews(updated)
    saveNews(updated)
  }

  function handleSave(e) {
    e.preventDefault()
    let updatedNews
    if (formData.id) {
      // Update existing
      updatedNews = news.map((n) => (n.id === formData.id ? formData : n))
    } else {
      // Create new
      const newArticle = { ...formData, id: Date.now() }
      updatedNews = [newArticle, ...news]
    }

    setNews(updatedNews)
    saveNews(updatedNews)
    setIsEditing(false)
  }

  // --- PREVIEW MODAL ---
  if (previewItem) {
    return (
      <div className="manager-card" style={{ position: 'relative' }}>
        <div
          className="admin-page-header"
          style={{ display: 'flex', justifyContent: 'space-between' }}
        >
          <h2>Förhandsgrandska</h2>
          <button
            className="btn-secondary"
            onClick={() => setPreviewItem(null)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <X size={24} />
          </button>
        </div>
        <div
          style={{
            borderBottom: '1px solid #eee',
            paddingBottom: 20,
            marginBottom: 20,
          }}
        >
          <h1>{previewItem.title}</h1>
          <small style={{ color: '#666' }}>{previewItem.date}</small>
          <p style={{ fontSize: '1.1em', fontStyle: 'italic', color: '#444' }}>
            {previewItem.excerpt}
          </p>
        </div>
        <div
          className="ql-editor"
          style={{ padding: 0 }}
          dangerouslySetInnerHTML={{ __html: previewItem.content }}
        />
        <button
          onClick={() => setPreviewItem(null)}
          className="btn-primary"
          style={{ marginTop: 30 }}
        >
          Stäng
        </button>
      </div>
    )
  }

  // --- EDIT MODE ---
  if (isEditing) {
    return (
      <div className="manager-card">
        <div
          className="admin-page-header"
          style={{ display: 'flex', justifyContent: 'space-between' }}
        >
          <h2>{formData.id ? 'Redigera Nyhet' : 'Skapa Nyhet'}</h2>
          <button
            className="btn-secondary"
            onClick={() => setIsEditing(false)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label
              style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}
            >
              Rubrik
            </label>
            <input
              required
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              style={{
                width: '100%',
                padding: 10,
                borderRadius: 4,
                border: '1px solid #ddd',
              }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label
              style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}
            >
              Datum
            </label>
            <input
              type="date"
              required
              value={formData.date}
              onChange={(e) =>
                setFormData({ ...formData, date: e.target.value })
              }
              style={{
                width: '100%',
                padding: 10,
                borderRadius: 4,
                border: '1px solid #ddd',
              }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label
              style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}
            >
              Kort utdrag (visas i listan)
            </label>
            <textarea
              required
              rows={3}
              value={formData.excerpt}
              onChange={(e) =>
                setFormData({ ...formData, excerpt: e.target.value })
              }
              style={{
                width: '100%',
                padding: 10,
                borderRadius: 4,
                border: '1px solid #ddd',
              }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 24 }}>
            <label
              style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}
            >
              Innehåll
            </label>
            <div style={{ background: 'white' }}>
              {' '}
              {/* Wrapper for quill theme */}
              <ReactQuill
                theme="snow"
                modules={modules}
                value={formData.content}
                onChange={(val) => setFormData({ ...formData, content: val })}
                style={{ height: 300, marginBottom: 50 }}
              />
            </div>
          </div>

          <div className="form-actions" style={{ gap: 12, display: 'flex' }}>
            <button
              type="submit"
              className="btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <Save size={18} /> Spara
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              style={{
                padding: '10px 20px',
                borderRadius: 6,
                border: '1px solid #ccc',
                background: 'white',
                cursor: 'pointer',
              }}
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
      <div
        className="admin-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <h1>Nyheter</h1>
        <button
          className="btn-primary"
          onClick={handleAddNew}
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <Plus size={18} /> Skapa Nyhet
        </button>
      </div>

      <div
        className="news-list"
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {news.map((item) => (
          <div
            key={item.id}
            className="manager-card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <div>
              <h3 style={{ margin: '0 0 8px 0' }}>{item.title}</h3>
              <small style={{ color: '#666', marginRight: 12 }}>
                {item.date}
              </small>
              <p style={{ margin: '8px 0', color: '#444' }}>{item.excerpt}</p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => setPreviewItem(item)}
                style={{
                  padding: 8,
                  borderRadius: 4,
                  border: '1px solid #ddd',
                  cursor: 'pointer',
                  background: 'white',
                }}
              >
                <Eye size={18} color="#222" />
              </button>
              <button
                onClick={() => handleEdit(item)}
                style={{
                  padding: 8,
                  borderRadius: 4,
                  border: '1px solid #ddd',
                  cursor: 'pointer',
                  background: 'white',
                }}
              >
                <Edit size={18} color="#222" />
              </button>
              <button
                onClick={() => handleDelete(item.id)}
                style={{
                  padding: 8,
                  borderRadius: 4,
                  border: '1px solid #ffcccc',
                  cursor: 'pointer',
                  background: '#fff0f0',
                }}
              >
                <Trash2 size={18} color="#d32f2f" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
