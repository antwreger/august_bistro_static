import React, { useEffect, useState } from 'react'
import { Clipboard, KeyRound, RefreshCw, Save } from 'lucide-react'
import {
  getAdminProfile,
  resetAdminPassword,
  updateAdminProfile,
} from '../../utils/dataProvider'

export default function ProfileManager() {
  const [username, setUsername] = useState('')
  const [generatedPassword, setGeneratedPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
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

  async function generatePassword() {
    if (
      !window.confirm(
        'Skapa ett nytt lösenord? Det gamla lösenordet slutar fungera direkt.'
      )
    ) {
      return
    }

    setResetting(true)
    setMessage('')
    setError('')
    setGeneratedPassword('')

    try {
      const result = await resetAdminPassword()
      setGeneratedPassword(result.generatedPassword)
      setMessage('Nytt lösenord skapat.')
    } catch (err) {
      console.error('Failed to reset admin password', err)
      setError('Kunde inte skapa nytt lösenord.')
    } finally {
      setResetting(false)
    }
  }

  async function copyPassword() {
    if (!generatedPassword) {
      return
    }

    try {
      await navigator.clipboard.writeText(generatedPassword)
      setMessage('Lösenordet kopierat.')
    } catch (err) {
      console.error('Failed to copy generated password', err)
      setError('Kunde inte kopiera lösenordet.')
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
          Ett nytt lösenord visas en gång efter att det har skapats.
        </p>

        <button
          type="button"
          onClick={generatePassword}
          className="btn-secondary btn-flex"
          disabled={loading || resetting}
        >
          {resetting ? <RefreshCw size={18} /> : <KeyRound size={18} />}
          Skapa nytt lösenord
        </button>

        {generatedPassword && (
          <div className="form-group margin-top-large">
            <label className="form-label">Nytt lösenord</label>
            <div className="profile-password-row">
              <input
                readOnly
                value={generatedPassword}
                className="form-control monospace"
              />
              <button
                type="button"
                onClick={copyPassword}
                className="btn-secondary btn-flex"
              >
                <Clipboard size={18} /> Kopiera
              </button>
            </div>
          </div>
        )}
      </div>

      {message && <p className="success-message">{message}</p>}
      {error && <p className="text-alert text-align-center">{error}</p>}
    </div>
  )
}
