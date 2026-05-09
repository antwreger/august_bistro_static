import React, { useEffect, useState } from 'react'
import { Edit3, KeyRound, Save, X } from 'lucide-react'
import {
  getTenantAdmins,
  saveTenantAdmin,
  sendTenantAdminPasswordReset,
} from '../../utils/dataProvider'

const EMPTY_FORM = {
  tenantId: '',
  username: '',
  adminEmail: '',
}

export default function TenantAdminManager() {
  const [tenants, setTenants] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resettingTenantId, setResettingTenantId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    getTenantAdmins()
      .then((rows) => {
        if (active) {
          setTenants(rows)
        }
      })
      .catch((err) => {
        if (!active) return
        console.error('Failed to load tenant admins', err)
        setError('Kunde inte ladda tenant admins.')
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

  function updateTenantRow(nextTenant) {
    setTenants((current) =>
      current.map((tenant) =>
        tenant.id === nextTenant.id ? nextTenant : tenant
      )
    )
  }

  function beginEdit(tenant) {
    setMessage('')
    setError('')
    setForm({
      tenantId: tenant.id,
      username: tenant.admin?.username || '',
      adminEmail: tenant.admin?.adminEmail || '',
    })
  }

  function cancelEdit() {
    setForm(EMPTY_FORM)
    setSaving(false)
  }

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')

    try {
      const payload = await saveTenantAdmin(
        form.tenantId,
        form.username,
        form.adminEmail
      )

      if (payload?.tenant) {
        updateTenantRow(payload.tenant)
      }

      setMessage(
        payload?.created && payload?.resetEmailSent
          ? 'Tenant admin skapad och återställningslänk skickad.'
          : 'Tenant admin sparad.'
      )
      setForm(EMPTY_FORM)
    } catch (err) {
      console.error('Failed to save tenant admin', err)
      setError(
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : 'Kunde inte spara tenant admin.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function sendReset(tenant) {
    if (!tenant.admin?.adminEmail) {
      setError('Tenant admin saknar e-postadress för återställningslänk.')
      return
    }

    setResettingTenantId(tenant.id)
    setMessage('')
    setError('')

    try {
      await sendTenantAdminPasswordReset(tenant.id)
      setMessage('Återställningslänk skickad.')
    } catch (err) {
      console.error('Failed to send tenant admin reset link', err)
      setError(
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : 'Kunde inte skicka återställningslänk.'
      )
    } finally {
      setResettingTenantId('')
    }
  }

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header">
        <h1>Tenant admins</h1>
      </div>

      <div className="manager-card">
        {loading && <p className="text-color-muted">Laddar...</p>}

        {!loading && tenants.length === 0 && (
          <p className="text-color-muted">Inga tenants hittades.</p>
        )}

        {!loading && tenants.length > 0 && (
          <div className="tenant-admin-table-wrap">
            <table className="tenant-admin-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Namn</th>
                  <th>Admin</th>
                  <th>E-post</th>
                  <th>Åtgärder</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((tenant) => (
                  <tr key={tenant.id}>
                    <td>
                      <span className="tenant-slug">{tenant.slug}</span>
                    </td>
                    <td>{tenant.name}</td>
                    <td>{tenant.admin?.username || 'Saknas'}</td>
                    <td>
                      {tenant.admin?.adminEmail || (
                        <span className="text-alert">
                          Saknar e-post för reset
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="tenant-admin-actions">
                        <button
                          type="button"
                          className="btn-secondary small btn-flex"
                          onClick={() => beginEdit(tenant)}
                          disabled={saving || resettingTenantId === tenant.id}
                        >
                          <Edit3 size={16} />
                          {tenant.admin ? 'Redigera' : 'Skapa'}
                        </button>
                        <button
                          type="button"
                          className="btn-secondary small btn-flex"
                          onClick={() => sendReset(tenant)}
                          disabled={
                            !tenant.admin?.adminEmail ||
                            resettingTenantId === tenant.id
                          }
                        >
                          <KeyRound size={16} />
                          {resettingTenantId === tenant.id
                            ? 'Skickar...'
                            : 'Skicka resetlänk'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form.tenantId && (
        <div className="manager-card margin-top-large">
          <h2>
            {tenants.find((tenant) => tenant.id === form.tenantId)?.admin
              ? 'Redigera tenant admin'
              : 'Skapa tenant admin'}
          </h2>
          <form onSubmit={submit}>
            <div className="form-group">
              <label className="form-label">Användarnamn</label>
              <input
                required
                name="username"
                autoComplete="username"
                value={form.username}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    username: e.target.value,
                  }))
                }
                className="form-control"
                disabled={saving}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Admin e-postadress</label>
              <input
                type="email"
                name="email"
                autoComplete="email"
                value={form.adminEmail}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    adminEmail: e.target.value,
                  }))
                }
                className="form-control"
                disabled={saving}
              />
              <p className="text-color-muted margin-none">
                Återställningslänk kan bara skickas när e-postadress är sparad.
              </p>
            </div>

            <div className="form-actions tenant-admin-form-actions">
              <button
                type="button"
                className="btn-secondary btn-flex"
                onClick={cancelEdit}
                disabled={saving}
              >
                <X size={18} /> Avbryt
              </button>
              <button
                type="submit"
                className="btn-primary btn-flex"
                disabled={saving}
              >
                <Save size={18} />
                {saving ? 'Sparar...' : 'Spara'}
              </button>
            </div>
          </form>
        </div>
      )}

      {message && <p className="success-message">{message}</p>}
      {error && <p className="text-alert text-align-center">{error}</p>}
    </div>
  )
}
