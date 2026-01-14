import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import TASTINGS from '../data/tastingsData'
import BookingModal from '../components/BookingModal'
import Header from '../components/Header'
import '../index.css'

export default function Blob() {
  const { id } = useParams()
  const nid = Number(id)
  const item = TASTINGS.find((n) => n.id === nid)

  if (!item) {
    return (
      <>
        <Header />
        <div style={{ padding: 40, color: 'white' }}>
          <h2>Provning hittades inte</h2>
          <p>Evenemanget finns inte eller har raderats.</p>
          <Link to="/aktuellt" className="btn">Tillbaka</Link>
        </div>
      </>
    )
  }

  return (
    <>
      <Header />

      <div style={{ padding: 40, maxWidth: 900, margin: '0 auto', color: 'white' }}>
        {item.thumbnail && (
          <div style={{ marginBottom: 18 }}>
            <img
              src={item.thumbnail}
              alt={item.title}
              style={{ width: '100%', maxHeight: 420, objectFit: 'cover', borderRadius: 6 }}
            />
          </div>
        )}

        <div style={{ marginBottom: 12 }}>
          <small style={{ color: 'rgba(255,255,255,0.7)' }}>{item.date}</small>
        </div>

        <h1 style={{ color: 'var(--CTA_Color)' }}>{item.title}</h1>

        <div style={{ display: 'flex', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
          <div style={{ background: 'rgba(255,255,255,0.04)', padding: 10, borderRadius: 6 }}>
            <strong>Pris:</strong> {item.price} kr
          </div>
          <div style={{ background: 'rgba(255,255,255,0.04)', padding: 10, borderRadius: 6 }}>
            <strong>Platser:</strong> {item.spots}
          </div>
        </div>

        <p style={{ marginTop: 16, color: 'rgba(255,255,255,0.9)', lineHeight: 1.6 }}>
          {item.details}
        </p>

        <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
          <TastingBooking item={item} />
          <Link to="/aktuellt" className="btn">Tillbaka till aktuellt</Link>
        </div>
      </div>
    </>
  )

  function TastingBooking({ item }) {
    const [open, setOpen] = useState(false)

    function openBooking() {
      setOpen(true)
    }

    function closeBooking() {
      setOpen(false)
    }

    const prefill = {
      booking_type: /rom/i.test(item.title) ? 'sprit-rom' : 'sprit-whiskey',
      date: item.date || '',
      subject: `Bokningsförfrågan – ${item.title}`,
      tastingTitle: item.title,
    }

    return (
      <>
        <button className="btn CTA_btn" onClick={openBooking}>Boka plats</button>
        <BookingModal open={open} onClose={closeBooking} prefill={prefill} />
      </>
    )
  }
}