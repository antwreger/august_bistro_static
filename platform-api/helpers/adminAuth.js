import crypto from 'node:crypto'
import { promisify } from 'node:util'
import pool from '../db.js'

const DEFAULT_ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000
const ADMIN_PROFILE_ID = 'primary'
const PASSWORD_HASH_KEY_LENGTH = 64
const MIN_ADMIN_PASSWORD_LENGTH = 8
const GENERATED_PASSWORD_LENGTH = 18
const READABLE_PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const scryptAsync = promisify(crypto.scrypt)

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

function getEnvAdminCredentials() {
  const username = trimString(process.env.ADMIN_USER)
  const password = trimString(process.env.ADMIN_PASS)

  if (!username || !password) {
    const err = new Error('Admin bootstrap credentials are not configured')
    err.code = 'ADMIN_AUTH_NOT_CONFIGURED'
    throw err
  }

  return {
    username,
    password,
  }
}

function getAdminSessionConfig() {
  const sessionSecret = trimString(process.env.ADMIN_SESSION_SECRET)
  const sessionTtlMs = parseDurationMs(
    process.env.ADMIN_SESSION_TTL_MS,
    DEFAULT_ADMIN_SESSION_TTL_MS
  )

  if (!sessionSecret) {
    const err = new Error('Admin session authentication is not configured')
    err.code = 'ADMIN_AUTH_NOT_CONFIGURED'
    throw err
  }

  return {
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

function createAdminError(code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

function isMissingAdminAuthTableError(err) {
  return err?.code === '42P01'
}

function mapStoredAdminProfile(row) {
  if (!row) {
    return null
  }

  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    tokenVersion: Number(row.token_version) || 0,
    source: 'db',
  }
}

async function loadStoredAdminProfile() {
  try {
    const { rows } = await pool.query(
      `
        SELECT id, username, password_hash, token_version
        FROM public.admin_auth
        WHERE id = $1
        LIMIT 1
      `,
      [ADMIN_PROFILE_ID]
    )

    return {
      tableAvailable: true,
      profile: mapStoredAdminProfile(rows[0]),
    }
  } catch (err) {
    if (isMissingAdminAuthTableError(err)) {
      return {
        tableAvailable: false,
        profile: null,
      }
    }

    throw err
  }
}

async function hashPassword(password, salt) {
  const hash = await scryptAsync(
    trimString(password),
    salt,
    PASSWORD_HASH_KEY_LENGTH
  )
  return Buffer.from(hash).toString('base64url')
}

async function createPasswordHash(password) {
  const salt = crypto.randomBytes(16).toString('base64url')
  const hash = await hashPassword(password, salt)
  return `scrypt:${salt}:${hash}`
}

function parsePasswordHash(passwordHash) {
  const [algorithm, salt, hash] = trimString(passwordHash).split(':')

  if (algorithm !== 'scrypt' || !salt || !hash) {
    return null
  }

  return { salt, hash }
}

async function validatePassword(password, passwordHash) {
  const parsedHash = parsePasswordHash(passwordHash)

  if (!parsedHash) {
    return false
  }

  const candidateHash = await hashPassword(password, parsedHash.salt)
  return constantTimeEqual(candidateHash, parsedHash.hash)
}

async function createStoredAdminProfileFromEnv() {
  const config = getEnvAdminCredentials()
  const passwordHash = await createPasswordHash(config.password)
  const { rows } = await pool.query(
    `
      INSERT INTO public.admin_auth (id, username, password_hash)
      VALUES ($1, $2, $3)
      ON CONFLICT (id) DO NOTHING
      RETURNING id, username, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, config.username, passwordHash]
  )

  if (rows[0]) {
    return mapStoredAdminProfile(rows[0])
  }

  const stored = await loadStoredAdminProfile()
  return stored.profile
}

async function restoreStoredAdminProfileFromEnv() {
  const config = getEnvAdminCredentials()
  const passwordHash = await createPasswordHash(config.password)

  await ensureStoredAdminProfile()

  const { rows } = await pool.query(
    `
      UPDATE public.admin_auth
      SET
        username = $2,
        password_hash = $3,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
      RETURNING id, username, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, config.username, passwordHash]
  )

  return mapStoredAdminProfile(rows[0])
}

async function ensureStoredAdminProfile() {
  const stored = await loadStoredAdminProfile()

  if (!stored.tableAvailable) {
    throw createAdminError(
      'ADMIN_AUTH_STORE_NOT_CONFIGURED',
      'Admin authentication database table is not configured'
    )
  }

  if (stored.profile) {
    return stored.profile
  }

  return createStoredAdminProfileFromEnv()
}

async function getActiveAdminProfile() {
  const stored = await loadStoredAdminProfile()

  if (stored.profile) {
    return stored.profile
  }

  const config = getEnvAdminCredentials()

  return {
    id: ADMIN_PROFILE_ID,
    username: config.username,
    password: config.password,
    tokenVersion: 0,
    source: stored.tableAvailable ? 'env-bootstrap' : 'env',
  }
}

export async function authenticateAdminCredentials(username, password) {
  const stored = await loadStoredAdminProfile()

  if (stored.profile) {
    const usernameValid = constantTimeEqual(
      trimString(username),
      stored.profile.username
    )
    const passwordValid = await validatePassword(password, stored.profile.passwordHash)

    if (usernameValid && passwordValid) {
      return stored.profile
    }

    try {
      const config = getEnvAdminCredentials()
      const envUsernameValid = constantTimeEqual(trimString(username), config.username)
      const envPasswordValid = constantTimeEqual(trimString(password), config.password)

      if (envUsernameValid && envPasswordValid) {
        // Break-glass path: allow .env credentials to restore access if DB state diverged.
        return restoreStoredAdminProfileFromEnv()
      }
    } catch (err) {
      if (err?.code !== 'ADMIN_AUTH_NOT_CONFIGURED') {
        throw err
      }
    }

    return null
  }

  const config = getEnvAdminCredentials()

  const usernameValid = constantTimeEqual(trimString(username), config.username)
  const passwordValid = constantTimeEqual(trimString(password), config.password)

  if (!usernameValid || !passwordValid) {
    return null
  }

  if (stored.tableAvailable) {
    return createStoredAdminProfileFromEnv()
  }

  return {
    id: ADMIN_PROFILE_ID,
    username: config.username,
    tokenVersion: 0,
    source: 'env',
  }
}

export function createAdminToken(profile) {
  const config = getAdminSessionConfig()
  const now = Date.now()
  const payload =
    profile?.source === 'db'
      ? {
          sub: ADMIN_PROFILE_ID,
          username: profile.username,
          ver: profile.tokenVersion,
          exp: now + config.sessionTtlMs,
        }
      : {
          sub: trimString(profile?.username),
          exp: now + config.sessionTtlMs,
        }
  const encodedPayload = base64UrlEncode(JSON.stringify(payload))
  const signature = signPayload(encodedPayload, config.sessionSecret)

  return `${encodedPayload}.${signature}`
}

export async function verifyAdminToken(token) {
  const config = getAdminSessionConfig()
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

  if (!Number.isFinite(payload?.exp) || payload.exp <= Date.now()) {
    return null
  }

  const profile = await getActiveAdminProfile()

  if (profile.source === 'db') {
    if (
      payload?.sub !== ADMIN_PROFILE_ID ||
      payload?.username !== profile.username ||
      payload?.ver !== profile.tokenVersion
    ) {
      return null
    }

    return {
      sub: profile.username,
      username: profile.username,
      exp: payload.exp,
      source: 'db',
    }
  }

  if (payload?.sub !== profile.username) {
    return null
  }

  return {
    sub: profile.username,
    username: profile.username,
    exp: payload.exp,
    source: profile.source,
  }
}

export async function getAdminProfile() {
  const profile = await getActiveAdminProfile()

  return {
    username: profile.username,
    source: profile.source,
  }
}

export async function updateAdminUsername(username) {
  const nextUsername = trimString(username)

  if (!nextUsername) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Admin username must not be empty'
    )
  }

  await ensureStoredAdminProfile()

  const { rows } = await pool.query(
    `
      UPDATE public.admin_auth
      SET
        username = $2,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
      RETURNING id, username, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, nextUsername]
  )

  return mapStoredAdminProfile(rows[0])
}

export async function resetAdminPassword() {
  let generatedPassword = ''

  for (let i = 0; i < GENERATED_PASSWORD_LENGTH; i += 1) {
    const index = crypto.randomInt(0, READABLE_PASSWORD_ALPHABET.length)
    generatedPassword += READABLE_PASSWORD_ALPHABET[index]
  }

  const passwordHash = await createPasswordHash(generatedPassword)

  await ensureStoredAdminProfile()

  const { rows } = await pool.query(
    `
      UPDATE public.admin_auth
      SET
        password_hash = $2,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
      RETURNING id, username, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, passwordHash]
  )

  return {
    generatedPassword,
    profile: mapStoredAdminProfile(rows[0]),
  }
}

