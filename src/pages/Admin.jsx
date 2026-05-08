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
  Newspaper,
  UtensilsCrossed,
  Wine,
  CalendarClock,
  Clock,
  LogOut,
  Lock,
  UserCog,
} from 'lucide-react'

// Import Managers
import NewsManager from '../components/admin/NewsManager'
import FoodMenuManager from '../components/admin/FoodMenuManager'
import BottleManager from '../components/admin/BottleManager'
import TastingManager from '../components/admin/TastingManager'
import HoursManager from '../components/admin/HoursManager'
import ProfileManager from '../components/admin/ProfileManager'
import {
  clearAdminAuthToken,
  getAdminAuthToken,
  loginAdmin,
} from '../utils/dataProvider'

import '../admin.css'

function Protected({ children }) {
  return getAdminAuthToken() ? (
    children
  ) : (
    <Navigate to="/ab-admin-portal/login" replace />
  )
}

function Login() {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function submit(e) {
    e.preventDefault()

    try {
      await loginAdmin(user, pass)
      navigate('/ab-admin-portal', { replace: true })
    } catch (err) {
      console.error('Admin login failed', err)
      setError('Fel användarnamn eller lösenord')
    }
  }

  return (
    <div className="admin-login-wrapper">
      <div className="login-box">
        <h2 className="flex-center gap-8">
          <Lock size={24} /> ADMIN LOGIN
        </h2>
        <form onSubmit={submit} className="login-form">
          <div className="form-group">
            <label className="text-muted">Användarnamn</label>
            <input
              autoComplete="username"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              className="form-control"
            />
          </div>
          <div className="form-group mt-20">
            <label className="text-muted">Lösenord</label>
            <input
              type="password"
              autoComplete="current-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              className="form-control"
            />
          </div>

          {error && (
            <div className="text-danger mt-20 text-center">{error}</div>
          )}

          <div className="mt-20">
            <button type="submit" className="btn-gold">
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
    clearAdminAuthToken()
    navigate('/ab-admin-portal/login', { replace: true })
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="sidebar-header">
          <div className="logo-square"></div>
          August Bistro
        </div>
        <nav className="sidebar-nav">
          {/* Redirect root to news or have a specific dashboard home */}
          <NavLink
            to="news"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Newspaper size={18} /> Aktuellt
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
          <NavLink
            to="profile"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <UserCog size={18} /> Profil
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
        <Route path="profile" element={<ProfileManager />} />
      </Route>
      <Route
        path="*"
        element={<Navigate to="/ab-admin-portal/login" replace />}
      />
    </Routes>
  )
}
