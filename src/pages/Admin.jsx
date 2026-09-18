import React, { createContext, useContext, useEffect, useState } from 'react'
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  NavLink,
  Link,
  Outlet,
  useSearchParams,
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
  Building2,
} from 'lucide-react'

// Import Managers
import NewsManager from '../components/admin/NewsManager'
import FoodMenuManager from '../components/admin/FoodMenuManager'
import BottleManager from '../components/admin/BottleManager'
import TastingManager from '../components/admin/TastingManager'
import HoursManager from '../components/admin/HoursManager'
import ProfileManager from '../components/admin/ProfileManager'
import TenantAdminManager from '../components/admin/TenantAdminManager'
import {
  confirmAdminPasswordReset,
  getAdminSession,
  loginAdmin,
  logoutAdmin,
  requestAdminPasswordReset,
} from '../utils/dataProvider'

import '../admin.css'

const AdminSessionContext = createContext(null)

function useAdminSession() {
  return useContext(AdminSessionContext)
}

function Protected({ children }) {
  const [status, setStatus] = useState('checking')
  const [session, setSession] = useState(null)

  useEffect(() => {
    let active = true

    getAdminSession()
      .then((payload) => {
        if (active) {
          setSession(payload)
          setStatus('authenticated')
        }
      })
      .catch(() => {
        if (active) {
          setStatus('unauthenticated')
        }
      })

    return () => {
      active = false
    }
  }, [])

  if (status === 'checking') {
    return null
  }

  return status === 'authenticated' ? (
    <AdminSessionContext.Provider value={session}>
      {children}
    </AdminSessionContext.Provider>
  ) : (
    <Navigate to="/ab-admin-portal/login" replace />
  )
}

function MasterOnly({ children }) {
  const session = useAdminSession()

  return session?.isMasterAdmin ? (
    children
  ) : (
    <Navigate to="/ab-admin-portal/news" replace />
  )
}

function TenantOnly({ children }) {
  const session = useAdminSession()

  return session?.isMasterAdmin ? (
    <Navigate to="/ab-admin-portal/tenant-admins" replace />
  ) : (
    children
  )
}

