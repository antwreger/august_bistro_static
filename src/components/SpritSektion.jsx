import { Link } from 'react-router-dom';

export function SpritSektion() {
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
              <Link to="/dryckesprovningar/whiskey" className="btn">Whiskeysortiment</Link>
              <Link to="/dryckesprovningar/rom" className="btn">Romsortiment</Link>
              <a href="#booking-form" className="btn CTA_btn">Boka upplevelse</a>
            </div>
        </div>
      </section>


}

export default SpritSektion;