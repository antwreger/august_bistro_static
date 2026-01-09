import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import App from './App'
import AdminRoutes from './pages/Admin'
import Aktuellt from './pages/Aktuellt'
import Dryckesprovningar from './pages/Dryckesprovningar'
import Blob from './pages/Blob'
import './index.css'

const base = import.meta.env.VITE_BASENAME || '/'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={base}>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/admin/*" element={<AdminRoutes />} />
        <Route path="/aktuellt" element={<Aktuellt />} />
        <Route path="/dryckesprovningar" element={<Dryckesprovningar />} />
        <Route path="/blob/:id" element={<Blob />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
