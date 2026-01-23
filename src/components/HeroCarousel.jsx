import React, { useState, useEffect } from 'react'

const images = [
  new URL('../images/carousel/2.jpg', import.meta.url).href,
  new URL('../images/carousel/3.jpg', import.meta.url).href,
  new URL('../images/carousel/5.jpg', import.meta.url).href,
  new URL('../images/carousel/6.jpg', import.meta.url).href,
  new URL('../images/carousel/7.jpg', import.meta.url).href,
  new URL('../images/carousel/8.jpg', import.meta.url).href,
  new URL('../images/carousel/9.jpg', import.meta.url).href,
  new URL('../images/carousel/11.jpg', import.meta.url).href,
]

export default function HeroCarousel() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [prevIndex, setPrevIndex] = useState(-1)
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    // Initial load check
    const img = new Image()
    img.src = images[0]
    img.onload = () => {
      setIsLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!isLoaded) return

    const interval = setInterval(() => {
      setCurrentIndex((curr) => {
        setPrevIndex(curr)
        return (curr + 1) % images.length
      })
    }, 6000)

    return () => clearInterval(interval)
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
