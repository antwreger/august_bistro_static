import LoadError from '../components/LoadError'
import React, { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { loadNews, loadTastings } from '../utils/dataProvider'
import { useBooking } from '../context/BookingContext'
import Header from '../components/Header'
import Seo from '../components/Seo'
import { sanitizeRichTextHtml } from '../utils/sanitizeHtml'
import '../index.css'
import '../blob.css'

export default function Blob({ type }) {
  const { id } = useParams()
  const { openModal } = useBooking()
  const [data, setData] = useState([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let active = true
    setIsLoaded(false)
    setLoadError(false)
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
          setLoadError(true)
          setIsLoaded(true)
        }
      })

    return () => {
      active = false
    }
  }, [type])

  if (loadError) return <><Header /><main className="blob-not-found"><LoadError /></main></>

  if (!isLoaded) {
    return (
      <>
        <Header />
        <main className="blob-not-found">
          <h1>Laddar...</h1>
        </main>
      </>
    )
  }

  const item = data.find((entry) => String(entry?.id) === String(id))
  const sanitizedNewsContent =
    type === 'news' ? sanitizeRichTextHtml(item?.content) : ''
  const sanitizedTastingDetails =
    type === 'tasting' ? sanitizeRichTextHtml(item?.details) : ''

  if (!item) {
    return (
      <>
        <Header />
        <main className="blob-not-found">
          <h1>{type === 'news' ? 'Artikel' : 'Provning'} hittades inte</h1>
          <p>Sidan finns inte eller har raderats.</p>
          <Link
            to={type === 'news' ? '/aktuellt' : '/dryckesprovningar'}
            className="btn"
          >
            Tillbaka
          </Link>
        </main>
      </>
    )
  }

  const seoTitle = `${item.title} – ${type === 'news' ? 'Aktuellt' : 'Dryckesprovning'}`
  const seoDescription =
    type === 'news'
      ? `Läs mer om ${item.title} hos August Bistro i Kungälv. Senaste nyheterna och whiskyuppdateringarna för Göteborgsområdet.`
      : `Boka ${item.title} - provning hos August Bistro i Kungälv med whisky, rom och drinkar.`

  return (
    <>
      <Seo
        title={seoTitle}
        description={seoDescription}
        keywords={`${
          type === 'news'
            ? 'whiskynyheter, Aktuellt'
            : 'whiskyprovning, dryckesprovning'
        }, August Bistro Kungälv`}
      />
      <Header />

      <main className="blob-container">
        {type === 'news' && (
          <div className="blob-date-wrapper">
            <small className="blob-date">{item.date}</small>
          </div>
        )}

        <h1 className="blob-title">{item.title}</h1>

        {type === 'tasting' && (
          <div className="blob-meta-row">
            <div className="blob-meta-item">
              <strong>Datum:</strong> {item.date}
            </div>
            <div className="blob-meta-item">
              <strong>Tid:</strong> {item.time || 'Ej angivet'}
            </div>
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
            <div
              className="blob-rich-text-content"
              dangerouslySetInnerHTML={{ __html: sanitizedNewsContent }}
            />
          ) : (
            <div
              className="blob-rich-text-content"
              dangerouslySetInnerHTML={{ __html: sanitizedTastingDetails }}
            />
          )}
        </div>

        <div className="blob-actions">
          {type === 'tasting' ? (
            <TastingBooking item={item} />
          ) : (
            <button className="btn CTA_btn" onClick={(event) => openModal({}, event.currentTarget)}>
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
      </main>
    </>
  )

}

  function TastingBooking({ item }) {
    const { openModal } = useBooking()

    const prefill = {
      booking_type: 'dryckesprovning',
      date: item.date || '',
      time: item.time || '',
      tastingTitle: item.title,
    }

    return (
      <button className="btn CTA_btn" onClick={(event) => openModal(prefill, event.currentTarget)}>
        Boka plats
      </button>
    )
  }
