import { Router } from 'express'
import {
  authenticateAdminCredentials,
  clearAdminSessionCookie,
  confirmAdminPasswordReset,
  createAdminPasswordReset,
  createAdminSession,
  createTeamUser,
  createTenant,
  createTenantAdminPasswordReset,
  deleteTeamUser,
  getAdminProfile,
  getAdminSessionToken,
  getTenantAdmin,
  listTeamUsers,
  listTenantAdmins,
  requireAdminAuth,
  requireMasterAdminAuth,
  saveTenantAdmin,
  setAdminSessionCookie,
  updateAdminPassword,
  updateAdminUsername,
  updateTenant,
  verifyAdminToken,
} from '../helpers/adminAuth.js'
import { sendAdminPasswordResetEmail } from '../helpers/bookings.js'

const router = Router()
const PASSWORD_RESET_GENERIC_MESSAGE =
  'Om en administratör med den e-postadressen finns har en återställningslänk skickats.'
const ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS = parsePositiveNumber(
  process.env.ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS,
  15 * 60 * 1000
)
const ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS = parsePositiveNumber(
  process.env.ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
  8
)
const loginFailures = new Map()
const passwordResetRequests = new Map()
const passwordResetConfirmFailures = new Map()

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  return next()
})

function parsePositiveNumber(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function getUrlHostname(value) {
  try {
    return new URL(value).hostname.toLowerCase()
  } catch {
    return ''
  }
}

function normalizeHostname(value) {
  const hostname = trimString(value).toLowerCase()
  return hostname.startsWith('www.') ? hostname.slice(4) : hostname
}

function getHeaderHostname(req, key) {
  const value = req.headers[key]
  const header = Array.isArray(value) ? value[0] : value

  return getUrlHostname(header)
}

function isSameHostname(left, right) {
  return Boolean(
    left &&
      right &&
      normalizeHostname(left) === normalizeHostname(right)
  )
}

function getPasswordResetContext(req) {
  const explicitContext = trimString(
    req.body?.context || req.body?.accountType
  ).toLowerCase()

  if (explicitContext === 'team' || explicitContext === 'tenant') {
    return explicitContext
  }

  const platformResetHostname = getUrlHostname(
    process.env.PLATFORM_ADMIN_RESET_LINK_BASE_URL
  )

  if (!platformResetHostname) {
    return 'tenant'
  }

  return [getHeaderHostname(req, 'origin'), getHeaderHostname(req, 'referer')]
    .some((hostname) => isSameHostname(hostname, platformResetHostname))
    ? 'team'
    : 'tenant'
}

function getAdminClientIp(req) {
  const forwardedFor = req.headers['x-forwarded-for']

  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0].trim()
  }

  const realIp = req.headers['x-real-ip']

  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim()
  }

  return req.ip || req.socket?.remoteAddress || 'unknown'
}

function createLoginRateLimitKeys(req, username) {
  return [
    `ip::${getAdminClientIp(req)}`,
    `username::${trimString(username).toLowerCase()}`,
  ]
}

function getRecentLoginFailures(key) {
  const windowStart = Date.now() - ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS
  const timestamps = (loginFailures.get(key) || []).filter(
    (timestamp) => timestamp > windowStart
  )

  loginFailures.set(key, timestamps)
  return timestamps
}

function isAdminLoginRateLimited(req, username) {
  return createLoginRateLimitKeys(req, username).some(
    (key) =>
      getRecentLoginFailures(key).length >=
      ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS
  )
}

function recordAdminLoginFailure(req, username) {
  for (const key of createLoginRateLimitKeys(req, username)) {
    const timestamps = getRecentLoginFailures(key)

    timestamps.push(Date.now())
    loginFailures.set(key, timestamps)
  }
}

function clearAdminLoginFailures(req, username) {
  for (const key of createLoginRateLimitKeys(req, username)) {
    loginFailures.delete(key)
  }
}

