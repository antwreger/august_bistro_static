import { Router } from 'express'
import {
  authenticateAdminCredentials,
  createAdminToken,
  getAdminProfile,
  getBearerToken,
  requireAdminAuth,
  resetAdminPassword,
  updateAdminPassword,
  updateAdminUsername,
  verifyAdminToken,
} from '../helpers/adminAuth.js'

const router = Router()

function handleAdminRouteError(res, err, defaultMessage) {
  if (err?.code === 'ADMIN_AUTH_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err?.code === 'ADMIN_AUTH_STORE_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err?.code === 'INVALID_ADMIN_PROFILE') {
    return res.status(400).json({ error: err.message })
  }

  console.error(defaultMessage, err)
  return res.status(500).json({ error: defaultMessage })
}

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {}

  try {
    const profile = await authenticateAdminCredentials(username, password)

    if (!profile) {
      return res.status(401).json({ error: 'Invalid admin credentials' })
    }

    return res.json({
      ok: true,
      token: createAdminToken(profile),
      username: profile.username,
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to log in')
  }
})

router.get('/session', async (req, res) => {
  try {
    const session = await verifyAdminToken(getBearerToken(req))

    if (!session) {
      return res.status(401).json({ error: 'Admin authentication required' })
    }

    return res.json({
      ok: true,
      username: session.sub,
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
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to load admin profile')
  }
})

router.put('/profile', requireAdminAuth, async (req, res) => {
  try {
    const profile = await updateAdminUsername(req.body?.username)

    return res.json({
      ok: true,
      username: profile.username,
      token: createAdminToken(profile),
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update admin profile')
  }
})

router.put('/profile/password', requireAdminAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}

  try {
    const profile = await updateAdminPassword(currentPassword, newPassword)

    return res.json({
      ok: true,
      username: profile.username,
      token: createAdminToken(profile),
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to update admin password')
  }
})

router.post('/profile/password', requireAdminAuth, async (_req, res) => {
  try {
    const result = await resetAdminPassword()

    return res.json({
      ok: true,
      username: result.profile.username,
      generatedPassword: result.generatedPassword,
      token: createAdminToken(result.profile),
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to reset admin password')
  }
})

export default router
