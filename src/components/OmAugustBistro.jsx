import { Link as RouterLink } from 'react-router-dom'

export function OmAugustBistro({ LinkComponent: Link = RouterLink, children }) {
  return (
    <section className="about-section fade-near-header-text" id="about">
      <div className="about-content">
        <h2>Välkommen till August Bistro</h2>
        <p>Här på August Bistro erbjuder vi whiskyprovningar och romprovningar. Oftast till följd av besök och utbildningar på destillerier i Skottland och på Irland. Campbeltown och Midleton ligger oss närmast hjärtat men vi erbjuder naturligtvis mycket mer i vårt stora utbud av whiskey och rom.</p>
        <p>Vi tar mycket gärna emot privata abonneringar. <Link to={{ pathname: '/', hash: '#findus' }}>Kontakta oss</Link> för att planera er tillställning.</p>
        <p>Varmt välkomna till oss, där ägarna välkomnar er personligen!</p>
        {children}
        <div className="btn_row" aria-label="Knapprad">
          <Link to="/dryckesprovningar" className="btn CTA_btn">
            Provningar
          </Link>
          <Link to={{ pathname: '/dryck', hash: '#catalogue' }} className="btn">
            Whiskey & Rom
          </Link>
        </div>
      </div>
    </section>
  )
}

export default OmAugustBistro
