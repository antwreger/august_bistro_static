import { normalizeRichTextHtml } from '../utils/sanitizeHtml'
import { formatArticleHtml } from '../utils/articleHtml'
import { fullDate, hasValue } from './TastingRows'

export default function TastingArticle({ item }) {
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
    {item.thumbnail && <div className="blob-image-wrapper"><img src={item.thumbnail} alt={item.title} className="blob-image" /></div>}
    <div className="blob-content"><div className="blob-rich-text-content" dangerouslySetInnerHTML={{ __html: content }} /></div>
    <div className="blob-actions">
      <a href="/dryckesprovningar" className="btn">Tillbaka till provningar</a>
    </div>
  </main>
}
