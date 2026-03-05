import { useEffect, useState } from 'react'
import { getMenu, loadMenu } from '../utils/dataProvider'
import { useBooking } from '../context/BookingContext'
import './menu.css'

export default function Menu() {
  const { openModal } = useBooking()
  const [sections, setSections] = useState(() => getMenu())

  useEffect(() => {
    let active = true

    loadMenu()
      .then((rows) => {
        if (active) setSections(rows)
      })
      .catch(() => {
        if (active) setSections(getMenu())
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <section className="menu-section fade-near-header-text" id="meny">
      <img
        src={new URL('../images/table.jpg', import.meta.url).href}
        loading="lazy"
        className="booking-img"
        alt="August Bistro interiör"
      />
      <div className="menu-content">
        <div id="dynamic-menu">
          {sections &&
            sections.map((s, i) => (
              <div className="dyn-section" key={i}>
                <h3>{s.title}</h3>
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
          Boka ett bord
        </button>
      </div>
    </section>
  )
}
