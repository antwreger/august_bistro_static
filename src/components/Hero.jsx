import { Link } from 'react-router-dom'
import HeroCarousel from './HeroCarousel'

import './hero.css'

export function Hero() {
  return (
    <section className="hero-section" id="top">
      <HeroCarousel />
      <div className="hero-content fade-on-scroll">
        <h1 className="hero-logo">
          <img
            src={new URL('../images/logo-vit.png', import.meta.url).href}
            alt="August Bistro – whiskybar och bistro i Kungälv"
          />
        </h1>
        <span className="description">
          Liten intim krog med stort utbud i utkanten av Göteborg
        </span>

        <div className="hero-cta-group">
          <Link
            to={{ pathname: '/meny', hash: '#dynamic-menu' }}
            className="btn"
          >
            Meny
          </Link>
          <Link to={{ pathname: '/dryck', hash: '#catalogue' }} className="btn">
            Whiskey & Rom
          </Link>
        </div>
      </div>
    </section>
  )
}

export default Hero
