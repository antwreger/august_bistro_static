import { Link } from 'react-router-dom';

export function Hero() {
  return (
  <section className="hero-section" id="top">
          <div className="hero-bg" id="hero-bg"></div>
          <div className="hero-content fade-on-scroll">
            <h1 className="hero-logo">
              <img src={new URL('./images/logo-vit.png', import.meta.url).href} alt="August Bistro" />
            </h1>
            <div className="main-btn-row">
                <a href="#meny" className="btn CTA_btn">Meny</a>
                <Link to="/dryckesprovningar" className="btn">Whiskey & Rom</Link>
                </div>
          </div>
        </section>
  )
}

export default Hero;