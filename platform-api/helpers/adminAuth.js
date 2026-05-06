import crypto from 'node:crypto'

const DEFAULT_ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function parseDurationMs(value, fallback) {
  const parsed = Number(value)

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback
  }

  return parsed
}

function getAdminConfig() {
  const username = trimString(process.env.ADMIN_USER)
  const password = trimString(process.env.ADMIN_PASS)
  const sessionSecret = trimString(process.env.ADMIN_SESSION_SECRET)
  const sessionTtlMs = parseDurationMs(
    process.env.ADMIN_SESSION_TTL_MS,
    DEFAULT_ADMIN_SESSION_TTL_MS
  )

  if (!username || !password || !sessionSecret) {
    const err = new Error('Admin authentication is not configured')
    err.code = 'ADMIN_AUTH_NOT_CONFIGURED'
    throw err
  }

  return {
    username,
    password,
    sessionSecret,
    sessionTtlMs,
  }
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest()
}

function constantTimeEqual(left, right) {
  return crypto.timingSafeEqual(sha256(left), sha256(right))
}

function base64UrlEncode(value) {
  return Buffer.from(value).toString('base64url')
}

function base64UrlDecode(value) {
  return Buffer.from(value, 'base64url').toString('utf8')
}

function signPayload(encodedPayload, sessionSecret) {
  return crypto
    .createHmac('sha256', sessionSecret)
    .update(encodedPayload)
    .digest('base64url')
}

export function validateAdminCredentials(username, password) {
  const config = getAdminConfig()

  const usernameValid = constantTimeEqual(trimString(username), config.username)
  const passwordValid = constantTimeEqual(trimString(password), config.password)

  return usernameValid && passwordValid
}

export function createAdminToken(username) {
  const config = getAdminConfig()
  const now = Date.now()
  const payload = {
    sub: trimString(username),
    exp: now + config.sessionTtlMs,
  }
  const encodedPayload = base64UrlEncode(JSON.stringify(payload))
  const signature = signPayload(encodedPayload, config.sessionSecret)

  return `${encodedPayload}.${signature}`
}

export function verifyAdminToken(token) {
  const config = getAdminConfig()
  const parts = trimString(token).split('.')

  if (parts.length !== 2) {
    return null
  }

  const [encodedPayload, signature] = parts

  const expectedSignature = signPayload(encodedPayload, config.sessionSecret)

  if (!constantTimeEqual(signature, expectedSignature)) {
    return null
  }

  let payload

  try {
    payload = JSON.parse(base64UrlDecode(encodedPayload))
  } catch {
    return null
  }

  if (
    payload?.sub !== config.username ||
    !Number.isFinite(payload?.exp) ||
    payload.exp <= Date.now()
  ) {
    return null
  }

  return payload
}

export function getBearerToken(req) {
  const header = req.headers.authorization

  if (typeof header !== 'string') {
    return ''
  }

  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match ? match[1].trim() : ''
}

export function requireAdminAuth(req, res, next) {
  try {
    const session = verifyAdminToken(getBearerToken(req))

    if (!session) {
      return res.status(401).json({ error: 'Admin authentication required' })
    }

    req.admin = session
    return next()
  } catch (err) {
    if (err?.code === 'ADMIN_AUTH_NOT_CONFIGURED') {
      return res.status(503).json({ error: err.message })
    }

    console.error('Failed to verify admin authentication', err)
    return res.status(500).json({ error: 'Failed to verify admin authentication' })
  }
}
