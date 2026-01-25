// menu goes here

import Header from '../components/Header'
import MobileNav from '../components/MobileNav'
import Footer from '../components/Footer'
import Menu from '../components/Menu'

export default function Meny() {
  return (
    <>
      <Header />
      <MobileNav />
      <Menu className="menu" />
      <Footer />
    </>
  )
}
