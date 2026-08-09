import React, { useEffect, useState } from 'react'
import './bookingModal.css'
import {
  getHours,
  getPublicHours,
  submitBookingRequest,
} from '../utils/dataProvider'

function createInitialForm() {
  return {
    booking_type: 'middag',
    name: '',
    email: '',
    date: '',
    time: '',
    guests: '',
    special_needs: '',
    tastingTitle: '',
  }
}

const VALIDATION_MESSAGES = {
  name: {
    valueMissing: 'Ange ditt namn.',
  },
  email: {
    valueMissing: 'Ange din e-postadress.',
    typeMismatch: 'Ange en giltig e-postadress.',
  },
  date: {
    valueMissing: 'Välj ett datum.',
  },
  time: {
    valueMissing: 'Ange en tid.',
  },
  guests: {
    valueMissing: 'Ange antal personer.',
  },
}

export default function BookingModal({ open, onClose, prefill = {} }) {
  const [form, setForm] = useState(() => createInitialForm())
  const [hours, setHours] = useState(() => getHours())

  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(null)
  const [error, setError] = useState(null)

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
      setForm({
        ...createInitialForm(),
        ...prefill,
      })
      setLoading(false)
      setError(null)
      setSuccess(null)
    } else {
      setForm(createInitialForm())
      setLoading(false)
      setError(null)
      setSuccess(null)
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
        if (active) {
          setHours(getHours())
        }
      })

    return () => {
      active = false
    }
  }, [])

  if (!open) return null

  function handleChange(e) {
    const { name, value } = e.target
    e.target.setCustomValidity('')
    setForm((s) => ({ ...s, [name]: value }))
  }

  function handleInvalid(e) {
    const fieldName = e.target.name
    const messages = VALIDATION_MESSAGES[fieldName]

    e.target.setCustomValidity('')

    if (!messages) {
      return
    }

    if (e.target.validity.valueMissing && messages.valueMissing) {
      e.target.setCustomValidity(messages.valueMissing)
      return
    }

    if (e.target.validity.typeMismatch && messages.typeMismatch) {
      e.target.setCustomValidity(messages.typeMismatch)
    }
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose && onClose()
  }

  const isTastingBooking =
    prefill?.booking_type === 'dryckesprovning' ||
    form.booking_type === 'dryckesprovning'

  return (
    <div className="booking-modal-overlay" onClick={handleOverlayClick}>
      <div className="booking-modal">
        <div className="booking-modal-header">
          <h3 className="booking-modal-title">
            {isTastingBooking ? 'Boka plats' : 'Boka bord'}
          </h3>
          <button
            type="button"
            className="booking-modal-close"
            onClick={() => onClose && onClose()}
            aria-label="Stäng"
          >
            ✕
          </button>
        </div>

        <form
          className="booking-form"
          id="booking-modal-form"
          onSubmit={handleBookSitting}
        >
          <div className="booking-modal-body">
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="booking-name">Namn:</label>
                <input
                  type="text"
                  id="booking-name"
                  name="name"
                  required
                  value={form.name}
                  onChange={handleChange}
                  onInvalid={handleInvalid}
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
                  onInvalid={handleInvalid}
                />
              </div>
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
                  onInvalid={handleInvalid}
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
                  onInvalid={handleInvalid}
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
                placeholder="t.ex. 6 st."
                onInvalid={handleInvalid}
              />
            </div>

            <div className="form-group">
              <label htmlFor="booking-special-needs">Övrigt:</label>
              <textarea
                id="booking-special-needs"
                name="special_needs"
                rows="3"
                value={form.special_needs}
                onChange={handleChange}
                placeholder="Ange övriga kommentarer eller önskemål"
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
              Detta är en bokningsförfrågan. Vi bekräftar din bokning via
              e-post så snart vi kan.
            </p>

            {success && <div className="booking-msg-success">{success}</div>}
            {error && <div className="booking-msg-error">{error}</div>}
          </div>

          <div className="booking-modal-actions">
            <button
              type="submit"
              className="btn CTA_btn"
              disabled={loading}
            >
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
      await submitBookingRequest(form)
      setSuccess('Tack! Din bokningsförfrågan skickades.')
      window.setTimeout(() => {
        onClose && onClose()
      }, 1200)
    } catch (err) {
      setError(
        err?.status >= 500
          ? 'Kunde inte skicka bokningen just nu. Försök igen om en stund.'
          : err.message || 'Kunde inte skicka bokningen.'
      )
    } finally {
      setLoading(false)
    }
  }
}
