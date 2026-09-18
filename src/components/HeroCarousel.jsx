import React, { useEffect, useRef, useState } from 'react'

const images = [
  new URL('../images/bust_2.webp', import.meta.url).href,
  new URL('../images/bottles.webp', import.meta.url).href,
  new URL('../images/beer.webp', import.meta.url).href,
  new URL('../images/tasting.webp', import.meta.url).href,
  new URL('../images/books.webp', import.meta.url).href,
  new URL('../images/table.webp', import.meta.url).href,
  new URL('../images/perfection.webp', import.meta.url).href,
  new URL('../images/joker.webp', import.meta.url).href,
  new URL('../images/interior.webp', import.meta.url).href,
]

export default function HeroCarousel() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [prevIndex, setPrevIndex] = useState(-1)
  const [isLoaded, setIsLoaded] = useState(false)
  const intervalRef = useRef(null)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    let cancelled = false
    const img = new Image()
    img.src = images[0]

    const markLoaded = () => {
      if (!cancelled) setIsLoaded(true)
    }

    if (img.decode) {
      img.decode().then(markLoaded).catch(markLoaded)
    } else {
      img.onload = markLoaded
      img.onerror = markLoaded
    }

    return () => {
      cancelled = true
      img.onload = null
      img.onerror = null
    }
  }, [])

  useEffect(() => {
    if (!isLoaded || reducedMotion) return

    const nextIndex = (currentIndex + 1) % images.length
    const nextImage = new Image()
    nextImage.src = images[nextIndex]
    intervalRef.current = setInterval(() => {
      if (!nextImage.complete || !nextImage.naturalWidth) return
      setPrevIndex(currentIndex)
      setCurrentIndex(nextIndex)
    }, 6000)
    return () => clearInterval(intervalRef.current)
  }, [isLoaded, reducedMotion, currentIndex])

  return (
    <div className="hero-bg">
      {/* Overlay is handled by CSS .hero-bg::after or we can add it here if needed explicit control */}
      {images.map((src, index) => {
        const isActive = index === currentIndex
        const isPrev = index === prevIndex
        if (!isActive && !isPrev) return null
        // Keep zooming if active OR if it was the previous image (fading out)
        const shouldZoom = isActive || isPrev

        // Base classes
        let classes = 'carousel-image'
        if (isActive) classes += ' is-visible'
        if (shouldZoom) classes += ' is-zooming'

        return <img key={src} src={src} alt="" className={classes} />
      })}
    </div>
  )
}
