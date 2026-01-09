import MobileNav from './components/MobileNav'
import Carousel from './components/Carousel'
import Menu from './components/Menu'
import useFadeOnScroll from './hooks/useFadeOnScroll'
import useFadeNearHeader from './hooks/useFadeNearHeader'
import useScrollToMiddle from './hooks/useScrollToMiddle'

export default function App() {
  useFadeOnScroll();
  useFadeNearHeader();
  useScrollToMiddle();
  return (
    <div className="app-root">
      <header>
        <nav id="primary-nav">
          <ul>
            <li><a href="#meny">Meny</a></li>
            <li><a href="#about">Om Oss</a></li>
            <li><a href="#spritprovning">Dryckesprovning</a></li>
            <li><a href="#booking-form">Boka en upplevelse</a></li>
            <li><a href="#findus">Hitta Oss</a></li>
          </ul>
        </nav>

        <button className="hamburger" id="hamburger" aria-controls="primary-nav" aria-expanded="false" aria-label="Öppna meny">
          <span></span><span></span><span></span>
        </button>

        <div className="header-right">
          <a className="insta-link" href="https://www.instagram.com/augustbistrokungalv/" target="_blank" rel="noreferrer">IG</a>
          <select id="lang-select" className="lang-select" aria-label="Välj språk">
            <option value="sv" selected>🇸🇪</option>
            <option value="en">🇬🇧</option>
          </select>
        </div>
      </header>

      <MobileNav />

      <section className="hero-section" id="top">
        <div className="hero-bg" id="hero-bg"></div>
        <div className="hero-content fade-on-scroll">
          <h1 className="hero-logo">
            <img src={new URL('./images/logo-vit.png', import.meta.url).href} alt="August Bistro" />
          </h1>
          <p className="description">Exklusiv whisky- och romprovning ett stenkast från centrala Göteborg.</p>
          <a href="#meny" className="btn CTA_btn">Meny</a>
          <a href="#booking" className="btn CTA_btn">Boka en upplevelse</a>
        </div>
      </section>

      <Carousel />

      <Menu />

      <section className="about-section fade-near-header-text" id="about">
        <div className="about-content">
          <h2>Om August Bistro</h2>
          <p>Sen 2022 har August Bistro varit en mötesplats för god mat och gemenskap.</p>
        </div>
      </section>

      <section className="sprit-section" id="spritprovning">
        <div className="sprit-content">
          <h2>Dryckesprovning</h2>
          <p>Boka en dryckesprovning för ditt sällskap.</p>
        </div>
      </section>

      <section className="booking-section" id="booking">
        <div className="booking-content">
          <h2>Boka en upplevelse</h2>
          <form className="booking-form" id="booking-form" method="POST" action="https://api.web3forms.com/submit">
            <input type="hidden" name="access_key" value="YOUR_WEB3FORMS_KEY" />
            <input type="hidden" id="booking-subject" name="subject" value="Bokningsförfrågan – Middag" />
            <div className="form-group">
              <label htmlFor="booking-name">Namn:</label>
              <input id="booking-name" name="name" required />
            </div>
            <div className="form-group">
              <label htmlFor="booking-email">E-post:</label>
              <input id="booking-email" name="email" type="email" required />
            </div>
            <button type="submit" className="booking-btn">Boka</button>
          </form>
        </div>
      </section>

      <section className="findus-section" id="findus">
        <div className="findus-content">
          <h2>Hitta Oss</h2>
          <div className="contact-info">
            <div className="address">
              <h3>Adress</h3>
              <p>Västra Gatan 62<br/>442 31 Kungälv</p>
            </div>
          </div>
        </div>
      </section>

      <footer>
        <p>© 2025 August Bistro</p>
      </footer>
    </div>
  )
}
