import { Link } from 'react-router-dom'
import HeroCarousel from './HeroCarousel'

import './Hero.css'

export function Hero() {
  return (
    <section className="hero-section" id="top">
      <HeroCarousel />
      <div className="hero-content fade-on-scroll">
        <h1 className="hero-logo">
          <img
            src={new URL('../images/logo-vit.png', import.meta.url).href}
            alt="August Bistro"
          />
        </h1>
        <span className="description">
          Liten intim krog med stort utbud i utkanten av Göteborg
        </span>
        <div className="main-btn-row">
          <a href="#meny" className="btn CTA_btn">
            Meny
          </a>
          <Link to="/dryck" className="btn">
            Whiskey & Rom
          </Link>
        </div>
      </div>
    </section>
  )
}

export default Hero
