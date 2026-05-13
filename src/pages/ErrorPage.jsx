import { Link } from 'react-router-dom'
import Header from '../components/Header'
import MobileNav from '../components/MobileNav'
import Seo from '../components/Seo'
import '../error.css'

const errorContent = {
  404: {
    eyebrow: '404',
    title: 'Sidan hittades inte',
    text: 'Adressen finns inte, eller så har sidan flyttats.',
    actions: (
      <>
        <Link to="/" className="btn CTA_btn">
          Till startsidan
        </Link>
        <Link to={{ pathname: '/meny', hash: '#dynamic-menu' }} className="btn">
          Meny
        </Link>
      </>
    ),
  },
  504: {
    eyebrow: '504',
    title: 'Servern svarade inte i tid',
    text: 'Något tog för lång tid att ladda. Försök igen om en stund.',
    actions: (
      <>
        <button
          type="button"
          className="btn CTA_btn"
          onClick={() => window.location.reload()}
        >
          Försök igen
        </button>
        <Link to="/" className="btn">
          Till startsidan
        </Link>
      </>
    ),
  },
}

export default function ErrorPage({ status }) {
  const content = errorContent[status] || errorContent[404]

  return (
    <div className="app-root">
      <Seo
        title={`${content.title} | August Bistro`}
        description={`Fel ${status} på August Bistro. Gå tillbaka till startsidan eller se vår meny i Kungälv.`}
        keywords="404, fel, August Bistro, Kungälv"
        noIndex={status !== 200}
      />
      <Header />
      <MobileNav />
      <main className="error-page" aria-labelledby="error-title">
        <div className="error-page__content">
          <p className="error-page__status">{content.eyebrow}</p>
          <h1 id="error-title">{content.title}</h1>
          <p className="error-page__text">{content.text}</p>
          <div className="error-page__actions">{content.actions}</div>
        </div>
      </main>
    </div>
  )
}
