import MobileNav from './components/MobileNav'
import Menu from './components/Menu'
import Header from './components/Header'
import Hero from './components/Hero'
import SpritSektion from './components/SpritSektion'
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
      'Whiskystället i Kungälv med över 800 sorters whisky, guidade whiskyprovningar och rom i en varm och personlig bistromiljö för whiskyälskare i Göteborgsområdet.',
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
      'https://augustbistro.se/assets/logo-vit-DrnLT_8W.png',
    priceRange: '$$',
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '11:00',
        closes: '23:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: 'Saturday',
        opens: '12:00',
        closes: '00:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: 'Sunday',
        opens: '12:00',
        closes: '22:00',
      },
    ],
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
        title="Whiskybar i Kungälv – över 800 sorters whisky nära Göteborg"
        description="Letar du efter whiskyprovning nära Göteborg? August Bistro i Kungälv erbjuder guidade provningar och över 800 whiskysorter i en varm och personlig bistromiljö. Boka idag!"
        keywords="whiskybar Kungälv, whisky Göteborg, whiskyprovning, bistro Kungälv, August Bistro, 800 sorters whisky"
        jsonLd={localBusinessSchema}
      />
      <Header />
      <MobileNav />

      <Hero />

      <OmAugustBistro />

      <SpritSektion />

      <Footer />
    </div>
  )
}
