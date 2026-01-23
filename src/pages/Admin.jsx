import React, { useState } from 'react'
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  NavLink,
  Outlet,
} from 'react-router-dom'
import {
  LayoutDashboard,
  Newspaper,
  UtensilsCrossed,
  Wine,
  CalendarClock,
  Clock,
  LogOut,
  Lock,
} from 'lucide-react'

// Import Managers
import NewsManager from '../components/admin/NewsManager'
import FoodMenuManager from '../components/admin/FoodMenuManager'
import BottleManager from '../components/admin/BottleManager'
import TastingManager from '../components/admin/TastingManager'
import HoursManager from '../components/admin/HoursManager'

import '../admin.css'

function Protected({ children }) {
  const isAdmin = localStorage.getItem('isAdmin') === '1'
  return isAdmin ? children : <Navigate to="/ab-admin-portal/login" replace />
}

function Login() {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const ADMIN_USER = import.meta.env.VITE_ADMIN_USER || 'admin'
  const ADMIN_PASS = import.meta.env.VITE_ADMIN_PASS || 'password'

  function submit(e) {
    e.preventDefault()
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
      localStorage.setItem('isAdmin', '1')
      navigate('/ab-admin-portal', { replace: true })
    } else {
      setError('Fel användarnamn eller lösenord')
    }
  }

  return (
    <div className="admin-login-wrapper">
      <div className="login-box">
        <h2>
          <Lock size={24} style={{ display: 'inline', marginBottom: -4 }} />{' '}
          Admin Login
        </h2>
        <form onSubmit={submit} className="login-form">
          <div className="form-group">
            <label style={{ color: '#aaa' }}>Användarnamn</label>
            <input
              value={user}
              onChange={(e) => setUser(e.target.value)}
              style={{
                width: '100%',
                padding: 12,
                marginTop: 8,
                borderRadius: 4,
                border: '1px solid #444',
                background: '#111',
                color: 'white',
              }}
            />
          </div>
          <div className="form-group" style={{ marginTop: 20 }}>
            <label style={{ color: '#aaa' }}>Lösenord</label>
            <input
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              style={{
                width: '100%',
                padding: 12,
                marginTop: 8,
                borderRadius: 4,
                border: '1px solid #444',
                background: '#111',
                color: 'white',
              }}
            />
          </div>

          {error && (
            <div style={{ color: 'red', marginTop: 15, textAlign: 'center' }}>
              {error}
            </div>
          )}

          <div style={{ marginTop: 30 }}>
            <button
              type="submit"
              style={{
                width: '100%',
                padding: 14,
                background: '#d4af37',
                color: '#000',
                fontWeight: 'bold',
                border: 'none',
                borderRadius: 4,
                cursor: 'pointer',
              }}
            >
              Logga in
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function DashboardLayout() {
  const navigate = useNavigate()

  function logout() {
    localStorage.removeItem('isAdmin')
    navigate('/ab-admin-portal/login', { replace: true })
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="sidebar-header">
          <div
            style={{
              width: 24,
              height: 24,
              background: '#d4af37',
              borderRadius: 4,
            }}
          ></div>
          August Bistro
        </div>
        <nav className="sidebar-nav">
          {/* Redirect root to news or have a specific dashboard home */}
          <NavLink
            to="news"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Newspaper size={18} /> Nyheter
          </NavLink>
          <NavLink
            to="menu"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <UtensilsCrossed size={18} /> Matmeny
          </NavLink>
          <NavLink
            to="bottles"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Wine size={18} /> Dryckeslista
          </NavLink>
          <NavLink
            to="tastings"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <CalendarClock size={18} /> Provningar
          </NavLink>
          <NavLink
            to="hours"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Clock size={18} /> Öppettider
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <button onClick={logout} className="logout-btn-full">
            <LogOut size={16} /> Logga ut
          </button>
        </div>
      </aside>
      <main className="admin-content-area">
        <Outlet />
      </main>
    </div>
  )
}

export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route
        path="/"
        element={
          <Protected>
            <DashboardLayout />
          </Protected>
        }
      >
        <Route index element={<Navigate to="news" replace />} />
        <Route path="news" element={<NewsManager />} />
        <Route path="menu" element={<FoodMenuManager />} />
        <Route path="bottles" element={<BottleManager />} />
        <Route path="tastings" element={<TastingManager />} />
        <Route path="hours" element={<HoursManager />} />
      </Route>
      <Route
        path="*"
        element={<Navigate to="/ab-admin-portal/login" replace />}
      />
    </Routes>
  )
}
