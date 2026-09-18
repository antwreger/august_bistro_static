import LoadError from '../components/LoadError'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import Header from '../components/Header'
import { Link } from 'react-router-dom'
import { loadTastings } from '../utils/dataProvider'
import Footer from '../components/Footer'
import React, { useEffect, useState } from 'react'
import Seo from '../components/Seo'
import BackgroundImage from '../components/BackgroundImage'
import intebrakvalleImg from '../images/bust.webp'
import '../aktuellt.css'

export default function DryckesprovningarPage() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [tastings, setTastings] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const perPage = 4
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(tastings.length / perPage))

  useEffect(() => {
    let active = true

    loadTastings()
      .then((rows) => {
        if (active) {
          setTastings(rows)
          setIsLoaded(true)
        }
      })
      .catch(() => {
        if (active) {
          setLoadError(true)
          setIsLoaded(true)
        }
      })

    return () => {
      active = false
    }
  }, [])
  return (
    <div className="app-root">
      <Seo
        title="Whiskeyprovning nära göteborg"
        description="Boka whiskey- och romprovningar hos August Bistro. Utforska ett stort utbud av whisky och rom i en personlig bistromiljö nära Göteborg."
        keywords="whiskeyprovning Göteborg, romprovning Göteborg, dryckesprovning Göteborg, August Bistro, whiskybar"
      />
      <Header />
      <main>

      <section className="news-section" id="news">
        <BackgroundImage
          src={intebrakvalleImg}
          alt="Springbank Whiskeyflaskor på August bistro i Göteborgsområdet"
          dim={0.65}
        >
          <div className="news-content aktuellt-content">
            <div className="news-text-content">
              <div className="news-header">
                <h1>Kommande dryckesprovningar</h1>
              </div>
              <p>
                Våra kommande dryckesprovningar — boka plats och läs mer om
                varje event.
              </p>
            </div>

            {loadError ? <LoadError /> : isLoaded && tastings.length === 0 ? (
              <div className="news-empty-state" role="status">
                <h2>Inga kommande provningar just nu</h2>
                <p>Nya provningstillfällen publiceras här.</p>
              </div>
            ) : (
              <div className="news-grid">
                {tastings
                  .slice((currentPage - 1) * perPage, currentPage * perPage)
                  .map((t) => (
                    <Link to={`/tasting/${t.id}`} key={t.id}>
                      <article className="news-card">
                        <div className="news-wrapper">
                          <div className="news-meta">
                            <small className="news-date">
                              {t.date}
                              {t.time ? ` · ${t.time}` : ''}
                            </small>
                          </div>
                          <h2 className="news-title">{t.title}</h2>
                          <p className="news-excerpt">{t.excerpt}</p>
                          <p className="more-info">Läs mer</p>
                        </div>
                      </article>
                    </Link>
                  ))}
              </div>
            )}

            {tastings.length > 0 && (
              <div className="news-grid-footer">
                <div className="news-grid-info">
                  <small>{tastings.length} provningar</small>
                </div>
                {totalPages > 1 && (
                  <div className="pagination">
                    <button
                      className="page-btn"
                      onClick={() =>
                        setCurrentPage((p) => Math.max(1, p - 1))
                      }
                      disabled={currentPage === 1}
                    >
                      ‹
                    </button>
                    {Array.from({ length: totalPages }).map((_, idx) => {
                      const page = idx + 1
                      return (
                        <button
                          key={page}
                          className={`page-btn ${page === currentPage ? 'active' : ''}`}
                          onClick={() => setCurrentPage(page)}
                        >
                          {page}
                        </button>
                      )
                    })}
                    <button
                      className="page-btn"
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={currentPage === totalPages}
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </BackgroundImage>
      </section>
      </main>
      <Footer />
    </div>
  )
}
