import { useEffect, useMemo, useState } from 'react'
import { getHours, getPublicHours } from '../utils/dataProvider'
import './hittaOss.css'

export function HittaOss({ initialHours, liveHours = true }) {
  const [hours, setHours] = useState(() => initialHours || getHours())

  useEffect(() => {
    if (!liveHours) return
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
  }, [liveHours])

  const hoursLines = useMemo(() => {
    if (Array.isArray(hours?.lines) && hours.lines.length > 0) {
      return hours.lines
    }

    return [
      hours?.line1,
      hours?.line2,
      hours?.line3,
      ...(Array.isArray(hours?.extraLines) ? hours.extraLines : []),
    ].filter(Boolean)
  }, [hours])

  const primaryLines = hoursLines.slice(0, 3)
  const extraLines = hoursLines.slice(3)

  return (
    <section className="findus-section" id="findus">
      <div className="findus-content">
        <h2>Hitta Oss</h2>
        <div className="contact-info">
          <div className="address">
            <h3>Adress</h3>
            <p>
              Västra Gatan 62
              <br />
              442 31 Kungälv
            </p>
            <p className="find-us-link">
              <a
                className="contact-link"
                href="https://www.google.com/maps/search/?api=1&query=V%C3%A4stra+Gatan+62%2C+442+31+Kung%C3%A4lv"
                target="_blank"
                rel="noreferrer"
              >
                Hitta hit
              </a>
            </p>
          </div>
          <div className="contact">
            <h3>Kontakt</h3>
            <p>
              Telefon: 0706-730 442
              <br />
              E-post: <a className="contact-link" href="mailto:info@augustbistro.se">info@augustbistro.se</a>
            </p>
          </div>
          <div className="hours">
            <h3>Öppettider</h3>
            {hoursLines.length > 0 ? (
              <p>
                {primaryLines[0] || ''}
                <br />
                {primaryLines[1] || ''}
                <br />
                {primaryLines[2] || ''}
              </p>
            ) : (
              <p>Kontakta oss för aktuella öppettider.</p>
            )}
            {extraLines.length > 0 && (
              <div className="extra-hours">
                {extraLines.map((line, i) => (
                  <p key={i} className="extra-line">
                    {line}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export default HittaOss
