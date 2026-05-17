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
            alt="August Bistro - intim och personlig whiskeybar i kungälv, nära göteborg. erbjuder provningar och god bistro meny"
          />
        </h1>
        <span className="description">
          Sidan är under uppbyggnad, välkommen åter!
        </span>
        {/* <span className="description">
          Liten intim krog med stort utbud i utkanten av Göteborg
        </span> */}

        <Link to={{ pathname: '/meny', hash: '#dynamic-menu' }} className="btn">
          Meny
        </Link>
        <Link to="/dryck" className="btn">
          Whiskey & Rom
        </Link>
      </div>
    </section>
  )
}

export default Hero
