import MobileNav from '../components/MobileNav'
import Carousel from '../components/Carousel'
import Header from '../components/Header'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import { Link } from 'react-router-dom'
import NEWS from '../data/newsData'
import React, { useState } from 'react'
import '../aktuellt.css'

export default function App() {
  useFadeOnScroll();
  useFadeNearHeader();
  useScrollToMiddle();
  const perPage = 6
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(NEWS.length / perPage))
  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <section className="news-section" id="news">
        <div id="hero-bg" className="hero-bg"></div>
        <Carousel />
        <div className="news-content">
          <div className='news-text-content'>
            <div className="news-header" role="banner">
              <h1>Aktuellt hos August Bistro</h1>
            </div>
            <p>Senaste uppdateringarna från August Bistro — provningar, nya flaskor och evenemang.</p>
          </div>
         

          <div className="news-grid">
            {NEWS.slice((currentPage - 1) * perPage, currentPage * perPage).map((n) => (
              <Link to={`/blob/${n.id}`}>
              <article key={n.id} className="news-card">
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
              <small>{NEWS.length} artiklar</small>
            </div>
            <div className="pagination">
              <button className="page-btn" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>‹</button>
              {Array.from({ length: totalPages }).map((_, idx) => {
                const page = idx + 1
                return (
                  <button key={page} className={`page-btn ${page === currentPage ? 'active' : ''}`} onClick={() => setCurrentPage(page)}>
                    {page}
                  </button>
                )
              })}
              <button className="page-btn" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>›</button>
            </div>
          </div>
          </div>
      </section>
      
      <section className="booking-hero">
        <img src={new URL('../images/table.jpg', import.meta.url).href} loading="lazy" className="booking-img" alt="August Bistro interiör" />
      </section>


        <section className="findus-section" id="findus">
        <div className="findus-content">
          <h2>Hitta Oss</h2>
          <div className="contact-info">
            <div className="address">
              <h3>Adress</h3>
              <p>Västra Gatan 62<br />442 31 Kungälv</p>
            </div>
            <div className="contact">
              <h3>Kontakt</h3>
              <p>Telefon: 0706-730 442<br />E-post: info@augustbistro.se</p>
            </div>
            <div className="hours">
              <h3>Öppettider</h3>
              <p>Tisdag - Torsdag: 16:00 - 22:00<br />
                 Fredag - Lördag: 16:00 - 23:00<br />
                 Söndag - Måndag: Stängt</p>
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
