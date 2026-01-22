import { useState, useMemo } from 'react'
import MobileNav from '../components/MobileNav'
import Carousel from '../components/Carousel'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import Header from '../components/Header'
import BOTTLES from '../data/bottlesData'
import '../dryck.css'
import '../aktuellt.css'

function DrinkCard({ item }) {
  const [expanded, setExpanded] = useState(false)

  // Determine if we have extra info to show
  // (We show a few fields in summary, rest in details)
  const hasDetails = true

  return (
    <li className={`dryck-item ${expanded ? 'expanded' : ''}`}>
      <div
        className="dryck-item-header"
        onClick={() => setExpanded(!expanded)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setExpanded(!expanded)
        }}
      >
        <div className="dryck-info-left">
          <div className="dryck-name">{item.namn}</div>
          <div className="dryck-meta">
            {item.ålder}{' '}
            {item.ålder !== 'NAS' &&
            item.ålder !== 'blend' &&
            !item.ålder.includes('år')
              ? 'år'
              : ''}{' '}
            • {item.procent} • {item.pris} kr/cl
          </div>
        </div>
        <div className="dryck-info-right">
          <span className="dryck-more-link">
            {expanded ? 'Stäng' : 'Mer info'}
          </span>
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
            {item.region && (
              <div className="detail-row">
                <span className="detail-label">Region/Land:</span>
                <span className="detail-value">
                  {item.region}, {item.land}
                </span>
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
            {item.buteljerare && (
              <div className="detail-row">
                <span className="detail-label">Buteljerare:</span>
                <span className="detail-value">{item.buteljerare}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

export default function App() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const { whiskey = [], rums = [] } = BOTTLES || {}
  const [search, setSearch] = useState('')

  const filteredWhiskey = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return whiskey
    return whiskey.filter((w) => (w.namn || '').toLowerCase().includes(q))
  }, [search, whiskey])

  const filteredRums = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rums
    return rums.filter((r) => (r.namn || '').toLowerCase().includes(q))
  }, [search, rums])

  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <section className="dryck-page-section" id="news">
        <div id="hero-bg" className="hero-bg"></div>
        {/* Reuse carousel if needed or remove for this page style 
            The screenshot doesn't clearly show a carousel, but the previous code had it.
            I will keep it for now as part of "layout". 
        */}
        <Carousel />

        <div className="dryck-content-container">
          {/* Top Bar inside content logic */}
          <div className="dryck-top-bar">
            <button className="filter-btn">= Filter</button>
            <div className="search-wrap">
              <input
                type="text"
                placeholder="Sök dryck..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span className="search-icon">🔍</span>
            </div>
          </div>

          <div className="dryck-grid">
            <div className="dryck-column">
              <h2 className="dryck-cat-title">
                Whiskey ({filteredWhiskey.length})
              </h2>
              <ul className="dryck-list">
                {filteredWhiskey.map((item) => (
                  <DrinkCard key={item.id} item={item} />
                ))}
              </ul>
            </div>

            <div className="dryck-column">
              <h2 className="dryck-cat-title">Rom ({filteredRums.length})</h2>
              <ul className="dryck-list">
                {filteredRums.map((item) => (
                  <DrinkCard key={item.id} item={item} />
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
      <footer>
        <p>© 2025 August Bistro</p>
      </footer>
    </div>
  )
}
