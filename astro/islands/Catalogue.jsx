import { useState, useEffect, useCallback } from 'react'
import CatalogueView from '../../src/components/CatalogueView'
import DrinkCard from '../../src/components/DrinkCard'

function CatalogueLink({ to, children, ...props }) {
  return <a href={to} {...props}>{children}</a>
}
function CatalogueCard(props) {
  return <DrinkCard {...props} nativeDisclosure />
}

export default function Catalogue({ data }) {
  // The server and first client render both show the full catalogue.
  const [query, setQuery] = useState('')
  useEffect(() => {
    const restore = () => setQuery(window.location.search.slice(1))
    restore()
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  const setSearchParams = useCallback(updater => {
    const previous = new URLSearchParams(window.location.search)
    const next = typeof updater === 'function' ? updater(previous) : updater
    const url = new URL(window.location.href)
    url.search = next.toString()
    window.history.replaceState(window.history.state, '', url)
    setQuery(next.toString())
  }, [])
  return <CatalogueView data={data} searchParams={new URLSearchParams(query)}
    setSearchParams={setSearchParams} LinkComponent={CatalogueLink} CardComponent={CatalogueCard} />
}
