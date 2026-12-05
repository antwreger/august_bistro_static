import React, { lazy, Suspense } from 'react'
import ErrorBoundary from './components/ErrorBoundary'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import App from './App'
const AdminRoutes = lazy(() => import('./pages/Admin'))
import Aktuellt from './pages/Aktuellt'
import Meny from './pages/Meny'
import Dryckesprovningar from './pages/Dryckesprovningar'
import Dryck from './pages/Dryck'
import Blob from './pages/Blob'
import ErrorPage from './pages/ErrorPage'
import ScrollToTop from './components/ScrollToTop'
import { BookingProvider } from './context/BookingContext'
import './index.css'
import './designRevision.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ScrollToTop />
      <ErrorBoundary>
      <BookingProvider>
        <Suspense fallback={<p role="status">Laddar…</p>}>
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/ab-admin-portal/*" element={<AdminRoutes />} />
          <Route path="/aktuellt" element={<Aktuellt />} />
          <Route path="/meny" element={<Meny />} />
          <Route path="/dryckesprovningar" element={<Dryckesprovningar />} />
          <Route path="/dryck" element={<Dryck />} />
          <Route path="/news/:id" element={<Blob type="news" />} />
          <Route path="/tasting/:id" element={<Blob type="tasting" />} />
          <Route path="/404" element={<ErrorPage status={404} />} />
          <Route path="/504" element={<ErrorPage status={504} />} />
          <Route path="*" element={<ErrorPage status={404} />} />
        </Routes>
        </Suspense>
      </BookingProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
)
