import MobileNav from './components/MobileNav'
import Carousel from './components/Carousel'
import Menu from './components/Menu'
import Header from './components/Header'
import Hero from './components/Hero'
import BookingHero from './components/BookingHero'
import SpritSektion from './components/SpritSektion'
import BookingSektion from './components/BookingSektion'
import OmAugustBistro from './components/OmAugustBistro'
import HittaOss from './components/HittaOss'
import Footer from './components/Footer'
import useFadeOnScroll from './hooks/useFadeOnScroll'
import useFadeNearHeader from './hooks/useFadeNearHeader'
import useScrollToMiddle from './hooks/useScrollToMiddle'
import { useState } from 'react'
import { Link } from 'react-router-dom'

export default function App() {
  useFadeOnScroll();
  useFadeNearHeader();
  useScrollToMiddle();

  const WEB3FORMS_KEY = import.meta.env.VITE_WEB3FORMS_KEY || 'your_default_key'

  // App uses the inline booking form in this page. Modal is used only where explicitly required.
  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <Hero />
      <Carousel />
      <Menu />

      <OmAugustBistro />

      <SpritSektion />
      <BookingSektion />

      <BookingHero />

        <HittaOss />

      <Footer />
    </div>
  )
}