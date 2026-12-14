import { useCallback, useEffect, useRef, useState } from 'react'

// Drawn, not typed: font glyphs sit off-centre in a round button.
const Chevron = ({ left }) => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor"
  strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={left ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>

// A swipeable row of cards for the home page. Without JavaScript it is a plain horizontal scroller.
// Cards arrive ready to render (an island takes no functions): { id, href, title, meta, excerpt, note, thumbnail, badge }.
// badge is an optional { day, month } date label, used for tastings.
// The image is optional. Renders nothing without cards, so the home page keeps its rhythm.
export default function HomeCarousel({ id, className = '', title, cards, allHref, allLabel }) {
  const track = useRef(null)
  const [current, setCurrent] = useState(0)
  // Controls appear only once the browser has measured that some cards are out of view.
  const [overflow, setOverflow] = useState(false)
  const count = cards?.length || 0
  useEffect(() => {
    const list = track.current
    if (!list) return
    const measure = () => setOverflow(list.scrollWidth > list.clientWidth + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [count])

  const go = useCallback(index => {
    const list = track.current
    if (!list) return
    const target = list.children[(index + count) % count]
    list.scrollTo({ left: target.offsetLeft - list.offsetLeft, behavior: 'smooth' })
  }, [count])

  const onScroll = useCallback(() => {
    const list = track.current
    if (!list) return
    const offsets = [...list.children].map(child => Math.abs(child.offsetLeft - list.offsetLeft - list.scrollLeft))
    setCurrent(offsets.indexOf(Math.min(...offsets)))
  }, [])

  if (!count) return null
  const controls = overflow && count > 1
  const heading = id + '-title'
  return <section className={`home-carousel ${className}`} id={id} aria-labelledby={heading} aria-roledescription="karusell">
    <h2 id={heading}>{title}</h2>
    <ul className={`home-carousel__track${controls ? '' : ' home-carousel__track--fits'}${count === 1 ? ' home-carousel__track--single' : ''}`}
      ref={track} onScroll={onScroll} tabIndex={controls ? 0 : undefined} aria-label={title}>
      {cards.map((card, index) => <li className={`home-carousel__card${card.thumbnail ? '' : ' home-carousel__card--text'}${card.badge ? ' home-carousel__card--dated' : ''}`} key={card.id}
        aria-roledescription="bild" aria-label={`${index + 1} av ${count}`}>
        {(card.thumbnail || card.badge) && <div className="home-carousel__media">
          {card.thumbnail && <img className="home-carousel__image" src={card.thumbnail} alt="" loading="lazy" decoding="async" />}
          {card.badge && <span className="home-carousel__badge" aria-hidden="true"><b>{card.badge.day}</b>{card.badge.month}</span>}
        </div>}
        <div className="home-carousel__body">
          {card.meta && <small>{card.meta}</small>}
          <h3>{card.title}</h3>
          {card.excerpt && <p>{card.excerpt}</p>}
          {card.note && <span className="home-carousel__note">{card.note}</span>}
          <a href={card.href} aria-label={`Läs mer: ${card.title}`}>Läs mer ›</a>
        </div>
      </li>)}
    </ul>
    {controls && <div className="home-carousel__controls">
      <button type="button" className="home-carousel__arrow" aria-label="Föregående" onClick={() => go(current - 1)}><Chevron left /></button>
      <div className="home-carousel__dots">
        {cards.map((card, index) => <button type="button" key={card.id} aria-label={`Visa ${index + 1} av ${count}`}
          aria-current={index === current || undefined} onClick={() => go(index)} />)}
      </div>
      <button type="button" className="home-carousel__arrow" aria-label="Nästa" onClick={() => go(current + 1)}><Chevron /></button>
    </div>}
    {allHref && <a className="home-carousel__all" href={allHref}>{allLabel}</a>}
  </section>
}
