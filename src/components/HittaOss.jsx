import { DEFAULT_CONTACT } from '../utils/siteContent'
import { useEffect, useMemo, useState } from 'react'
import { getHours, getPublicHours } from '../utils/dataProvider'
import './hittaOss.css'

// Hours are free text such as "Fredag - Lördag: 16:00 - 23:00". Split at the first ": "
// into a label and a value so they line up; a line without one keeps its full width.
function HoursList({ lines, className }) {
  return <dl className={className}>
    {lines.map((line, i) => {
      // ": " separates label and value; a time such as 16:00 has no space after its colon.
      const at = line.indexOf(': ')
      const label = at > 0 ? line.slice(0, at).trim() : ''
      const value = label ? line.slice(at + 2).trim() : line
      return <div key={i} className={label ? '' : 'hours-row--full'}>
        {label && <dt>{label}</dt>}
        <dd className={/^stängt$/i.test(value) ? 'is-closed' : undefined}>{value}</dd>
      </div>
    })}
  </dl>
}

export function HittaOss({ initialHours, liveHours = true, contact = DEFAULT_CONTACT }) {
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
        <h2>Hitta oss</h2>
        <div className="contact-info">
          <div className="address">
            <h3>Adress</h3>
            <p>
              {contact.street}
              <br />
              {contact.postalCode} {contact.city}
            </p>
            <p className="find-us-link">
              <a
                className="contact-link"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${contact.street}, ${contact.postalCode} ${contact.city}`)}`}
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
              Telefon: <a className="contact-link" href={`tel:${contact.telephone}`}>{contact.phoneDisplay}</a>
              <br />
              E-post: <a className="contact-link" href={`mailto:${contact.email}`}>{contact.email}</a>
            </p>
          </div>
          <div className="hours">
            <h3>Öppettider</h3>
            {hoursLines.length > 0 ? (
              // One grid for both lists, so every time lines up in the same column.
              <div className="hours-table">
                <HoursList lines={primaryLines.filter(line => line.trim())} className="hours-list" />
                {extraLines.length > 0 && (
                  <div className="extra-hours">
                    <h4>Avvikande öppettider</h4>
                    <HoursList lines={extraLines.filter(line => line.trim())} className="hours-list hours-list--extra" />
                  </div>
                )}
              </div>
            ) : (
              <p>Kontakta oss för aktuella öppettider.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export default HittaOss