export async function updateAdminPassword(currentPassword, nextPassword) {
  const current = trimString(currentPassword)
  const next = trimString(nextPassword)

  if (!current) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Current password must not be empty'
    )
  }

  if (!next) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'New password must not be empty'
    )
  }

  if (next.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      `New password must contain at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`
    )
  }

  const profile = await ensureStoredAdminProfile()
  const currentPasswordValid = await validatePassword(current, profile.passwordHash)

  if (!currentPasswordValid) {
    throw createAdminError('INVALID_ADMIN_PROFILE', 'Current password is incorrect')
  }

  const passwordHash = await createPasswordHash(next)

  const { rows } = await pool.query(
    `
      UPDATE public.admin_auth
      SET
        password_hash = $2,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
      RETURNING id, username, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, passwordHash]
  )

  return mapStoredAdminProfile(rows[0])
}

export function getBearerToken(req) {
  const header = req.headers.authorization

  if (typeof header !== 'string') {
    return ''
  }

  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match ? match[1].trim() : ''
}

export async function requireAdminAuth(req, res, next) {
  try {
    const session = await verifyAdminToken(getBearerToken(req))

    if (!session) {
      return res.status(401).json({ error: 'Admin authentication required' })
    }

    req.admin = session
    return next()
  } catch (err) {
    if (err?.code === 'ADMIN_AUTH_NOT_CONFIGURED') {
      return res.status(503).json({ error: err.message })
    }

    if (err?.code === 'ADMIN_AUTH_STORE_NOT_CONFIGURED') {
      return res.status(503).json({ error: err.message })
    }

    console.error('Failed to verify admin authentication', err)
    return res.status(500).json({ error: 'Failed to verify admin authentication' })
  }
}
