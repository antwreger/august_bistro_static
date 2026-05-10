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
    if (!isLoaded) return

    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }

    intervalRef.current = setInterval(() => {
      setCurrentIndex((curr) => {
        setPrevIndex(curr)
        return (curr + 1) % images.length
      })
    }, 6000)

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [isLoaded])

  return (
    <div className="hero-bg">
      {/* Overlay is handled by CSS .hero-bg::after or we can add it here if needed explicit control */}
      {images.map((src, index) => {
        const isActive = index === currentIndex
        const isPrev = index === prevIndex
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
