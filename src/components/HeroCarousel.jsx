import React, { useEffect, useRef, useState } from 'react'

import image0 from '../images/bust_2.webp'
import image1 from '../images/bottles.webp'
import image2 from '../images/beer.webp'
import image3 from '../images/tasting.webp'
import image4 from '../images/books.webp'
import image5 from '../images/table.webp'
import image6 from '../images/perfection.webp'
import image7 from '../images/joker.webp'
import image8 from '../images/interior.webp'

const images = [image0, image1, image2, image3, image4, image5, image6, image7, image8].map(image => image.src || image)

export default function HeroCarousel() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [prevIndex, setPrevIndex] = useState(-1)
  const [isLoaded, setIsLoaded] = useState(false)
  const intervalRef = useRef(null)
  const [reducedMotion, setReducedMotion] = useState(true)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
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
        // Mount the upcoming image at opacity 0 before it becomes active.
        // Inserting an already-visible image skips the CSS fade-in.
        const isNext = isLoaded && !reducedMotion && index === (currentIndex + 1) % images.length
        if (!isActive && !isPrev && !isNext) return null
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
