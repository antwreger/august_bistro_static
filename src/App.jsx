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

  return (
    <div className="app-root">
      <Seo
        title="Whiskybar i Kungälv – över 800 sorters whisky nära Göteborg"
        description="August Bistro i Kungälv är whiskystället för Göteborgsområdet med över 800 sorters whisky, provningar, rom, cocktails och modern bistro."
        keywords="whiskybar Kungälv, whisky Göteborg, whiskyprovning, bistro Kungälv, August Bistro, 800 sorters whisky"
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
