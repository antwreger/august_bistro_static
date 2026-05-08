import React, { useEffect, useState } from 'react'
import { KeyRound, Save } from 'lucide-react'
import {
  getAdminProfile,
  updateAdminPassword,
  updateAdminProfile,
} from '../../utils/dataProvider'

export default function ProfileManager() {
  const [username, setUsername] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [updatingPassword, setUpdatingPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    getAdminProfile()
      .then((profile) => {
        if (!active) return
        setUsername(profile?.username || '')
      })
      .catch((err) => {
        if (!active) return
        console.error('Failed to load admin profile', err)
        setError('Kunde inte ladda profilen.')
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function saveUsername(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')

    try {
      const profile = await updateAdminProfile(username)
      setUsername(profile.username)
      setMessage('Profilen sparad.')
    } catch (err) {
      console.error('Failed to update admin profile', err)
      setError('Kunde inte spara profilen.')
    } finally {
      setSaving(false)
    }
  }

  async function savePassword(e) {
    e.preventDefault()
    setMessage('')
    setError('')

    if (!currentPassword.trim() || !newPassword.trim()) {
      setError('Fyll i nuvarande och nytt lösenord.')
      return
    }

    if (newPassword.length < 8) {
      setError('Det nya lösenordet måste vara minst 8 tecken långt.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Det nya lösenordet och bekräftelsen matchar inte.')
      return
    }

    setUpdatingPassword(true)

    try {
      await updateAdminPassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setMessage('Lösenordet uppdaterades.')
    } catch (err) {
      console.error('Failed to update admin password', err)
      if (typeof err?.message === 'string' && err.message.trim()) {
        setError(err.message)
      } else {
        setError('Kunde inte uppdatera lösenordet.')
      }
    } finally {
      setUpdatingPassword(false)
    }
  }

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header">
        <h1>Profil</h1>
      </div>

      <div className="manager-card margin-bottom-large">
        <h2>Admin-konto</h2>
        <form onSubmit={saveUsername}>
          <div className="form-group">
            <label className="form-label">Användarnamn</label>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="form-control"
              disabled={loading || saving}
            />
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary btn-flex"
              disabled={loading || saving}
            >
              <Save size={18} /> Spara
            </button>
          </div>
        </form>
      </div>

      <div className="manager-card">
        <h2>Lösenord</h2>
        <p className="text-color-muted margin-bottom-large">
          Byt till ett lösenord du väljer själv.
        </p>

        <form onSubmit={savePassword}>
          <div className="form-group">
            <label className="form-label">Nuvarande lösenord</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="form-control"
              disabled={loading || updatingPassword}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Nytt lösenord</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="form-control"
              disabled={loading || updatingPassword}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Bekräfta nytt lösenord</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="form-control"
              disabled={loading || updatingPassword}
            />
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn-secondary btn-flex"
              disabled={loading || updatingPassword}
            >
              <KeyRound size={18} />
              {updatingPassword ? 'Sparar...' : 'Uppdatera lösenord'}
            </button>
          </div>
        </form>
      </div>

      {message && <p className="success-message">{message}</p>}
      {error && <p className="text-alert text-align-center">{error}</p>}
    </div>
  )
}
