const WEB3FORMS_KEY = import.meta.env.VITE_WEB3FORMS_KEY || 'your_default_key'

export function BookingSektion() {
  return (
  <section className="booking-section" id="booking">
        <div className="booking-content fade-near-header-text">
          <h2>Boka en upplevelse</h2>
          <p>Reservera ett bord eller boka dryckesprovning.</p>

          <form className="booking-form" id="booking-form" method="POST" action="https://api.web3forms.com/submit">
            {/* Web3Forms basics */}
            <input type="hidden" name="access_key" value={WEB3FORMS_KEY} />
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
)
}

export default BookingSektion;