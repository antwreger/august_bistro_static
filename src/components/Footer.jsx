import HittaOss from './HittaOss'

export function Footer() {
  return (
    <>
      <HittaOss />
      <div className="image-overlay">
        <img
          src={new URL('../images/bust_2.webp', import.meta.url).href}
          loading="lazy"
          className="findus-img"
          alt="August Bistro interiör"
        />
      </div>
      <footer className="footer">
        <p className="footer_CTA">© 2025 August Bistro</p>
        <p className="footer_CTA_Right">Made with ❤️ by A3B</p>
      </footer>
    </>
  )
}

export default Footer
