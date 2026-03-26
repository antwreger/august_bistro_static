import React, { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  getTastings,
  getNews,
  loadNews,
  loadTastings,
} from '../utils/dataProvider'
import { useBooking } from '../context/BookingContext'
import Header from '../components/Header'
import '../index.css'
import '../blob.css'

export default function Blob({ type }) {
  const { id } = useParams()
  const nid = Number(id)
  const { openModal } = useBooking()
  const [data, setData] = useState(() =>
    type === 'news' ? getNews() : getTastings()
  )
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    let active = true
    const loader = type === 'news' ? loadNews : loadTastings

    loader()
      .then((rows) => {
        if (active) {
          setData(rows)
          setIsLoaded(true)
        }
      })
      .catch(() => {
        if (active) {
          setData(type === 'news' ? getNews() : getTastings())
          setIsLoaded(true)
        }
      })

    return () => {
      active = false
    }
  }, [type])

  if (!isLoaded) {
    return (
      <>
        <Header />
        <div className="blob-not-found">
          <h2>Laddar...</h2>
        </div>
      </>
    )
  }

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
          {type === 'tasting' ? (
            <TastingBooking item={item} />
          ) : (
            <button className="btn" onClick={() => openModal()}>
              Boka bord
            </button>
          )}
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
    const { openModal } = useBooking()

    const prefill = {
      booking_type: /rom/i.test(item.title) ? 'sprit-rom' : 'sprit-whiskey',
      date: item.date || '',
      subject: `Bokningsförfrågan – ${item.title}`,
      tastingTitle: item.title,
    }

    return (
      <button className="btn CTA_btn" onClick={() => openModal(prefill)}>
        Boka plats
      </button>
    )
  }
}
