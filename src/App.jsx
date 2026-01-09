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
          {/* Instagram SVG here */}
          
          <a className="insta-link" href="https://www.instagram.com/augustbistrokungalv/" target="_blank" rel="noreferrer"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="2" 
          strokeLinecap="round" 
          strokeLinejoin="round" 
          className="feather feather-instagram" 
          aria-hidden="true" 
          focusable="false"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.5" y2="6.5"></line></svg>
</a>
          <select id="lang-select" className="lang-select" aria-label="Välj språk" defaultValue="sv">
            <option value="sv">🇸🇪</option>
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
            <p>
                Hos August Bistro kan vi erbjuda ett stort urval av whiskey, rom och andra 
                exklusiva spritsorter. Våra dryckesprovningar är en perfekt upplevelse för 
                grupper som vill utforska olika smaker och drycker i en avslappnad miljö.
            </p>
            <p>
                Boka en dryckesprovning för ditt sällskap och låt våra kunniga bartenders 
                guida er genom en resa av smaker och berättelser bakom varje flaska.
            </p>
            <div className="btn_row" aria-label="Knapprad">
              <a href="#booking-form" className="btn">Se vårat urval av drycker</a>
              <a href="#booking-form" className="btn CTA_btn">Boka dryckesprovning</a>
            </div>
        </div>
      </section>

      <section className="booking-section" id="booking">
        <div className="booking-content fade-near-header-text">
          <h2>Boka en upplevelse</h2>
          <p>Reservera ett bord eller boka dryckesprovning.</p>

          <form className="booking-form" id="booking-form" method="POST" action="https://api.web3forms.com/submit">
            {/* Web3Forms basics */}
            <input type="hidden" name="access_key" value="YOUR_WEB3FORMS_KEY" />
            <input type="hidden" id="booking-subject" name="subject" value="Bokningsförfrågan – Middag" />

            {/* Typ av bokning */}
            <div className="form-group">
              <label htmlFor="booking-type">Vad vill du boka?</label>
              <select id="booking-type" name="booking_type" required defaultValue="middag">
                <option value="middag">Middag (Boka bord)</option>
                <option value="sprit-whiskey">Dryckesprovning – Whiskey</option>
                <option value="sprit-rom">Dryckesprovning – Rom</option>
              </select>
            </div>

            {/* Name */}
            <div className="form-group">
              <label htmlFor="booking-name">Namn:</label>
              <input type="text" id="booking-name" name="name" required />
            </div>

            {/* Email */}
            <div className="form-group">
              <label htmlFor="booking-email">E-post:</label>
              <input type="email" id="booking-email" name="email" required />
            </div>

            {/* Date, Time, Guests */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="booking-date">Datum:</label>
                <input type="date" id="booking-date" name="date" required />
              </div>

              <div className="form-group">
                <label htmlFor="booking-time">Tid:</label>
                <select id="booking-time" name="time" required defaultValue="">
                  <option value="">Välj tid</option>
                  <option value="17:00">17:00</option>
                  <option value="18:00">18:00</option>
                  <option value="19:00">19:00</option>
                  <option value="20:00">20:00</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="booking-guests">Personer:</label>
                <select id="booking-guests" name="guests" required defaultValue="">
                  <option value="">Antal</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="4">4</option>
                  <option value="6">6</option>
                </select>
              </div>
            </div>

            <button type="submit" className="booking-btn">Boka</button>
          </form>
        </div>
      </section>

      <section className="booking-hero">
        <img src={new URL('./images/table.jpg', import.meta.url).href} loading="lazy" className="booking-img" alt="August Bistro interiör" />
      </section>


        <section className="findus-section" id="findus">
        <div className="findus-content">
          <h2>Hitta Oss</h2>
          <div className="contact-info">
            <div className="address">
              <h3>Adress</h3>
              <p>Västra Gatan 62<br />442 31 Kungälv</p>
            </div>
            <div className="contact">
              <h3>Kontakt</h3>
              <p>Telefon: 0706-730 442<br />E-post: info@augustbistro.se</p>
            </div>
            <div className="hours">
              <h3>Öppettider</h3>
              <p>Tisdag - Torsdag: 16:00 - 22:00<br />
                 Fredag - Lördag: 16:00 - 23:00<br />
                 Söndag - Måndag: Stängt</p>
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
