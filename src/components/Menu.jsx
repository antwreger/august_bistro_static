import LoadError from './LoadError'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { loadMenu } from '../utils/dataProvider'
import { useBooking } from '../context/BookingContext'
import { scrollToId } from '../hooks/useScrollToMiddle'
import './menu.css'

export default function Menu() {
  const { openModal } = useBooking()
  const location = useLocation()
  const [sections, setSections] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [isMenuLoaded, setIsMenuLoaded] = useState(false)

  useEffect(() => {
    let active = true

    loadMenu()
      .then((rows) => {
        if (active) {
          setSections(rows)
          setIsMenuLoaded(true)
        }
      })
      .catch(() => {
        if (active) {
          setLoadError(true)
          setIsMenuLoaded(true)
        }
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isMenuLoaded || location.hash !== '#dynamic-menu') return undefined

    const timeoutId = window.setTimeout(() => {
      scrollToId(location.hash)
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isMenuLoaded, location.hash])

  return (
    <section className="menu-section fade-near-header-text" id="meny">
      <div className="image-overlay">
        <img
          src={new URL('../images/table.webp', import.meta.url).href}
          loading="lazy"
          className="booking-img"
          alt="August Bistro interiör"
        />
      </div>
      <div className="menu-content">
        <h1 id="menu-title">Meny</h1>
        <div id="dynamic-menu">
          {loadError && <LoadError message="Kunde inte ladda matmenyn." />}
          {isMenuLoaded && !loadError && sections.length === 0 && (
            <p className="menu-empty">
              Menyn kan inte visas just nu. Kontakta oss gärna för dagens
              utbud.
            </p>
          )}
          {sections &&
            sections.map((s, i) => (
              <div className="dyn-section" key={i}>
                <h2>{s.title}</h2>
                <div className="dyn-section__items">
                  {s.items.map((it, j) => (
                    <div className="dyn-item" key={j}>
                      <div className="dyn-item__row">
                        <div className="dyn-item__title">{it.name}</div>
                        {it.price && (
                          <div className="dyn-item__price">{it.price}</div>
                        )}
                      </div>
                      {it.ingredients && (
                        <div className="dyn-item__ingredients">
                          {it.ingredients}
                        </div>
                      )}
                      {it.addons &&
                        it.addons.map((a, k) => (
                          <div className="dyn-item__addon" key={k}>
                            {a}
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>

        <button onClick={openModal} className="btn CTA_btn">
          Boka bord
        </button>
      </div>
    </section>
  )
}
