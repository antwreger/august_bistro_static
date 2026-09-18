import LoadError from '../components/LoadError'
import Header from '../components/Header'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import { Link } from 'react-router-dom'
import { loadNews } from '../utils/dataProvider'
import React, { useEffect, useState } from 'react'
import Footer from '../components/Footer'
import Seo from '../components/Seo'
import BackgroundImage from '../components/BackgroundImage'
import aktuelltBgImg from '../images/enigma.webp'
import '../aktuellt.css'

export default function Aktuellt() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [news, setNews] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const perPage = 4
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(news.length / perPage))

  useEffect(() => {
    let active = true

    loadNews()
      .then((rows) => {
        if (active) {
          setNews(rows)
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
    <>
      <Seo
        title="Aktuellt & Nyheter hos August Bistro"
        description="Senaste nyheterna från August Bistro – dryckesprovningar, nya flaskor och evenemang för whisky- och dryckesintresserade i Göteborgsområdet."
        keywords="whiskynyheter, whiskyprovningar, August Bistro, Göteborg"
      />
      <Header />
      <div className="app-root">
      <main>
        <section className="news-section aktuellt-section" id="news">
          <BackgroundImage
            src={aktuelltBgImg}
            alt="whiskeyflaska på august bistro precis utanför göteborg"
            dim={0.65}
          >
            <div className="news-content aktuellt-content">
              <div className="news-text-content">
                <div className="news-header">
                  <h1>Aktuellt hos August Bistro</h1>
                </div>
                <p>
                  Detta händer hos oss på August Bistro — provningar, nya
                  flaskor och evenemang.
                </p>
              </div>
              
              {loadError ? <LoadError /> : isLoaded && news.length === 0 ? (
                <div className="news-empty-state" role="status">
                  <h2>Inga aktuella inlägg just nu</h2>
                  <p>Nya provningar och nyheter publiceras här.</p>
                </div>
              ) : (
                <div className="news-grid">
                  {news
                    .slice((currentPage - 1) * perPage, currentPage * perPage)
                    .map((n) => (
                      <Link to={`/news/${n.id}`} key={n.id}>
                        <article className="news-card">
                          <div className="news-wrapper">
                            <div className="news-meta">
                              <small className="news-date">{n.date}</small>
                            </div>
                            <h2 className="news-title">{n.title}</h2>
                            <p className="news-excerpt">{n.excerpt}</p>
                            <p className="more-info">Läs mer och boka här</p>
                          </div>
                        </article>
                      </Link>
                    ))}
                </div>
              )}

              {news.length > 0 && (
                <div className="news-grid-footer">
                  <div className="news-grid-info">
                    <small>{news.length} artiklar</small>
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
    </>
  )
}