function Login() {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [error, setError] = useState('')
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetMessage, setResetMessage] = useState('')
  const [resetSubmitting, setResetSubmitting] = useState(false)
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

  async function submitPasswordResetRequest(e) {
    e.preventDefault()
    setResetSubmitting(true)
    setResetMessage('')

    try {
      const payload = await requestAdminPasswordReset(resetEmail)
      setResetMessage(
        payload?.message ||
          'Om en administratör med den e-postadressen finns har en återställningslänk skickats.'
      )
    } catch (err) {
      console.error('Admin password reset request failed', err)
      setResetMessage(
        'Om en administratör med den e-postadressen finns har en återställningslänk skickats.'
      )
    } finally {
      setResetSubmitting(false)
    }
  }

  function closePasswordResetModal() {
    setResetModalOpen(false)
    setResetEmail('')
    setResetMessage('')
    setResetSubmitting(false)
  }

  return (
    <main className="admin-login-wrapper">
      <div className="login-box">
        <h1 className="flex-center gap-8">
          <Lock size={24} /> ADMIN LOGIN
        </h1>
        <form onSubmit={submit} className="login-form">
          <div className="form-group">
            <label className="text-muted" htmlFor="admin-field-1">Användarnamn</label>
            <input id="admin-field-1"
              name="username"
              autoComplete="username"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              className="form-control"
            />
          </div>
          <div className="form-group mt-20">
            <label className="text-muted" htmlFor="admin-field-2">Lösenord</label>
            <input id="admin-field-2"
              type="password"
              name="current-password"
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
          <button
            type="button"
            className="admin-link-button"
            onClick={() => setResetModalOpen(true)}
          >
            Glömt lösenord?
          </button>
        </form>
      </div>

      {resetModalOpen && (
        <div className="modal-overlay" onClick={closePasswordResetModal}>
          <div
            className="login-box admin-reset-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Återställ lösenord</h2>
            <form onSubmit={submitPasswordResetRequest} className="login-form">
              <div className="form-group">
                <label className="text-muted" htmlFor="admin-field-3">Admin e-postadress</label>
                <input id="admin-field-3"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="form-control"
                  disabled={resetSubmitting || Boolean(resetMessage)}
                />
              </div>

              {resetMessage && (
                <div className="success-message">{resetMessage}</div>
              )}

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={closePasswordResetModal}
                >
                  Stäng
                </button>
                {!resetMessage && (
                  <button
                    type="submit"
                    className="btn-gold"
                    disabled={resetSubmitting}
                  >
                    {resetSubmitting ? 'Skickar...' : 'Skicka länk'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}

function ResetPassword() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [status, setStatus] = useState(token ? 'form' : 'invalid')
  const [message, setMessage] = useState(
    token ? '' : 'Återställningslänken är ogiltig eller har gått ut.'
  )
  const [submitting, setSubmitting] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMessage('')

    if (password !== confirmPassword) {
      setMessage('Lösenorden matchar inte.')
      return
    }

    if (password.length < 8) {
      setMessage('Det nya lösenordet måste vara minst 8 tecken långt.')
      return
    }

    setSubmitting(true)

    try {
      await confirmAdminPasswordReset(token, password)
      setStatus('success')
      setMessage('Lösenordet har uppdaterats.')
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      console.error('Admin password reset confirm failed', err)
      setStatus('invalid')
      setMessage(
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : 'Återställningslänken är ogiltig eller har gått ut.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-login-wrapper">
      <div className="login-box">
        <h1 className="flex-center gap-8">
          <Lock size={24} /> Återställ lösenord
        </h1>

        {status === 'success' && (
          <>
            <p className="success-message">{message}</p>
            <Link
              className="btn-gold admin-login-link"
              to="/ab-admin-portal/login"
            >
              Till inloggning
            </Link>
          </>
        )}

        {status === 'invalid' && (
          <>
            <p className="text-alert text-align-center">{message}</p>
            <Link
              className="btn-gold admin-login-link"
              to="/ab-admin-portal/login"
            >
              Till inloggning
            </Link>
          </>
        )}

        {status === 'form' && (
          <form onSubmit={submit} className="login-form">
            <div className="form-group">
              <label className="text-muted" htmlFor="admin-field-4">Nytt lösenord</label>
              <input id="admin-field-4"
                type="password"
                name="new-password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-control"
                disabled={submitting}
              />
            </div>
            <div className="form-group mt-20">
              <label className="text-muted" htmlFor="admin-field-5">Bekräfta lösenord</label>
              <input id="admin-field-5"
                type="password"
                name="confirm-password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="form-control"
                disabled={submitting}
              />
            </div>

            {message && (
              <div className="text-danger mt-20 text-center">{message}</div>
            )}

            <div className="mt-20">
              <button type="submit" className="btn-gold" disabled={submitting}>
                {submitting ? 'Sparar...' : 'Spara'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}

function DashboardLayout() {
  const navigate = useNavigate()
  const session = useAdminSession()
  const isMasterAdmin = session?.isMasterAdmin === true

  async function logout() {
    await logoutAdmin()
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
          {!isMasterAdmin && (
            <NavLink
              to="profile"
              className={({ isActive }) =>
                `nav-item nav-item-profile ${isActive ? 'active' : ''}`
              }
            >
              <UserCog size={18} /> Profil
            </NavLink>
          )}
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
          {isMasterAdmin && (
            <NavLink
              to="tenant-admins"
              className={({ isActive }) =>
                `nav-item ${isActive ? 'active' : ''}`
              }
            >
              <Building2 size={18} /> Tenant management
            </NavLink>
          )}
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
  useEffect(() => {

    const meta = document.createElement('meta')

    meta.name = 'robots'

    meta.content = 'noindex, nofollow'

    document.head.appendChild(meta)

    return () => {

      document.head.removeChild(meta)

    }

  }, [])
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="reset-password" element={<ResetPassword />} />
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
        <Route
          path="tenant-admins"
          element={
            <MasterOnly>
              <TenantAdminManager />
            </MasterOnly>
          }
        />
        <Route
          path="profile"
          element={
            <TenantOnly>
              <ProfileManager />
            </TenantOnly>
          }
        />
      </Route>
      <Route
        path="*"
        element={<Navigate to="/ab-admin-portal/login" replace />}
      />
    </Routes>
  )
}
