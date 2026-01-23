import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getTastings, getNews } from '../utils/dataProvider'
import BookingModal from '../components/BookingModal'
import Header from '../components/Header'
import '../index.css'
import '../blob.css'

export default function Blob({ type }) {
  const { id } = useParams()
  const nid = Number(id)

  const data = type === 'news' ? getNews() : getTastings()
  const item = data.find((n) => n.id === nid)

  if (!item) {
    return (
      <>
        <Header />
        <div className="blob-not-found">
          <h2>{type === 'news' ? 'Artikel' : 'Provning'} hittades inte</h2>
          <p>Sidan finns inte eller har raderats.</p>
          <Link
            to={type === 'news' ? '/aktuellt' : '/dryckesprovningar'}
            className="btn"
          >
            Tillbaka
          </Link>
        </div>
      </>
    )
  }

  return (
    <>
      <Header />

      <div className="blob-container">
        <div className="blob-date-wrapper">
          <small className="blob-date">{item.date}</small>
        </div>

        <h1 className="blob-title">{item.title}</h1>

        {type === 'tasting' && (
          <div className="blob-meta-row">
            <div className="blob-meta-item">
              <strong>Pris:</strong> {item.price} kr
            </div>
            <div className="blob-meta-item">
              <strong>Platser:</strong> {item.spots}
            </div>
          </div>
        )}
        {item.thumbnail && (
          <div className="blob-image-wrapper">
            <img src={item.thumbnail} alt={item.title} className="blob-image" />
          </div>
        )}

        {/* Content rendering: News content is 'content' (html sometimes?), Tasting is 'details' */}
        <div className="blob-content">
          {type === 'news' ? (
            <div dangerouslySetInnerHTML={{ __html: item.content }} />
          ) : (
            <p>{item.details}</p>
          )}
        </div>

        <div className="blob-actions">
          {type === 'tasting' && <TastingBooking item={item} />}
          <Link
            to={type === 'news' ? '/aktuellt' : '/dryckesprovningar'}
            className="btn"
          >
            Tillbaka till {type === 'news' ? 'aktuellt' : 'provningar'}
          </Link>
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
        <button className="btn CTA_btn" onClick={openBooking}>
          Boka plats
        </button>
        <BookingModal open={open} onClose={closeBooking} prefill={prefill} />
      </>
    )
  }
}
