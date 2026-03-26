import MobileNav from '../components/MobileNav'
import Header from '../components/Header'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import { Link } from 'react-router-dom'
import { getNews, loadNews } from '../utils/dataProvider'
import React, { useEffect, useState } from 'react'
import Footer from '../components/Footer'
import BackgroundImage from '../components/BackgroundImage'
import aktuelltBgImg from '../images/august2.avif'
import '../aktuellt.css'

export default function Aktuellt() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [news, setNews] = useState(() => getNews())
  const perPage = 6
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(news.length / perPage))

  useEffect(() => {
    let active = true

    loadNews()
      .then((rows) => {
        if (active) setNews(rows)
      })
      .catch(() => {
        if (active) setNews(getNews())
      })

    return () => {
      active = false
    }
  }, [])
  return (
    <>
      <Header />
      <MobileNav />
      <div className="app-root">
        <section className="news-section aktuellt-section" id="news">
          <BackgroundImage
            src={aktuelltBgImg}
            alt="Aktuellt background"
            dim={0.65}
            style={{ borderRadius: 0, height: 'auto', minHeight: '100vh' }}
          >
            <div className="news-content aktuellt-content">
              <div className="news-text-content">
                <div className="news-header" role="banner">
                  <h1>Aktuellt hos August Bistro</h1>
                </div>
                <p>
                  Senaste uppdateringarna från August Bistro — provningar, nya
                  flaskor och evenemang.
                </p>
              </div>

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
                          <h3 className="news-title">{n.title}</h3>
                          <p className="news-excerpt">{n.excerpt}</p>
                          <p className="more-info">Läs mer och boka här</p>
                        </div>
                      </article>
                    </Link>
                  ))}
              </div>

              <div className="news-grid-footer">
                <div className="news-grid-info">
                  <small>{news.length} artiklar</small>
                </div>
                <div className="pagination">
                  <button
                    className="page-btn"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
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
              </div>
            </div>
          </BackgroundImage>
        </section>
        <Footer />
      </div>
    </>
  )
}