function createPasswordResetRequestRateLimitKeys(req, email) {
  return [
    `reset-request-ip::${getAdminClientIp(req)}`,
    `reset-request-email::${trimString(email).toLowerCase()}`,
  ]
}

function getRecentRateLimitEntries(entries, key, windowMs) {
  const windowStart = Date.now() - windowMs
  const timestamps = (entries.get(key) || []).filter(
    (timestamp) => timestamp > windowStart
  )

  entries.set(key, timestamps)
  return timestamps
}

function consumePasswordResetRequestQuota(req, email) {
  const keys = createPasswordResetRequestRateLimitKeys(req, email)

  if (
    keys.some(
      (key) =>
        getRecentRateLimitEntries(
          passwordResetRequests,
          key,
          ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS
        ).length >= ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS
    )
  ) {
    return false
  }

  const now = Date.now()

  for (const key of keys) {
    const timestamps = getRecentRateLimitEntries(
      passwordResetRequests,
      key,
      ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS
    )

    timestamps.push(now)
    passwordResetRequests.set(key, timestamps)
  }

  return true
}

function getPasswordResetConfirmRateLimitKey(req) {
  return `reset-confirm-ip::${getAdminClientIp(req)}`
}

function isPasswordResetConfirmRateLimited(req) {
  return (
    getRecentRateLimitEntries(
      passwordResetConfirmFailures,
      getPasswordResetConfirmRateLimitKey(req),
      ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS
    ).length >= ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS
  )
}

function recordPasswordResetConfirmFailure(req) {
  const key = getPasswordResetConfirmRateLimitKey(req)
  const timestamps = getRecentRateLimitEntries(
    passwordResetConfirmFailures,
    key,
    ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS
  )

  timestamps.push(Date.now())
  passwordResetConfirmFailures.set(key, timestamps)
}

function clearPasswordResetConfirmFailures(req) {
  passwordResetConfirmFailures.delete(getPasswordResetConfirmRateLimitKey(req))
}

function setAdminSession(req, res, profile) {
  const session = createAdminSession(profile)
  setAdminSessionCookie(req, res, session)

  return {
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  }
}

function getPublicAdminUsername(admin) {
  return admin?.source === 'env-master'
    ? 'master-admin'
    : trimString(admin?.username)
}

function buildAdminSessionPayload(admin, session) {
  return {
    ok: true,
    username: getPublicAdminUsername(admin),
    accountType: admin?.accountType || 'tenant',
    isMasterAdmin:
      admin?.isMasterAdmin === true || admin?.accountType === 'team',
    tenant:
      admin?.accountType === 'tenant' && admin?.tenantId
        ? {
            id: admin.tenantId,
            slug: admin.tenantSlug || '',
            name: admin.tenantName || '',
          }
        : null,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  }
}

function handleAdminRouteError(res, err, defaultMessage) {
  if (err?.code === 'ADMIN_AUTH_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err?.code === 'ADMIN_AUTH_STORE_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err?.code === 'TENANT_ADMIN_BOOTSTRAP_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err?.code === 'TENANT_ADMIN_AUTH_REQUIRED') {
    return res.status(403).json({ error: err.message })
  }

  if (err?.code === 'TENANT_NOT_FOUND') {
    return res.status(404).json({ error: err.message })
  }

  if (err?.code === 'INVALID_TENANT') {
    return res.status(400).json({ error: err.message })
  }

  if (err?.code === 'TENANT_SLUG_EXISTS') {
    return res.status(409).json({ error: err.message })
  }

  if (err?.code === 'TENANT_ADMIN_NOT_FOUND') {
    return res.status(404).json({ error: err.message })
  }

  if (err?.code === 'TENANT_ADMIN_EMAIL_REQUIRED') {
    return res.status(400).json({ error: err.message })
  }

  if (err?.code === 'TEAM_USER_EMAIL_REQUIRED') {
    return res.status(400).json({ error: err.message })
  }

  if (err?.code === 'TEAM_USER_NOT_FOUND') {
    return res.status(404).json({ error: err.message })
  }

  if (err?.code === 'INVALID_ADMIN_PROFILE') {
    return res.status(400).json({ error: err.message })
  }

  if (err?.code === 'INVALID_ADMIN_PASSWORD_RESET_TOKEN') {
    return res.status(400).json({ error: err.message })
  }

  if (err?.code === 'ADMIN_RESET_EMAIL_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err?.code === 'ADMIN_RESET_EMAIL_SEND_FAILED') {
    return res.status(502).json({ error: err.message })
  }

  if (err?.code === '42703') {
    return res.status(503).json({
      error: 'Admin user database migration is not configured',
    })
  }

  console.error(defaultMessage, err)
  return res.status(500).json({ error: defaultMessage })
}

