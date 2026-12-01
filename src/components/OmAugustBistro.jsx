import { Link as RouterLink } from 'react-router-dom'

export function OmAugustBistro({ LinkComponent: Link = RouterLink }) {

  return(

    <section className="about-section fade-near-header-text" id="about">
            <div className="about-content">
              <h2>Välkommen till August Bistro</h2>
              <p>Här på August Bistro erbjuder vi whiskyprovningar och romprovningar. Oftast till följd av besök och utbildningar på destillerier i Skottland och på Irland. Campbeltown och Midleton ligger oss närmast hjärtat men vi erbjuder naturligtvis mycket mer i vårt stora utbud av whiskey och rom.<br /><br />
                 Vi tar mycket gärna emot privata abonneringar. Kontakta oss för att planera er tillställning.<br /><br />
                 Varmt välkomna till oss, där ägarna välkomnar er personligen!
              </p>
              <div className="btn_row" aria-label="Knapprad">
                <Link to={{ pathname: '/dryck', hash: '#catalogue' }} className="btn">
                  Whiskey & Rom
                </Link>
                <Link to="/dryckesprovningar" className="btn CTA_btn">
                  Provningar
                </Link>
              </div>
            </div>
          </section>
  )
}

export default OmAugustBistro;