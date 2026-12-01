import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import Header from '../components/Header'
import { Link } from 'react-router-dom'
import { loadTastings } from '../utils/dataProvider'
import Footer from '../components/Footer'
import React, { useEffect, useState } from 'react'
import Seo from '../components/Seo'
import NewsListing from '../components/NewsListing'
import '../aktuellt.css'

function TastingLink({ href, children }) { return <Link to={href}>{children}</Link> }

export default function DryckesprovningarPage() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [tastings, setTastings] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)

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

      <NewsListing news={tastings} currentPage={currentPage} loadError={loadError} isLoaded={isLoaded}
        kind="tastings" LinkComponent={TastingLink} onPageChange={setCurrentPage} />
      </main>
      <Footer />
    </div>
  )
}
