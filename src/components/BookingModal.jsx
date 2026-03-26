import React, { useEffect, useState } from 'react'
import './bookingModal.css'
import submitToWeb3Forms from '../utils/web3forms'
import { getHours, getPublicHours } from '../utils/dataProvider'

export default function BookingModal({ open, onClose, prefill = {} }) {
  const [form, setForm] = useState({
    booking_type: 'middag',
    name: '',
    email: '',
    date: '',
    time: '',
    guests: '',
    special_needs: '',
    subject: 'Bokningsförfrågan',
  })
  const [hours, setHours] = useState(() => getHours())

  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(null)
  const [error, setError] = useState(null)

  const WEB3FORMS_KEY = import.meta.env.VITE_WEB3FORMS_KEY || 'your_default_key'
  const hoursLines = [
    ...(Array.isArray(hours?.lines) ? hours.lines : []),
    ...(Array.isArray(hours?.lines)
      ? []
      : [
          hours?.line1,
          hours?.line2,
          hours?.line3,
          ...(Array.isArray(hours?.extraLines) ? hours.extraLines : []),
        ]),
  ].filter(Boolean)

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

  useEffect(() => {
    let active = true

    getPublicHours()
      .then((nextHours) => {
        if (active) {
          setHours(nextHours)
        }
      })
      .catch(() => {
        // Intentionally ignored: component keeps local fallback hours.
      })

    return () => {
      active = false
    }
  }, [])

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
          <h3 className="booking-modal-title">Boka bord</h3>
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
              <label htmlFor="booking-time">Tid:</label>
              <input
                type="text"
                id="booking-time"
                name="time"
                required
                value={form.time}
                onChange={handleChange}
                placeholder="t.ex. 18:30"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="booking-guests">Antal personer:</label>
            <input
              type="text"
              id="booking-guests"
              name="guests"
              required
              value={form.guests}
              onChange={handleChange}
              placeholder="t.ex. 6 (inkl. barnstol)"
            />
          </div>

          <div className="form-group">
            <label htmlFor="booking-special-needs">
              Särskilda behov/allergier:
            </label>
            <textarea
              id="booking-special-needs"
              name="special_needs"
              rows="3"
              value={form.special_needs}
              onChange={handleChange}
              placeholder="Ange allergier eller andra önskemål (valfritt)"
            />
          </div>

          <div className="booking-hours-box">
            <p className="booking-hours-title">Öppettider</p>
            <ul className="booking-hours-list">
              {hoursLines.length > 0 ? (
                hoursLines.map((line, idx) => (
                  <li key={`${line}-${idx}`}>{line}</li>
                ))
              ) : (
                <li>Öppettider uppdateras inom kort.</li>
              )}
            </ul>
          </div>

          <p className="booking-disclaimer">
            Detta är en bokningsförfrågan. Vi bekräftar din bokning via e-post
            så snart vi kan.
          </p>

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
