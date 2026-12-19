import { normalizeRichTextHtml } from '../utils/sanitizeHtml'
import { formatArticleHtml } from '../utils/articleHtml'
import { fullDate, hasValue, splitTastings } from './TastingRows'
import { DEFAULT_CONTACT } from '../utils/siteContent'

// Tastings are booked by e-mail: the button opens a prepared message.
const bookingMail = (item, email) => {
  const subject = `Bokning: ${item.title} ${fullDate(item.date)}`
  const body = `Hej!\n\nJag vill boka plats på ${item.title}, ${fullDate(item.date)}.\n\nNamn:\nAntal personer:\nTelefon:\n`
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export default function TastingArticle({ item, contact = DEFAULT_CONTACT }) {
  // Until the CMS has a field for it, a full tasting is recognised by its title.
  const bookable = splitTastings([item]).upcoming.length > 0 && !/fullbokad|fullsatt/i.test(item.title)
  const content = formatArticleHtml(normalizeRichTextHtml(item.details))
  return <main className="blob-container tasting-article">
    <a className="blob-crumb" href="/dryckesprovningar">‹ Alla provningar</a>
    <h1 className="blob-title">{item.title}</h1>
    <dl className="blob-facts">
      <div><dt>Datum</dt><dd>{fullDate(item.date)}</dd></div>
      {hasValue(item.time) && <div><dt>Tid</dt><dd>{item.time}</dd></div>}
      {hasValue(item.price) && <div><dt>Pris</dt><dd>{item.price} kr per person</dd></div>}
      {hasValue(item.spots) && <div><dt>Antal platser</dt><dd>{item.spots}</dd></div>}
    </dl>
    {bookable && <div className="tasting-book">
      <a className="btn CTA_btn" href={bookingMail(item, contact.email)}>Boka plats via mejl</a>
      <p>Eller mejla oss på {contact.email}</p>
    </div>}
    {item.thumbnail && <div className="blob-image-wrapper"><img src={item.thumbnail} alt={item.title} className="blob-image" /></div>}
    <div className="blob-content"><div className="blob-rich-text-content" dangerouslySetInnerHTML={{ __html: content }} /></div>
    <div className="blob-actions">
      <a href="/dryckesprovningar" className="btn">Tillbaka till provningar</a>
    </div>
  </main>
}