router.post('/password-reset/request', async (req, res) => {
  const email = trimString(req.body?.email).toLowerCase()
  const resetContext = getPasswordResetContext(req)

  if (consumePasswordResetRequestQuota(req, email)) {
    try {
      const reset = await createAdminPasswordReset(email, resetContext)

      if (reset) {
        try {
          await sendAdminPasswordResetEmail({
            adminEmail: reset.adminEmail,
            token: reset.token,
            ttlMs: reset.ttlMs,
            context: resetContext,
          })
        } catch (err) {
          console.error('Failed to send admin password reset email', err)
        }
      }
    } catch (err) {
      console.error('Failed to create admin password reset', err)
    }
  }

  return res.json({
    ok: true,
    message: PASSWORD_RESET_GENERIC_MESSAGE,
  })
})

router.post('/password-reset/confirm', async (req, res) => {
  if (isPasswordResetConfirmRateLimited(req)) {
    return res.status(429).json({
      error: 'För många återställningsförsök. Vänta en stund och försök igen.',
    })
  }

  try {
    await confirmAdminPasswordReset(req.body?.token, req.body?.password)
    clearPasswordResetConfirmFailures(req)

    return res.json({ ok: true })
  } catch (err) {
    recordPasswordResetConfirmFailure(req)
    return handleAdminRouteError(
      res,
      err,
      'Failed to confirm admin password reset'
    )
  }
})

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {}

  if (isAdminLoginRateLimited(req, username)) {
    return res.status(429).json({ error: 'Too many admin login attempts' })
  }

  try {
    const profile = await authenticateAdminCredentials(username, password)

    if (!profile) {
      recordAdminLoginFailure(req, username)
      return res.status(401).json({ error: 'Invalid admin credentials' })
    }

    clearAdminLoginFailures(req, username)
    const session = setAdminSession(req, res, profile)

    return res.json(buildAdminSessionPayload(profile, session))
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to log in')
  }
})

router.post('/logout', (req, res) => {
  clearAdminSessionCookie(req, res)
  return res.json({ ok: true })
})

router.get('/session', async (req, res) => {
  try {
    const session = await verifyAdminToken(getAdminSessionToken(req))

    if (!session) {
      clearAdminSessionCookie(req, res)
      return res.status(401).json({ error: 'Admin authentication required' })
    }

    return res.json(
      buildAdminSessionPayload(session, {
        csrfToken: session.csrfToken,
        expiresAt: session.exp,
      })
    )
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to verify admin session')
  }
})

