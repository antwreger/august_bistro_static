import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { loadMenu } from '../utils/dataProvider'
import { useBooking } from '../context/BookingContext'
import { scrollToId } from '../hooks/useScrollToMiddle'
import MenuView from './MenuView'

export default function Menu() {
  const { openModal } = useBooking()
  const location = useLocation()
  const [sections, setSections] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [isMenuLoaded, setIsMenuLoaded] = useState(false)

  useEffect(() => {
    let active = true

    loadMenu()
      .then((rows) => {
        if (active) {
          setSections(rows)
          setIsMenuLoaded(true)
        }
      })
      .catch(() => {
        if (active) {
          setLoadError(true)
          setIsMenuLoaded(true)
        }
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isMenuLoaded || location.hash !== '#dynamic-menu') return undefined

    const timeoutId = window.setTimeout(() => {
      scrollToId(location.hash)
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isMenuLoaded, location.hash])

  return <MenuView sections={sections} loadError={loadError} isMenuLoaded={isMenuLoaded} onBook={openModal} />
}
