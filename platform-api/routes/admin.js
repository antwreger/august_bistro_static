import { Router } from 'express'
import {
  createAdminToken,
  getBearerToken,
  validateAdminCredentials,
  verifyAdminToken,
} from '../helpers/adminAuth.js'

const router = Router()

function handleAdminRouteError(res, err, defaultMessage) {
  if (err?.code === 'ADMIN_AUTH_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  console.error(defaultMessage, err)
  return res.status(500).json({ error: defaultMessage })
}

router.post('/login', (req, res) => {
  const { username, password } = req.body || {}

  try {
    if (!validateAdminCredentials(username, password)) {
      return res.status(401).json({ error: 'Invalid admin credentials' })
    }

    return res.json({
      ok: true,
      token: createAdminToken(username),
    })
  } catch (err) {
    return handleAdminRouteError(res, err, 'Failed to log in')
  }
})

router.get('/session', (req, res) => {
  try {
    const session = verifyAdminToken(getBearerToken(req))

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

export default router