router.get('/tenants', requireMasterAdminAuth, async (_req, res) => {
  try {
    const tenants = await listTenantAdmins()

    return res.json({
      ok: true,
      tenants,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to load tenant admins')
  }
})

router.post('/tenants', requireMasterAdminAuth, async (req, res) => {
  try {
    const tenant = await createTenant(req.body?.slug, req.body?.name)

    return res.status(201).json({
      ok: true,
      tenant,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to create tenant')
  }
})

router.put('/tenants/:tenantId', requireMasterAdminAuth, async (req, res) => {
  try {
    const tenant = await updateTenant(
      req.params.tenantId,
      req.body?.name,
      req.body?.active
    )

    return res.json({
      ok: true,
      tenant,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update tenant')
  }
})

router.get(
  '/tenants/:tenantId/admin',
  requireMasterAdminAuth,
  async (req, res) => {
    try {
      const tenant = await getTenantAdmin(req.params.tenantId)

      return res.json({
        ok: true,
        tenant,
      })
    } catch (err) {
      return handleAdminRouteError(res, err, 'Failed to load tenant admin')
    }
  }
)

router.put(
  '/tenants/:tenantId/admin',
  requireMasterAdminAuth,
  async (req, res) => {
    try {
      const result = await saveTenantAdmin(
        req.params.tenantId,
        req.body?.username,
        req.body?.adminEmail
      )
      let resetEmailSent = false

      if (result.reset) {
        await sendAdminPasswordResetEmail({
          adminEmail: result.reset.adminEmail,
          token: result.reset.token,
          ttlMs: result.reset.ttlMs,
        })
        resetEmailSent = true
      }

      return res.json({
        ok: true,
        created: result.created,
        resetEmailSent,
        tenant: result.tenant,
      })
    } catch (err) {
      return handleAdminRouteError(res, err, 'Failed to save tenant admin')
    }
  }
)

router.post(
  '/tenants/:tenantId/admin/reset-password',
  requireMasterAdminAuth,
  async (req, res) => {
    try {
      const reset = await createTenantAdminPasswordReset(req.params.tenantId)

      await sendAdminPasswordResetEmail({
        adminEmail: reset.adminEmail,
        token: reset.token,
        ttlMs: reset.ttlMs,
      })

      return res.json({ ok: true })
    } catch (err) {
      return handleAdminRouteError(
        res,
        err,
        'Failed to send tenant admin password reset'
      )
    }
  }
)

router.get('/team-users', requireMasterAdminAuth, async (_req, res) => {
  try {
    const users = await listTeamUsers()

    return res.json({
      ok: true,
      users,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to load team users')
  }
})

router.post('/team-users', requireMasterAdminAuth, async (req, res) => {
  try {
    const result = await createTeamUser(req.body?.username, req.body?.adminEmail)

    await sendAdminPasswordResetEmail({
      adminEmail: result.reset.adminEmail,
      token: result.reset.token,
      ttlMs: result.reset.ttlMs,
      context: 'team',
    })

    return res.status(201).json({
      ok: true,
      resetEmailSent: true,
      user: result.user,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to create team user')
  }
})

router.delete(
  '/team-users/:profileId',
  requireMasterAdminAuth,
  async (req, res) => {
    try {
      const user = await deleteTeamUser(req.params.profileId)

      return res.json({
        ok: true,
        user,
      })
    } catch (err) {
      return handleAdminRouteError(res, err, 'Failed to delete team user')
    }
  }
)

router.get('/profile', requireAdminAuth, async (req, res) => {
  try {
    const profile = await getAdminProfile(req.admin)

    return res.json({
      ok: true,
      username: profile.username,
      adminEmail: profile.adminEmail || '',
      tenant: profile.tenantId
        ? {
            id: profile.tenantId,
            slug: profile.tenantSlug || '',
            name: profile.tenantName || '',
          }
        : null,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to load admin profile')
  }
})

router.put('/profile', requireAdminAuth, async (req, res) => {
  try {
    const profile = await updateAdminUsername(
      req.admin,
      req.body?.username,
      req.body?.adminEmail
    )
    const session = setAdminSession(req, res, profile)

    return res.json({
      ...buildAdminSessionPayload(profile, session),
      adminEmail: profile.adminEmail || '',
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update admin profile')
  }
})

router.put('/profile/password', requireAdminAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}

  try {
    const profile = await updateAdminPassword(
      req.admin,
      currentPassword,
      newPassword
    )
    const session = setAdminSession(req, res, profile)

    return res.json({
      ...buildAdminSessionPayload(profile, session),
      adminEmail: profile.adminEmail || '',
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update admin password')
  }
})

router.post('/profile/password', requireAdminAuth, async (_req, res) => {
  return res.status(405).json({
    error: 'Use the password reset email flow or update password form',
  })
})

export default router
