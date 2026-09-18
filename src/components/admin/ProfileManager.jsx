import React, { useEffect, useState } from 'react'
import { KeyRound, Save } from 'lucide-react'
import {
  getAdminProfile,
  updateAdminPassword,
  updateAdminProfile,
} from '../../utils/dataProvider'

const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const PASSWORD_LENGTH = 18

function createReadablePassword() {
  const bytes = new Uint32Array(PASSWORD_LENGTH)
  window.crypto.getRandomValues(bytes)
  let password = ''

  for (let i = 0; i < PASSWORD_LENGTH; i += 1) {
    const index = bytes[i] % PASSWORD_ALPHABET.length
    password += PASSWORD_ALPHABET[index]
  }

  return password
}

export default function ProfileManager() {
  const [username, setUsername] = useState('')
  const [savedUsername, setSavedUsername] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [savedAdminEmail, setSavedAdminEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState(() => createReadablePassword())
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
        const profileUsername = profile?.username || ''
        const profileAdminEmail = profile?.adminEmail || ''
        setUsername(profileUsername)
        setSavedUsername(profileUsername)
        setAdminEmail(profileAdminEmail)
        setSavedAdminEmail(profileAdminEmail.trim().toLowerCase())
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
      const profile = await updateAdminProfile(username, adminEmail)
      setUsername(profile.username)
      setSavedUsername(profile.username)
      setAdminEmail(profile.adminEmail || '')
      setSavedAdminEmail((profile.adminEmail || '').trim().toLowerCase())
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

    setUpdatingPassword(true)

    try {
      const profileChanged =
        username.trim() !== savedUsername ||
        adminEmail.trim().toLowerCase() !== savedAdminEmail
      const passwordProfile = await updateAdminPassword(
        currentPassword,
        newPassword
      )
      let profile = passwordProfile

      if (profileChanged) {
        profile = await updateAdminProfile(username, adminEmail)
      }

      setUsername(profile.username)
      setSavedUsername(profile.username)
      setAdminEmail(profile.adminEmail || '')
      setSavedAdminEmail((profile.adminEmail || '').trim().toLowerCase())
      setCurrentPassword('')
      setMessage(
        profileChanged
          ? 'Profilen och lösenordet uppdaterades.'
          : 'Lösenordet uppdaterades.'
      )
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
        <form onSubmit={saveUsername}>
          <div className="form-group">
            <label className="form-label" htmlFor="profilemanager-field-1">Användarnamn</label>
            <input id="profilemanager-field-1"
              required
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="form-control"
              disabled={loading || saving}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="profilemanager-field-2">Admin e-postadress</label>
            <input id="profilemanager-field-2"
              type="email"
              name="email"
              autoComplete="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="form-control"
              disabled={loading || saving}
            />
            <p className="text-color-muted margin-none">
              {adminEmail.trim()
                ? 'Den här e-postadressen används för lösenordsåterställning.'
                : 'Lösenordsåterställning fungerar först när en e-postadress är sparad.'}
            </p>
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
          Fältet är förifyllt med ett läsbart lösenord som du kan redigera.
        </p>

        <form onSubmit={savePassword}>
          <input
            type="hidden"
            name="username"
            autoComplete="username"
            value={username}
            readOnly
          />

          <div className="form-group">
            <label className="form-label" htmlFor="profilemanager-field-3">Nuvarande lösenord</label>
            <input id="profilemanager-field-3"
              type="password"
              name="current-password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="form-control"
              disabled={loading || updatingPassword}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="profilemanager-field-4">Nytt lösenord</label>
            <input id="profilemanager-field-4"
              type="text"
              name="new-password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="form-control monospace"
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
