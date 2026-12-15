// Shared row list for upcoming tastings on the home page and the tastings page.
const date = iso => new Date(`${iso}T12:00:00Z`)
const format = (iso, options) => date(iso).toLocaleDateString('sv-SE', { timeZone: 'UTC', ...options }).replace('.', '')
export const shortDate = iso => format(iso, { day: 'numeric', month: 'short' })
export const weekday = iso => format(iso, { weekday: 'short' })
export const longDate = iso => format(iso, { day: 'numeric', month: 'long', year: 'numeric' })
// News dates are free text; only ISO dates are reformatted.
export const displayDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? longDate(value) : (value || '')
export const fullDate = iso => {
  const text = format(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return text[0].toUpperCase() + text.slice(1)
}
export const hasValue = value => value != null && String(value).trim() !== ''

// Europe/Stockholm calendar date when the static page is built.
export const buildDate = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
export const splitTastings = (items, today = buildDate()) => ({
  upcoming: items.filter(item => item.date >= today).sort((a, b) => a.date.localeCompare(b.date)),
  past: items.filter(item => item.date < today).sort((a, b) => b.date.localeCompare(a.date)),
})

export default function TastingRows({ items, linkText = 'Läs mer ›', clamp = false }) {
  return <ul className={`tasting-rows${clamp ? ' tasting-rows--clamp' : ''}`}>
    {items.map(item => <li key={item.id}>
      <a className="tasting-row" href={`/tasting/${item.id}`}>
        {/* The article's cover image with the date on it; a dark date tile without one keeps rows aligned. */}
        <span className={`tasting-row__media${item.thumbnail ? '' : ' tasting-row__media--empty'}`}>
          {item.thumbnail && <img src={item.thumbnail} alt="" loading="lazy" decoding="async" />}
          <span className="tasting-row__date">
            <b>{shortDate(item.date)}</b>
            <small>{weekday(item.date)}{item.time ? ` · ${item.time}` : ''}</small>
          </span>
        </span>
        <span className="tasting-row__body">
          <span className="tasting-row__title">{item.title}</span>
          {item.excerpt && <span className="tasting-row__excerpt">{item.excerpt}</span>}
        </span>
        <span className="tasting-row__meta">
          {hasValue(item.price) && <span>{item.price} kr per person</span>}
          <span className="tasting-row__more">{linkText}</span>
        </span>
      </a>
    </li>)}
  </ul>
}
