import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import App from './App'
import AdminRoutes from './pages/Admin'
import Aktuellt from './pages/Aktuellt'
import Meny from './pages/Meny'
import Dryckesprovningar from './pages/Dryckesprovningar'
import Dryck from './pages/Dryck'
import Blob from './pages/Blob'
import TenantTest from './pages/TenantTest'
import ScrollToTop from './components/ScrollToTop'
import { BookingProvider } from './context/BookingContext'
import './index.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ScrollToTop />
      <BookingProvider>
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/ab-admin-portal/*" element={<AdminRoutes />} />
          <Route path="/aktuellt" element={<Aktuellt />} />
          <Route path="/meny" element={<Meny />} />
          <Route path="/dryckesprovningar" element={<Dryckesprovningar />} />
          <Route path="/dryck" element={<Dryck />} />
          <Route path="/tenant-test" element={<TenantTest />} />
          <Route path="/news/:id" element={<Blob type="news" />} />
          <Route path="/tasting/:id" element={<Blob type="tasting" />} />
        </Routes>
      </BookingProvider>
    </BrowserRouter>
  </React.StrictMode>
)
