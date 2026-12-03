import React, { useEffect, useState, useRef } from 'react'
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

export default function BookingModal({ open, onClose, prefill = {}, returnFocusRef, initialHours, previewOnly = false }) {
  const dialogRef = useRef(null)
  const closeTimer = useRef(null)
  const requestGeneration = useRef(0)
  const [form, setForm] = useState(() => createInitialForm())
  const [hours, setHours] = useState(() => initialHours || getHours())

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
    if (!open) return
    const previous = returnFocusRef?.current || document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const dialog = dialogRef.current
    const controls = () => [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]')]
    controls()[0]?.focus()
    function onKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); onClose?.(); return }
      if (event.key !== 'Tab') return
      const list = controls(), first = list[0], last = list.at(-1)
      if (!list.length) { event.preventDefault(); dialog.focus(); return }
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault(); last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      requestGeneration.current += 1
      window.clearTimeout(closeTimer.current)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
      if (previous?.closest('#primary-nav')?.inert) document.getElementById('hamburger')?.focus()
      else if (previous?.isConnected) previous.focus()
    }
  }, [open, onClose, returnFocusRef])

  useEffect(() => {
    if (previewOnly) return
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
  }, [previewOnly])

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
      <div className="booking-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="booking-title" tabIndex={-1}>
        <div className="booking-modal-header">
          <h2 id="booking-title" className="booking-modal-title">
            {isTastingBooking ? 'Boka plats' : 'Boka bord'}
          </h2>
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
                  min={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date())}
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
                  type="time"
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

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="booking-guests">Antal personer:</label>
                <input
                  type="number"
                  min="1" max="100" step="1"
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

            {success && <div role="status" className="booking-msg-success">{success}</div>}
            {error && <div role="alert" className="booking-msg-error">{error}</div>}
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
    if (previewOnly) {
      setError('Testläge: ingen bokningsförfrågan har skickats.')
      return
    }
    const generation = requestGeneration.current
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      await submitBookingRequest(form)
      if (generation !== requestGeneration.current) return
      setSuccess('Tack! Din bokningsförfrågan skickades.')
      closeTimer.current = window.setTimeout(() => {
        onClose && onClose()
      }, 1200)
    } catch (err) {
      if (generation !== requestGeneration.current) return
      setError(
        err?.status >= 500
          ? 'Kunde inte skicka bokningen just nu. Försök igen om en stund.'
          : err.message || 'Kunde inte skicka bokningen.'
      )
    } finally {
      if (generation === requestGeneration.current) setLoading(false)
    }
  }
}
