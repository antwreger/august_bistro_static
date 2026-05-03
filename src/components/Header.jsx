import { Link } from 'react-router-dom'
import Logo from './Logo.jsx'
import { useBooking } from '../context/BookingContext'

function Header() {
  const { openModal } = useBooking()

  return (
    <header>
      <Logo />
      <nav id="primary-nav">
        <ul>
          <li>
            <Link to={{ pathname: '/meny', hash: '#dynamic-menu' }}>Meny</Link>
          </li>
          <li>
            <Link to={{ pathname: '/', hash: '#about' }}>Om Oss</Link>
          </li>
          <li>
            <Link to="/dryck">Whiskey & Rom</Link>
          </li>
          <li>
            <Link to="/dryckesprovningar">Dryckesprovning</Link>
          </li>
          <li>
            <button className="nav-link-btn" onClick={() => openModal()}>
              Boka
            </button>
          </li>
          <li>
            <Link to="/aktuellt">Aktuellt</Link>
          </li>
          <li>
            <Link to={{ pathname: '/', hash: '#findus' }}>Hitta Oss</Link>
          </li>
        </ul>
      </nav>

      <button
        className="hamburger"
        id="hamburger"
        aria-controls="primary-nav"
        aria-expanded="false"
        aria-label="Öppna meny"
      >
        <span></span>
        <span></span>
        <span></span>
      </button>

      <div className="header-right">
        {/* Instagram SVG here */}
        <a
          className="insta-link"
          href="https://www.instagram.com/augustbistrokungalv/"
          target="_blank"
          rel="noreferrer"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="feather feather-instagram"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
            <line x1="17.5" y1="6.5" x2="17.5" y2="6.5"></line>
          </svg>
        </a>

        <select
          id="lang-select"
          className="lang-select"
          aria-label="Välj språk"
          defaultValue="sv"
          data-lang="sv"
          onChange={(event) => {
            event.currentTarget.dataset.lang = event.currentTarget.value
          }}
        >
          <option value="sv">SV</option>
          <option value="en">EN</option>
        </select>
      </div>
    </header>
  )
}

export default Header
