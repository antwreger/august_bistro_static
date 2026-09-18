import React, { useEffect, useState } from 'react'
import { Edit3, KeyRound, PlusCircle, Save, UserPlus, X } from 'lucide-react'
import {
  createTenant,
  getTenantAdmins,
  saveTenantAdmin,
  sendTenantAdminPasswordReset,
  updateTenant,
} from '../../utils/dataProvider'

const EMPTY_TENANT_FORM = {
  mode: '',
  tenantId: '',
  slug: '',
  name: '',
  active: true,
}

const EMPTY_ADMIN_FORM = {
  tenantId: '',
  username: '',
  adminEmail: '',
}

export default function TenantAdminManager() {
  const [tenants, setTenants] = useState([])
  const [tenantForm, setTenantForm] = useState(EMPTY_TENANT_FORM)
  const [adminForm, setAdminForm] = useState(EMPTY_ADMIN_FORM)
  const [loading, setLoading] = useState(true)
  const [savingTenant, setSavingTenant] = useState(false)
  const [savingAdmin, setSavingAdmin] = useState(false)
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
        console.error('Failed to load tenants', err)
        setError('Kunde inte ladda tenants.')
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

  function upsertTenantRow(nextTenant) {
    setTenants((current) => {
      const exists = current.some((tenant) => tenant.id === nextTenant.id)
      const nextRows = exists
        ? current.map((tenant) =>
            tenant.id === nextTenant.id ? nextTenant : tenant
          )
        : [...current, nextTenant]

      return nextRows.sort((a, b) => a.slug.localeCompare(b.slug))
    })
  }

  function clearMessages() {
    setMessage('')
    setError('')
  }

  function beginCreateTenant() {
    clearMessages()
    setAdminForm(EMPTY_ADMIN_FORM)
    setTenantForm({
      ...EMPTY_TENANT_FORM,
      mode: 'create',
    })
  }

  function beginEditTenant(tenant) {
    clearMessages()
    setAdminForm(EMPTY_ADMIN_FORM)
    setTenantForm({
      mode: 'edit',
      tenantId: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      active: tenant.active !== false,
    })
  }

  function beginEditAdmin(tenant) {
    clearMessages()
    setTenantForm(EMPTY_TENANT_FORM)
    setAdminForm({
      tenantId: tenant.id,
      username: tenant.admin?.username || '',
      adminEmail: tenant.admin?.adminEmail || '',
    })
  }

  function cancelTenantEdit() {
    setTenantForm(EMPTY_TENANT_FORM)
    setSavingTenant(false)
  }

  function cancelAdminEdit() {
    setAdminForm(EMPTY_ADMIN_FORM)
    setSavingAdmin(false)
  }

  async function submitTenant(e) {
    e.preventDefault()
    setSavingTenant(true)
    clearMessages()

    try {
      const payload =
        tenantForm.mode === 'create'
          ? await createTenant(tenantForm.slug, tenantForm.name)
          : await updateTenant(
              tenantForm.tenantId,
              tenantForm.name,
              tenantForm.active
            )

      if (payload?.tenant) {
        upsertTenantRow(payload.tenant)
      }

      setMessage(
        tenantForm.mode === 'create' ? 'Tenant skapad.' : 'Tenant sparad.'
      )
      setTenantForm(EMPTY_TENANT_FORM)
    } catch (err) {
      console.error('Failed to save tenant', err)
      setError(
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : 'Kunde inte spara tenant.'
      )
    } finally {
      setSavingTenant(false)
    }
  }

  async function submitAdmin(e) {
    e.preventDefault()
    setSavingAdmin(true)
    clearMessages()

    try {
      const payload = await saveTenantAdmin(
        adminForm.tenantId,
        adminForm.username,
        adminForm.adminEmail
      )

      if (payload?.tenant) {
        upsertTenantRow(payload.tenant)
      }

      setMessage(
        payload?.created && payload?.resetEmailSent
          ? 'Tenant admin skapad och återställningslänk skickad.'
          : 'Tenant admin sparad.'
      )
      setAdminForm(EMPTY_ADMIN_FORM)
    } catch (err) {
      console.error('Failed to save tenant admin', err)
      setError(
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : 'Kunde inte spara tenant admin.'
      )
    } finally {
      setSavingAdmin(false)
    }
  }

  async function sendReset(tenant) {
    if (!tenant.admin?.adminEmail) {
      setError('Tenant admin saknar e-postadress för återställningslänk.')
      return
    }

    setResettingTenantId(tenant.id)
    clearMessages()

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

  const selectedTenant =
    tenants.find(
      (tenant) =>
        tenant.id === tenantForm.tenantId || tenant.id === adminForm.tenantId
    ) || null

  return (
    <div className="admin-content-area max-width-container">
      <div className="admin-page-header tenant-management-header">
        <h1>Tenant management</h1>
        <button
          type="button"
          className="btn-primary btn-flex"
          onClick={beginCreateTenant}
          disabled={savingTenant || savingAdmin}
        >
          <PlusCircle size={18} /> Ny tenant
        </button>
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
                  <th>Slug</th>
                  <th>Namn</th>
                  <th>Status</th>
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
                    <td>
                      <span
                        className={`tenant-status ${
                          tenant.active === false ? 'inactive' : 'active'
                        }`}
                      >
                        {tenant.active === false ? 'Inaktiv' : 'Aktiv'}
                      </span>
                    </td>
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
                          onClick={() => beginEditTenant(tenant)}
                          disabled={savingTenant || savingAdmin}
                        >
                          <Edit3 size={16} /> Tenant
                        </button>
                        <button
                          type="button"
                          className="btn-secondary small btn-flex"
                          onClick={() => beginEditAdmin(tenant)}
                          disabled={savingTenant || savingAdmin}
                        >
                          <UserPlus size={16} />
                          {tenant.admin ? 'Admin' : 'Skapa admin'}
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

      {tenantForm.mode && (
        <div className="manager-card margin-top-large">
          <h2>
            {tenantForm.mode === 'create' ? 'Skapa tenant' : 'Redigera tenant'}
          </h2>
          <form onSubmit={submitTenant}>
            <div className="form-group">
              <label className="form-label" htmlFor="tenantadminmanager-field-1">Slug</label>
              <input id="tenantadminmanager-field-1"
                required
                name="tenant-slug"
                autoComplete="off"
                value={tenantForm.slug}
                onChange={(e) =>
                  setTenantForm((current) => ({
                    ...current,
                    slug: e.target.value,
                  }))
                }
                className="form-control"
                disabled={savingTenant || tenantForm.mode === 'edit'}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="tenantadminmanager-field-2">Visningsnamn</label>
              <input id="tenantadminmanager-field-2"
                required
                name="tenant-name"
                autoComplete="organization"
                value={tenantForm.name}
                onChange={(e) =>
                  setTenantForm((current) => ({
                    ...current,
                    name: e.target.value,
                  }))
                }
                className="form-control"
                disabled={savingTenant}
              />
            </div>

            {tenantForm.mode === 'edit' && (
              <label className="tenant-checkbox-row">
                <input
                  type="checkbox"
                  checked={tenantForm.active}
                  onChange={(e) =>
                    setTenantForm((current) => ({
                      ...current,
                      active: e.target.checked,
                    }))
                  }
                  disabled={savingTenant}
                />
                Aktiv
              </label>
            )}

            <div className="form-actions tenant-admin-form-actions">
              <button
                type="button"
                className="btn-secondary btn-flex"
                onClick={cancelTenantEdit}
                disabled={savingTenant}
              >
                <X size={18} /> Avbryt
              </button>
              <button
                type="submit"
                className="btn-primary btn-flex"
                disabled={savingTenant}
              >
                <Save size={18} />
                {savingTenant ? 'Sparar...' : 'Spara'}
              </button>
            </div>
          </form>
        </div>
      )}

      {adminForm.tenantId && (
        <div className="manager-card margin-top-large">
          <h2>
            {selectedTenant?.admin
              ? 'Redigera tenant admin'
              : 'Skapa tenant admin'}
          </h2>
          <form onSubmit={submitAdmin}>
            <div className="form-group">
              <label className="form-label" htmlFor="tenantadminmanager-field-3">Användarnamn</label>
              <input id="tenantadminmanager-field-3"
                required
                name="username"
                autoComplete="username"
                value={adminForm.username}
                onChange={(e) =>
                  setAdminForm((current) => ({
                    ...current,
                    username: e.target.value,
                  }))
                }
                className="form-control"
                disabled={savingAdmin}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="tenantadminmanager-field-4">Admin e-postadress</label>
              <input id="tenantadminmanager-field-4"
                type="email"
                name="email"
                autoComplete="email"
                value={adminForm.adminEmail}
                onChange={(e) =>
                  setAdminForm((current) => ({
                    ...current,
                    adminEmail: e.target.value,
                  }))
                }
                className="form-control"
                disabled={savingAdmin}
              />
              <p className="text-color-muted margin-none">
                Återställningslänk kan bara skickas när e-postadress är sparad.
              </p>
            </div>

            <div className="form-actions tenant-admin-form-actions">
              <button
                type="button"
                className="btn-secondary btn-flex"
                onClick={cancelAdminEdit}
                disabled={savingAdmin}
              >
                <X size={18} /> Avbryt
              </button>
              <button
                type="submit"
                className="btn-primary btn-flex"
                disabled={savingAdmin}
              >
                <Save size={18} />
                {savingAdmin ? 'Sparar...' : 'Spara'}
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
