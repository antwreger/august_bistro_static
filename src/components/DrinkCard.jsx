import { useState } from 'react'

export default function DrinkCard({ item, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  const age = String(item.ålder ?? '').trim()
  const ageLabel = /^\d+(?:[.,]\d+)?$/.test(age) ? `${age} år` : age

  return (
    <li className={`dryck-item ${expanded ? 'expanded' : ''}`}>
      <div
        className="dryck-item-header"
        onClick={() => setExpanded(!expanded)}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Stäng detaljer för' : 'Visa mer info om'} ${item.namn}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded) }
        }}
      >
        <div className="dryck-info-left">
          <div className="dryck-name">{item.namn}</div>
          <div className="dryck-meta">
            {[ageLabel, item.procent, `${item.pris} kr/cl`].filter(Boolean).join(' • ')}
          </div>
        </div>
        <div className="dryck-info-right">
          <span
            className={`dryck-more-chevron ${expanded ? 'open' : ''}`}
            aria-hidden="true"
          />
        </div>
      </div>

      {expanded && (
        <div className="dryck-details-panel">
          <div className="dryck-details-grid">
            {item.fat && (
              <div className="detail-row">
                <span className="detail-label">Fat:</span>
                <span className="detail-value">{item.fat}</span>
              </div>
            )}
            {item.rökighet && (
              <div className="detail-row">
                <span className="detail-label">Rökighet:</span>
                <span className="detail-value">{item.rökighet}</span>
              </div>
            )}
            {item.destilleri && (
              <div className="detail-row">
                <span className="detail-label">Destilleri:</span>
                <span className="detail-value">{item.destilleri}</span>
              </div>
            )}
            {item.stil && (
              <div className="detail-row">
                <span className="detail-label">Stil:</span>
                <span className="detail-value">{item.stil}</span>
              </div>
            )}
            {item.importör && (
              <div className="detail-row">
                <span className="detail-label">Importör:</span>
                <span className="detail-value">{item.importör}</span>
              </div>
            )}
            {item.region && (
              <div className="detail-row detail-region-land">
                <span className="detail-label">Region/Land:</span>
                <span className="detail-value">
                  {item.region}, {item.land}
                </span>
              </div>
            )}
            {item.buteljerad && (
              <div className="detail-row detail-bottled-year">
                <span className="detail-label">Buteljerad:</span>
                <span className="detail-value">{item.buteljerad}</span>
              </div>
            )}
            {item.buteljerare && (
              <div className="detail-row detail-bottler">
                <span className="detail-label">Buteljerare:</span>
                <span className="detail-value">{item.buteljerare}</span>
              </div>
            )}
            {item.fritext && (
              <div className="detail-row detail-more-info">
                <span className="detail-label">Mer info:</span>
                <span className="detail-value">{item.fritext}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

