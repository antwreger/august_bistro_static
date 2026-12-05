import { longDate } from '../../src/components/TastingRows'

// Renders nothing without published posts, so the home page keeps its rhythm.
export default function HomeNews({ items }) {
  if (!items?.length) return null
  const shown = items.slice(0, 3)
  return <section className="home-news" id="aktuellt" aria-labelledby="home-news-title">
    <h2 id="home-news-title">Aktuellt</h2>
    <div className={`home-news__list home-news__list--${shown.length}`}>
      {shown.map(item => <article className="home-news__item" key={item.id}>
        <small>{longDate(item.date)}</small>
        <h3>{item.title}</h3>
        {item.excerpt && <p>{item.excerpt}</p>}
        <a href={`/news/${item.id}`} aria-label={`Läs mer: ${item.title}`}>Läs mer ›</a>
      </article>)}
    </div>
    {items.length > 3 && <a className="home-news__all" href="/aktuellt">Alla inlägg</a>}
  </section>
}
