import Menu from './components/Menu'
import Header from './components/Header'
import Hero from './components/Hero'
import OmAugustBistro from './components/OmAugustBistro'
import Footer from './components/Footer'
import Seo from './components/Seo'
import useFadeOnScroll from './hooks/useFadeOnScroll'
import useFadeNearHeader from './hooks/useFadeNearHeader'
import useScrollToMiddle from './hooks/useScrollToMiddle'

export default function App() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()

  const localBusinessSchema = {
    '@context': 'https://schema.org/',
    '@type': 'Restaurant',
    name: 'August Bistro',
    description:
      'Guidad whiskyprovning och romprovning i Kungälv, endast en kort bit från Göteborg. God klassisk bistromeny och personlig atmosfär med ett stort utbud av whisky.',
    url: 'https://augustbistro.se/',
    telephone: '+46706730442',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Västra Gatan 62',
      addressLocality: 'Kungälv',
      addressRegion: 'Västra Götaland',
      postalCode: '44231',
      addressCountry: 'SE',
    },
    image:
      new URL('./images/logo-vit.png', import.meta.url).href,
    priceRange: '$$',
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 58.0639,
      longitude: 11.9779,
    },
    servesCuisine: 'Contemporary, Scandinavian',
    menu: 'https://augustbistro.se/meny',
    isAccessibleForFree: false,
  }

  return (
    <div className="app-root">
      <Seo
        title="Whiskeyprovning och Bistro i Kungälv"
        description="Guidad whiskyprovning och romprovning i Kungälv, endast en kort bit från Göteborg. God klassisk bistromeny och personlig atmosfär med ett stort utbud av whisky."
        keywords="whiskybar Kungälv, whisky Göteborg, whiskyprovning, bistro Kungälv, August Bistro, ett stort utbud av whisky"
        jsonLd={localBusinessSchema}
      />
      <Header />
      <main>

      <Hero />

      <OmAugustBistro />

      </main>
      <Footer />
    </div>
  )
}
