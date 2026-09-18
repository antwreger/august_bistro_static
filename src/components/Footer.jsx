import HittaOss from './HittaOss'

export function Footer() {
  return (
    <footer>
      <HittaOss />
      <div className="image-overlay">
        <img
          src={new URL('../images/bust_2.webp', import.meta.url).href}
          loading="lazy"
          className="findus-img"
          alt="August Bistro interiör"
        />
      </div>
      <div className="footer">
        <p className="footer_CTA">© {new Date().getFullYear()} August Bistro</p>
        {/* <p className="footer_CTA_Right">by <a href="https://atreb.se" target="_blank" rel="noopener noreferrer">A3B</a></p> */}
      </div>
    </footer>
  )
}

export default Footer
