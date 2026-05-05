import MobileNav from './components/MobileNav'
import Menu from './components/Menu'
import Header from './components/Header'
import Hero from './components/Hero'
import SpritSektion from './components/SpritSektion'
import OmAugustBistro from './components/OmAugustBistro'
import Footer from './components/Footer'
import useFadeOnScroll from './hooks/useFadeOnScroll'
import useFadeNearHeader from './hooks/useFadeNearHeader'
import useScrollToMiddle from './hooks/useScrollToMiddle'

export default function App() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()

  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <Hero />

      <OmAugustBistro />

      <SpritSektion />

      <Footer />
    </div>
  )
}
