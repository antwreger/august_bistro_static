import { Router } from 'express'
import {
  authenticateAdminCredentials,
  clearAdminSessionCookie,
  confirmAdminPasswordReset,
  createAdminPasswordReset,
  createAdminSession,
  getAdminProfile,
  getAdminSessionToken,
  requireAdminAuth,
  resetAdminPassword,
  setAdminSessionCookie,
  updateAdminPassword,
  updateAdminUsername,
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
  return admin?.source === 'env-master' ? 'master-admin' : trimString(admin?.username)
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

  if (err?.code === 'INVALID_ADMIN_PROFILE') {
    return res.status(400).json({ error: err.message })
  }

  if (err?.code === 'INVALID_ADMIN_PASSWORD_RESET_TOKEN') {
    return res.status(400).json({ error: err.message })
  }

  console.error(defaultMessage, err)
  return res.status(500).json({ error: defaultMessage })
}

router.post('/password-reset/request', async (req, res) => {
  const email = trimString(req.body?.email).toLowerCase()

  if (consumePasswordResetRequestQuota(req, email)) {
    try {
      const reset = await createAdminPasswordReset(email)

      if (reset) {
        try {
          await sendAdminPasswordResetEmail({
            adminEmail: reset.adminEmail,
            token: reset.token,
            ttlMs: reset.ttlMs,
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

    return res.json({
      ok: true,
      username: getPublicAdminUsername(profile),
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    })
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

    return res.json({
      ok: true,
      username: getPublicAdminUsername(session),
      csrfToken: session.csrfToken,
      expiresAt: session.exp,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to verify admin session')
  }
})

router.get('/profile', requireAdminAuth, async (_req, res) => {
  try {
    const profile = await getAdminProfile()

    return res.json({
      ok: true,
      username: profile.username,
      adminEmail: profile.adminEmail || '',
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to load admin profile')
  }
})

router.put('/profile', requireAdminAuth, async (req, res) => {
  try {
    const profile = await updateAdminUsername(
      req.body?.username,
      req.body?.adminEmail
    )
    const session = setAdminSession(req, res, profile)

    return res.json({
      ok: true,
      username: profile.username,
      adminEmail: profile.adminEmail || '',
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update admin profile')
  }
})

router.put('/profile/password', requireAdminAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}

  try {
    const profile = await updateAdminPassword(currentPassword, newPassword)
    const session = setAdminSession(req, res, profile)

    return res.json({
      ok: true,
      username: profile.username,
      adminEmail: profile.adminEmail || '',
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update admin password')
  }
})

router.post('/profile/password', requireAdminAuth, async (_req, res) => {
  try {
    const result = await resetAdminPassword()
    const session = setAdminSession(req, res, result.profile)

    return res.json({
      ok: true,
      username: result.profile.username,
      adminEmail: result.profile.adminEmail || '',
      generatedPassword: result.generatedPassword,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to reset admin password')
  }
})

export default router
