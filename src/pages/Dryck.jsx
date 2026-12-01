import LoadError from '../components/LoadError'
import { useState, useEffect } from 'react'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import Header from '../components/Header'
import Footer from '../components/Footer'
import Seo from '../components/Seo'
import { getBottles } from '../utils/dataProvider'
import { previewBottles } from '../mockData/previewBottles'
import { Link, useSearchParams } from 'react-router-dom'
import '../dryck.css'
import '../aktuellt.css'
import CatalogueView from '../components/CatalogueView'

export default function App() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [searchParams, setSearchParams] = useSearchParams()
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState({ whiskey: [], rums: [] })

  useEffect(() => {
    getBottles()
      .then(setData)
      .catch(() => {
        if (import.meta.env.VITE_USE_MOCK_DATA === 'true') setData(previewBottles)
        else setLoadError(true)
      })
      .finally(() => setLoading(false))
  }, [])


  return (
    <div className="app-root">
      <Seo
        title="Dryck – ett stort utbud av whisky i Kungälv"
        description="Utforska August Bistros dryckesutbud i Kungälv med ett stort utbud av whisky, ett brett urval av rom och exklusiva drycker för whisky- och cocktailälskare i Göteborgsområdet."
        keywords="dryck Kungälv, whiskylista, whiskybar, ett stort utbud av whisky, August Bistro"
      />
      <Header />
      <main>
      {loadError && <LoadError message="Kunde inte ladda dryckeslistan." />}

      <CatalogueView data={data} loading={loading} loadError={loadError}
        searchParams={searchParams} setSearchParams={setSearchParams} LinkComponent={Link} />
      </main>
      <Footer />
    </div>
  )
}
