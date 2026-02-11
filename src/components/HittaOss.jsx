import { useState } from 'react'
import { getHours } from '../utils/dataProvider'
import './hittaOss.css'

export function HittaOss() {
  const [hours] = useState(() => getHours())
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
          </div>
          <div className="contact">
            <h3>Kontakt</h3>
            <p>
              Telefon: 0706-730 442
              <br />
              E-post: info@augustbistro.se
            </p>
          </div>
          <div className="hours">
            <h3>Öppettider</h3>
            <p>
              {hours.line1}
              <br />
              {hours.line2}
              <br />
              {hours.line3}
            </p>
            {hours.extraLines && hours.extraLines.length > 0 && (
              <div className="extra-hours">
                {hours.extraLines.map((line, i) => (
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
