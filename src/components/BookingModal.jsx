import React, { useEffect, useState } from 'react'
import './bookingModal.css'
import submitToWeb3Forms from '../utils/web3forms'

export default function BookingModal({ open, onClose, prefill = {} }) {
  const [form, setForm] = useState({
    booking_type: 'middag',
    name: '',
    email: '',
    date: '',
    time: '',
    guests: '',
    subject: 'Bokningsförfrågan',
  })

  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(null)
  const [error, setError] = useState(null)

  const WEB3FORMS_KEY = import.meta.env.VITE_WEB3FORMS_KEY || 'your_default_key'

  useEffect(() => {
    if (open) {
      setForm((f) => ({ ...f, ...prefill }))
    }
  }, [open, prefill])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose && onClose()
    }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  function handleChange(e) {
    const { name, value } = e.target
    setForm((s) => ({ ...s, [name]: value }))
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose && onClose()
  }

  return (
    <div className="booking-modal-overlay" onClick={handleOverlayClick}>
      <div className="booking-modal">
        <div className="booking-modal-header">
          <h3 className="booking-modal-title">Bokningsformulär</h3>
          <button
            onClick={() => onClose && onClose()}
            className="btn booking-modal-close"
          >
            Stäng
          </button>
        </div>

        <form
          className="booking-form"
          id="booking-modal-form"
          method="POST"
          onSubmit={handleBookSitting}
        >
          <input type="hidden" name="access_key" value={WEB3FORMS_KEY} />
          <input
            type="hidden"
            id="booking-subject"
            name="subject"
            value={form.subject}
          />

          <div className="form-group">
            <label htmlFor="booking-type">Vad vill du boka?</label>
            {prefill && prefill.tastingTitle ? (
              <div className="booking-prefill-box">
                <strong>{prefill.tastingTitle}</strong>
                <input
                  type="hidden"
                  name="booking_type"
                  value={form.booking_type}
                />
                <input
                  type="hidden"
                  name="tasting_title"
                  value={prefill.tastingTitle}
                />
              </div>
            ) : (
              <select
                id="booking-type"
                name="booking_type"
                required
                value={form.booking_type}
                onChange={handleChange}
              >
                <option value="middag">Middag (Boka bord)</option>
                <option value="sprit-whiskey">Dryckesprovning – Whiskey</option>
                <option value="sprit-rom">Dryckesprovning – Rom</option>
              </select>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="booking-name">Namn:</label>
            <input
              type="text"
              id="booking-name"
              name="name"
              required
              value={form.name}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label htmlFor="booking-email">E-post:</label>
            <input
              type="email"
              id="booking-email"
              name="email"
              required
              value={form.email}
              onChange={handleChange}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="booking-date">Datum:</label>
              <input
                type="date"
                id="booking-date"
                name="date"
                required
                value={form.date}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="booking-guests">Personer:</label>
              <select
                id="booking-guests"
                name="guests"
                required
                value={form.guests}
                onChange={handleChange}
              >
                <option value="">Antal</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5">5</option>
                <option value="6">6</option>
              </select>
            </div>
          </div>

          <div className="booking-modal-actions">
            <button type="submit" className="btn" disabled={loading}>
              {loading ? 'Skickar…' : 'Boka'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onClose && onClose()}
            >
              Avbryt
            </button>
          </div>
          {success && <div className="booking-msg-success">{success}</div>}
          {error && <div className="booking-msg-error">{error}</div>}
        </form>
      </div>
    </div>
  )

  async function handleBookSitting(e) {
    if (e && e.preventDefault) e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      // pass the form element
      const formEl = e.currentTarget || e.target
      const result = await submitToWeb3Forms(
        formEl instanceof HTMLFormElement ? formEl : new FormData(formEl)
      )
      if (result.success) {
        setSuccess('Tack! Din bokningsförfrågan skickades.')
        setTimeout(() => onClose && onClose(), 1200)
      } else {
        setError(
          result.data?.message || result.error || 'Kunde inte skicka bokningen.'
        )
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }
}
