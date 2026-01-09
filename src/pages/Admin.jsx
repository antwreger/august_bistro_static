import React, { useState } from 'react'
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import MenuManager from '../components/MenuManager'
import '../login.css'

function Protected({ children }) {
  const isAdmin = localStorage.getItem('isAdmin') === '1'
  return isAdmin ? children : <Navigate to="login" replace />
}

function Login() {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const navigate = useNavigate()

  const ADMIN_USER = import.meta.env.VITE_ADMIN_USER || 'admin'
  const ADMIN_PASS = import.meta.env.VITE_ADMIN_PASS || 'password'

  function submit(e) {
    e.preventDefault()
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
      localStorage.setItem('isAdmin', '1')
      navigate('/admin', { replace: true })
    } else {
      alert('Invalid credentials')
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h2>Admin login</h2>
        <form onSubmit={submit} className="login-form">
          <div className="form-group">
            <label>User</label>
            <input value={user} onChange={(e) => setUser(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </div>
          <div className="login-actions">
            <button type="submit" className="btn">Login</button>
          </div>
        </form>
      </div>
    </div>
  )
}

function AdminPanel() {
  const navigate = useNavigate()
  function logout() {
    localStorage.removeItem('isAdmin')
    navigate('/', { replace: true })
  }
  return (
    <div className="admin-wrap">
      <div className="admin-header">
        <h2>Admin</h2>
        <button onClick={logout} className="logout-btn">Logout</button>
      </div>
      <MenuManager />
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
            <AdminPanel />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  )
}
