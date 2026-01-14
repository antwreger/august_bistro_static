import MobileNav from '../components/MobileNav'
import Carousel from '../components/Carousel'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import Header from '../components/Header'
import { Link } from 'react-router-dom'
import TASTINGS from '../data/tastingsData'
import React, { useState } from 'react'
import '../aktuellt.css'

export default function App() {
  useFadeOnScroll();
  useFadeNearHeader();
  useScrollToMiddle();
  const perPage = 6
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(TASTINGS.length / perPage))
  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <section className="news-section" id="news">
        <div id="hero-bg" className="hero-bg"></div>
        <Carousel />
        <div className="news-content">
          <div className="news-header" role="banner">
            <h1>HÄR LISTAR VI ALL JÄVLA SPRIT</h1>
          </div>
        </div>
      </section>     
      <footer>
        <p>© 2025 August Bistro</p>
      </footer>
    </div>

  )
}
