import Header from '../components/Header'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import { Link } from 'react-router-dom'
import { loadNews } from '../utils/dataProvider'
import React, { useEffect, useState } from 'react'
import Footer from '../components/Footer'
import Seo from '../components/Seo'
import NewsListing from '../components/NewsListing'
import '../aktuellt.css'

function NewsLink({ href, children }) { return <Link to={href}>{children}</Link> }

export default function Aktuellt() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [news, setNews] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)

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
        <NewsListing news={news} currentPage={currentPage} loadError={loadError} isLoaded={isLoaded}
          LinkComponent={NewsLink} onPageChange={setCurrentPage} />
        </main>
      <Footer />
      </div>
    </>
  )
}
