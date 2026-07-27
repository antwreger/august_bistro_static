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
        title="Whiskeyprovning och Bistro i Kungälv"
        description="Guidad whiskyprovning och romprovning i Kungälv, endast en kort bit från Göteborg. God klassisk bistromeny och personlig atmosfär med ett stort utbud av whisky."
        keywords="whiskybar Kungälv, whisky Göteborg, whiskyprovning, bistro Kungälv, August Bistro, ett stort utbud av whisky"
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
