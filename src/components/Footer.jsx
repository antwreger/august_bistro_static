import HittaOss from './HittaOss'

export function Footer() {
  return (
    <>
      <section className="booking-hero">
        <img
          src={new URL('../images/table.jpg', import.meta.url).href}
          loading="lazy"
          className="booking-img"
          alt="August Bistro interiör"
        />
      </section>

      <HittaOss />
      <footer>
        <p>© 2025 August Bistro</p>
      </footer>
    </>
  )
}

export default Footer
