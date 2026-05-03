// menu goes here

import Header from '../components/Header'
import MobileNav from '../components/MobileNav'
import Footer from '../components/Footer'
import Menu from '../components/Menu'
import useScrollToMiddle from '../hooks/useScrollToMiddle'

export default function Meny() {
  useScrollToMiddle()

  return (
    <>
      <Header />
      <MobileNav />
      <Menu className="menu" />
      <Footer />
    </>
  )
}
