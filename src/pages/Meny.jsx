// menu goes here

import Header from '../components/Header'
import MobileNav from '../components/MobileNav'
import Footer from '../components/Footer'
import Menu from '../components/Menu'
import Seo from '../components/Seo'
import useScrollToMiddle from '../hooks/useScrollToMiddle'

export default function Meny() {
  useScrollToMiddle()

  return (
    <>
      <Seo
        title="Meny | August Bistro Kungälv – bistro, whisky & rom"
        description="Upptäck August Bistros meny i Kungälv med vällagad bistro, whisky, rom och utvalda drycker som passar whiskyälskare från Göteborg."
        keywords="meny Kungälv, bistromeny, whiskybar, rom, August Bistro"
      />
      <Header />
      <MobileNav />
      <Menu className="menu" />
      <Footer />
    </>
  )
}
