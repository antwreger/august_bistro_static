import BackgroundImage from './BackgroundImage'
import LoadError from './LoadError'
import background from '../images/enigma.webp'
import TastingRows, { splitTastings, longDate, displayDate } from './TastingRows'

export const NEWS_PER_PAGE = 4
export const newsPageHref = page => page === 1 ? '/aktuellt' : `/aktuellt/sida/${page}`
export const tastingPageHref = page => page === 1 ? '/dryckesprovningar' : `/dryckesprovningar/sida/${page}`

// Vite supplies client state; Astro supplies one complete static page at a time.
export default function NewsListing({ news, currentPage = 1, loadError = false, isLoaded = true, LinkComponent = 'a', onPageChange, kind = 'news', today }) {
  const tastings = kind === 'tastings'
  const pageHref = tastings ? tastingPageHref : newsPageHref
  const totalPages = Math.max(1, Math.ceil(news.length / NEWS_PER_PAGE))
  function PageControl({ page, children, disabled = false, active = false, label }) {
    const props = { className: `page-btn${active ? ' active' : ''}`, 'aria-label': label, 'aria-current': active ? 'page' : undefined }
    if (onPageChange) return <button {...props} disabled={disabled} onClick={() => onPageChange(page)}>{children}</button>
    if (disabled) return <span {...props} aria-disabled="true">{children}</span>
    return <a {...props} href={pageHref(page)}>{children}</a>
  }
  if (tastings) {
    const { upcoming, past } = splitTastings(news, today)
    const pages = Math.max(1, Math.ceil(upcoming.length / NEWS_PER_PAGE))
    return <section className="about-section tastings-page" id="news">
      <div className="about-content">
        <h1>Provningar</h1>
        <p>Våra kommande provningar — boka plats och läs mer om varje event.</p>
        {loadError ? <LoadError /> : !isLoaded ? null : upcoming.length === 0
          ? <p className="tastings-page__none" role="status">Inga kommande provningar just nu. Nya tillfällen publiceras här.</p>
          : <TastingRows items={upcoming.slice((currentPage - 1) * NEWS_PER_PAGE, currentPage * NEWS_PER_PAGE)} linkText="Läs mer och boka ›" clamp />}
        {pages > 1 && <nav className="pagination tastings-page__pages" aria-label="Provningssidor">
          <PageControl page={currentPage - 1} disabled={currentPage === 1} label="Föregående sida">‹</PageControl>
          {Array.from({ length: pages }, (_, index) => index + 1).map(page => <PageControl key={page} page={page} active={page === currentPage} label={`Sida ${page}`}>{page}</PageControl>)}
          <PageControl page={currentPage + 1} disabled={currentPage === pages} label="Nästa sida">›</PageControl>
        </nav>}
        {isLoaded && !loadError && past.length > 0 && <div className="tastings-page__past">
          <h2>Tidigare provningar</h2>
          <ul>{past.slice(0, 3).map(item => <li key={item.id}><a href={`/tasting/${item.id}`}><span>{longDate(item.date)}</span> <b>{item.title}</b></a></li>)}</ul>
        </div>}
        <p className="tastings-page__private">Vi tar mycket gärna emot privata abonneringar. <a href="/#findus">Kontakta oss</a> för att planera er tillställning.</p>
        <div className="btn_row"><a href="/dryck#catalogue" className="btn">Whiskey &amp; Rom</a></div>
      </div>
    </section>
  }
  const image = background
  return <section className={`news-section${tastings ? '' : ' aktuellt-section'}`} id="news">
    <BackgroundImage src={image.src || image} alt="whiskeyflaska på august bistro precis utanför göteborg" dim={0.65}>
      <div className="news-content aktuellt-content">
        <div className="news-text-content">
          <div className="news-header"><h1>{tastings ? 'Kommande dryckesprovningar' : 'Aktuellt hos August Bistro'}</h1></div>
          <p>{tastings ? 'Våra kommande dryckesprovningar — boka plats och läs mer om varje event.' : 'Detta händer hos oss på August Bistro — provningar, nya flaskor och evenemang.'}</p>
        </div>
        {loadError ? <LoadError /> : isLoaded && news.length === 0 ? <div className="news-empty-state" role="status">
          <h2>{tastings ? 'Inga kommande provningar just nu' : 'Inga aktuella inlägg just nu'}</h2><p>{tastings ? 'Nya provningstillfällen publiceras här.' : 'Nya provningar och nyheter publiceras här.'}</p>
        </div> : <div className="news-grid">
          {news.slice((currentPage - 1) * NEWS_PER_PAGE, currentPage * NEWS_PER_PAGE).map(item => <LinkComponent href={`/${tastings ? 'tasting' : 'news'}/${item.id}`} key={item.id} aria-labelledby={`${kind}-title-${item.id}`}>
            <article className="news-card"><div className="news-wrapper">
              <div className="news-meta"><small className="news-date">{displayDate(item.date)}{tastings && item.time ? ` · ${item.time}` : ''}</small></div>
              <h2 className="news-title" id={`${kind}-title-${item.id}`}>{item.title}</h2>
              <p className="news-excerpt">{item.excerpt}</p>
              <p className="more-info">{tastings ? 'Läs mer' : 'Läs mer och boka här'}</p>
            </div></article>
          </LinkComponent>)}
        </div>}
        {news.length > 0 && <div className="news-grid-footer">
          <div className="news-grid-info"><small>{news.length} {tastings ? 'provningar' : 'artiklar'}</small></div>
          {totalPages > 1 && <nav className="pagination" aria-label={tastings ? 'Provningssidor' : 'Artikelsidor'}>
            <PageControl page={currentPage - 1} disabled={currentPage === 1} label="Föregående sida">‹</PageControl>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map(page => <PageControl key={page} page={page} active={page === currentPage} label={`Sida ${page}`}>{page}</PageControl>)}
            <PageControl page={currentPage + 1} disabled={currentPage === totalPages} label="Nästa sida">›</PageControl>
          </nav>}
        </div>}
      </div>
    </BackgroundImage>
  </section>
}
