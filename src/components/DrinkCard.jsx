import { useState } from 'react'

export default function DrinkCard({ item, defaultExpanded = false, nativeDisclosure = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  const age = String(item.ålder ?? '').trim()
  const ageLabel = /^\d+(?:[.,]\d+)?$/.test(age) ? `${age} år` : age

  const HeaderTag = nativeDisclosure ? 'summary' : 'div'
  const handleKey = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setExpanded(!expanded)
    }
  }
  const header = (
      <HeaderTag
        className="dryck-item-header"
        onClick={nativeDisclosure ? undefined : () => setExpanded(!expanded)}
        role={nativeDisclosure ? undefined : "button"}
        tabIndex={0}
        aria-expanded={nativeDisclosure ? undefined : expanded}
        aria-label={`${expanded ? 'Stäng detaljer för' : 'Visa mer info om'} ${item.namn}`}
        onKeyDown={nativeDisclosure ? undefined : handleKey}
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
      </HeaderTag>
  )
  const details = (

        <div className="dryck-details-panel">
          <dl className="dryck-details-grid">
            {[
              ['Region', item.region ? [item.region, item.land].filter(Boolean).join(', ') : ''],
              ['Fat', item.fat],
              ['Rökighet', item.rökighet],
              ['Stil', item.stil],
              ['Destilleri', item.destilleri],
              ['Buteljerad', item.buteljerad],
              ['Buteljerare', item.buteljerare],
              ['Importör', item.importör],
              ['Mer info', item.fritext],
            ].filter(([, value]) => value).map(([label, value]) => (
              <div className="detail-row" key={label}>
                <dt className="detail-label">{label}</dt>
                <dd className="detail-value">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
  )
  return (
    <li className={`dryck-item ${expanded ? 'expanded' : ''}`} data-bottle-id={item.id}>
      {nativeDisclosure ? (
        <details className="native-disclosure" open={expanded}
          onToggle={event => setExpanded(event.currentTarget.open)}>
          {header}
          {details}
        </details>
      ) : <>{header}{expanded && details}</>}
    </li>
  )
}
