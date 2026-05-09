import crypto from 'node:crypto'
import { promisify } from 'node:util'
import pool from '../db.js'

const DEFAULT_ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000
const DEFAULT_ADMIN_RESET_TOKEN_TTL_MS = 30 * 60 * 1000
const ADMIN_PROFILE_ID = 'primary'
const ADMIN_SESSION_COOKIE_NAME = 'august_admin_session'
const ADMIN_CSRF_HEADER = 'x-admin-csrf'
const PASSWORD_HASH_KEY_LENGTH = 64
const MIN_ADMIN_PASSWORD_LENGTH = 8
const GENERATED_PASSWORD_LENGTH = 18
const READABLE_PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const scryptAsync = promisify(crypto.scrypt)
const UNSAFE_METHODS = new Set(['DELETE', 'PATCH', 'POST', 'PUT'])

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

function getEnvMasterAdminCredentials() {
  const username = trimString(process.env.ADMIN_USER)
  const password = trimString(process.env.ADMIN_PASS)
  const adminEmail = validateOptionalAdminEmail(process.env.ADMIN_EMAIL)

  if (!username || !password) {
    const err = new Error('Master admin credentials are not configured')
    err.code = 'ADMIN_AUTH_NOT_CONFIGURED'
    throw err
  }

  return {
    username,
    password,
    adminEmail,
  }
}

function getTenantAdminBootstrapCredentials() {
  const username = trimString(process.env.TENANT_ADMIN_DEFAULT_USER)
  const password = trimString(process.env.TENANT_ADMIN_DEFAULT_PASS)
  const adminEmail = validateOptionalAdminEmail(
    process.env.TENANT_ADMIN_DEFAULT_EMAIL
  )

  if (!username || !password) {
    const err = new Error('Tenant admin bootstrap credentials are not configured')
    err.code = 'TENANT_ADMIN_BOOTSTRAP_NOT_CONFIGURED'
    throw err
  }

  return {
    username,
    password,
    adminEmail,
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

function getAdminResetTokenTtlMs() {
  return parseDurationMs(
    process.env.ADMIN_RESET_TOKEN_TTL_MS,
    DEFAULT_ADMIN_RESET_TOKEN_TTL_MS
  )
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest()
}

function hashResetToken(token) {
  return crypto.createHash('sha256').update(trimString(token)).digest('hex')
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

function createCsrfToken() {
  return crypto.randomBytes(32).toString('base64url')
}

function createAdminError(code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

function normalizeAdminEmail(email) {
  return trimString(email).toLowerCase()
}

function validateOptionalAdminEmail(email) {
  const normalizedEmail = normalizeAdminEmail(email)

  if (!normalizedEmail) {
    return null
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Admin email must be a valid email address'
    )
  }

  return normalizedEmail
}

function validateNewAdminPassword(password) {
  const next = trimString(password)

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

  return next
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
    adminEmail: row.admin_email || '',
    passwordHash: row.password_hash,
    tokenVersion: Number(row.token_version) || 0,
    source: 'db',
  }
}

async function loadStoredAdminProfile() {
  try {
    const { rows } = await pool.query(
      `
        SELECT id, username, admin_email, password_hash, token_version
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
    if (err?.code === '42703') {
      const { rows } = await pool.query(
        `
          SELECT id, username, NULL::text AS admin_email, password_hash, token_version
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
    }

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

async function createStoredAdminProfileFromTenantBootstrap() {
  const config = getTenantAdminBootstrapCredentials()
  const passwordHash = await createPasswordHash(config.password)
  const { rows } = await pool.query(
    `
      INSERT INTO public.admin_auth (id, username, admin_email, password_hash)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO NOTHING
      RETURNING id, username, admin_email, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, config.username, config.adminEmail, passwordHash]
  )

  if (rows[0]) {
    return mapStoredAdminProfile(rows[0])
  }

  const stored = await loadStoredAdminProfile()
  return stored.profile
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

  return createStoredAdminProfileFromTenantBootstrap()
}

function mapMasterAdminProfile(config) {
  return {
    id: 'master',
    username: config.username,
    adminEmail: config.adminEmail || '',
    tokenVersion: 0,
    source: 'env-master',
  }
}

export async function authenticateAdminCredentials(username, password) {
  const stored = await loadStoredAdminProfile()
  const inputUsername = trimString(username)
  const inputPassword = trimString(password)

  if (stored.profile) {
    const usernameValid = constantTimeEqual(
      inputUsername,
      stored.profile.username
    )
    const passwordValid = await validatePassword(
      inputPassword,
      stored.profile.passwordHash
    )

    if (usernameValid && passwordValid) {
      return stored.profile
    }
  } else if (stored.tableAvailable) {
    try {
      const tenantConfig = getTenantAdminBootstrapCredentials()
      const tenantUsernameValid = constantTimeEqual(
        inputUsername,
        tenantConfig.username
      )
      const tenantPasswordValid = constantTimeEqual(
        inputPassword,
        tenantConfig.password
      )

      if (tenantUsernameValid && tenantPasswordValid) {
        return createStoredAdminProfileFromTenantBootstrap()
      }
    } catch (err) {
      if (err?.code !== 'TENANT_ADMIN_BOOTSTRAP_NOT_CONFIGURED') {
        throw err
      }
    }
  }

  try {
    const masterConfig = getEnvMasterAdminCredentials()
    const masterUsernameValid = constantTimeEqual(
      inputUsername,
      masterConfig.username
    )
    const masterPasswordValid = constantTimeEqual(
      inputPassword,
      masterConfig.password
    )

    if (masterUsernameValid && masterPasswordValid) {
      return mapMasterAdminProfile(masterConfig)
    }
  } catch (err) {
    if (err?.code !== 'ADMIN_AUTH_NOT_CONFIGURED' || !stored.profile) {
      throw err
    }
  }

  return null
}

function createAdminToken(profile, csrfToken, expiresAt) {
  const config = getAdminSessionConfig()
  const payload =
    profile?.source === 'db'
      ? {
          acct: 'tenant',
          sub: ADMIN_PROFILE_ID,
          username: profile.username,
          ver: profile.tokenVersion,
          csrf: csrfToken,
          exp: expiresAt,
        }
      : {
          acct: 'master',
          sub: trimString(profile?.username),
          username: trimString(profile?.username),
          csrf: csrfToken,
          exp: expiresAt,
        }
  const encodedPayload = base64UrlEncode(JSON.stringify(payload))
  const signature = signPayload(encodedPayload, config.sessionSecret)

  return `${encodedPayload}.${signature}`
}

export function createAdminSession(profile) {
  const config = getAdminSessionConfig()
  const csrfToken = createCsrfToken()
  const expiresAt = Date.now() + config.sessionTtlMs

  return {
    token: createAdminToken(profile, csrfToken, expiresAt),
    csrfToken,
    expiresAt,
    maxAgeMs: config.sessionTtlMs,
  }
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

  if (typeof payload?.csrf !== 'string' || !payload.csrf.trim()) {
    return null
  }

  if (payload?.acct === 'tenant' || payload?.sub === ADMIN_PROFILE_ID) {
    const stored = await loadStoredAdminProfile()
    const profile = stored.profile

    if (!profile) {
      return null
    }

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
      csrfToken: payload.csrf,
      exp: payload.exp,
      source: 'db',
    }
  }

  let masterConfig

  try {
    masterConfig = getEnvMasterAdminCredentials()
  } catch (err) {
    if (err?.code === 'ADMIN_AUTH_NOT_CONFIGURED') {
      return null
    }

    throw err
  }

  if (
    payload?.sub !== masterConfig.username ||
    (payload?.username && payload.username !== masterConfig.username)
  ) {
    return null
  }

  return {
    sub: masterConfig.username,
    username: masterConfig.username,
    csrfToken: payload.csrf,
    exp: payload.exp,
    source: 'env-master',
  }
}

export async function getAdminProfile() {
  const profile = await ensureStoredAdminProfile()

  return {
    username: profile.username,
    adminEmail: profile.adminEmail || '',
    source: profile.source,
  }
}

export async function updateAdminUsername(username, adminEmail) {
  const nextUsername = trimString(username)
  const nextAdminEmail = validateOptionalAdminEmail(adminEmail)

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
        admin_email = $3,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
      RETURNING id, username, admin_email, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, nextUsername, nextAdminEmail]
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
      RETURNING id, username, admin_email, password_hash, token_version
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

  if (!current) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Current password must not be empty'
    )
  }

  const next = validateNewAdminPassword(nextPassword)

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
      RETURNING id, username, admin_email, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, passwordHash]
  )

  return mapStoredAdminProfile(rows[0])
}

export async function createAdminPasswordReset(email) {
  const normalizedEmail = normalizeAdminEmail(email)

  if (!normalizedEmail) {
    return null
  }

  let adminEmail = ''

  try {
    const { rows } = await pool.query(
      `
        SELECT btrim(admin_email) AS admin_email
        FROM public.admin_auth
        WHERE id = $1
          AND admin_email IS NOT NULL
          AND lower(btrim(admin_email)) = $2
        LIMIT 1
      `,
      [ADMIN_PROFILE_ID, normalizedEmail]
    )

    adminEmail = rows[0]?.admin_email || ''
  } catch (err) {
    if (isMissingAdminAuthTableError(err) || err?.code === '42703') {
      return null
    }

    throw err
  }

  if (!adminEmail) {
    return null
  }

  const token = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashResetToken(token)
  const ttlMs = getAdminResetTokenTtlMs()
  const expiresAt = new Date(Date.now() + ttlMs)
  const { rows } = await pool.query(
    `
      UPDATE public.admin_auth
      SET
        reset_token_hash = $2,
        reset_token_expires_at = $3,
        reset_token_used_at = NULL,
        updated_at = now()
      WHERE id = $1
      RETURNING btrim(admin_email) AS admin_email
    `,
    [ADMIN_PROFILE_ID, tokenHash, expiresAt]
  )

  if (!rows[0]?.admin_email) {
    return null
  }

  return {
    adminEmail: rows[0].admin_email,
    token,
    ttlMs,
  }
}

function createInvalidResetTokenError(message) {
  return createAdminError('INVALID_ADMIN_PASSWORD_RESET_TOKEN', message)
}

export async function confirmAdminPasswordReset(token, password) {
  const resetToken = trimString(token)

  if (!resetToken) {
    throw createInvalidResetTokenError(
      'Återställningslänken är ogiltig eller har gått ut.'
    )
  }

  const tokenHash = hashResetToken(resetToken)
  const { rows } = await pool.query(
    `
      SELECT
        id,
        username,
        admin_email,
        password_hash,
        token_version,
        reset_token_expires_at,
        reset_token_used_at
      FROM public.admin_auth
      WHERE id = $1
        AND reset_token_hash = $2
      LIMIT 1
    `,
    [ADMIN_PROFILE_ID, tokenHash]
  )
  const profile = rows[0]

  if (!profile) {
    throw createInvalidResetTokenError(
      'Återställningslänken är ogiltig eller har gått ut.'
    )
  }

  if (profile.reset_token_used_at) {
    throw createInvalidResetTokenError(
      'Återställningslänken har redan använts.'
    )
  }

  const expiresAt = profile.reset_token_expires_at
    ? new Date(profile.reset_token_expires_at)
    : null

  if (!expiresAt || expiresAt.getTime() <= Date.now()) {
    throw createInvalidResetTokenError('Återställningslänken har gått ut.')
  }

  const nextPassword = validateNewAdminPassword(password)
  const passwordHash = await createPasswordHash(nextPassword)
  const updated = await pool.query(
    `
      UPDATE public.admin_auth
      SET
        password_hash = $2,
        token_version = token_version + 1,
        reset_token_used_at = now(),
        updated_at = now()
      WHERE id = $1
        AND reset_token_hash = $3
        AND reset_token_used_at IS NULL
        AND reset_token_expires_at > now()
      RETURNING id, username, admin_email, password_hash, token_version
    `,
    [ADMIN_PROFILE_ID, passwordHash, tokenHash]
  )

  if (!updated.rows[0]) {
    throw createInvalidResetTokenError(
      'Återställningslänken är ogiltig eller har gått ut.'
    )
  }

  return mapStoredAdminProfile(updated.rows[0])
}

function getRequestHostname(req) {
  const hostHeader = req.headers.host

  if (typeof hostHeader === 'string' && hostHeader.trim()) {
    return hostHeader.split(':')[0].trim().toLowerCase()
  }

  return ''
}

function isLocalRequest(req) {
  return ['localhost', '127.0.0.1', '::1'].includes(getRequestHostname(req))
}

function shouldUseSecureCookie(req) {
  const forwardedProto = req.headers['x-forwarded-proto']

  if (typeof forwardedProto === 'string') {
    const proto = forwardedProto.split(',')[0].trim().toLowerCase()

    if (proto === 'https') {
      return true
    }
  }

  return Boolean(req.secure) || !isLocalRequest(req)
}

function buildSessionCookieOptions(req, maxAgeMs) {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  }
}

function parseCookies(req) {
  const header = req.headers.cookie

  if (typeof header !== 'string' || !header.trim()) {
    return {}
  }

  return header.split(';').reduce((cookies, part) => {
    const separatorIndex = part.indexOf('=')

    if (separatorIndex === -1) {
      return cookies
    }

    const name = part.slice(0, separatorIndex).trim()
    const value = part.slice(separatorIndex + 1).trim()

    if (name) {
      try {
        cookies[name] = decodeURIComponent(value)
      } catch {
        cookies[name] = value
      }
    }

    return cookies
  }, {})
}

export function getAdminSessionToken(req) {
  return parseCookies(req)[ADMIN_SESSION_COOKIE_NAME] || ''
}

export function setAdminSessionCookie(req, res, session) {
  res.cookie(
    ADMIN_SESSION_COOKIE_NAME,
    session.token,
    buildSessionCookieOptions(req, session.maxAgeMs)
  )
}

export function clearAdminSessionCookie(req, res) {
  res.clearCookie(ADMIN_SESSION_COOKIE_NAME, buildSessionCookieOptions(req, 0))
}

function getAdminCsrfHeader(req) {
  const header = req.headers[ADMIN_CSRF_HEADER]

  if (Array.isArray(header)) {
    return trimString(header[0])
  }

  return trimString(header)
}

function isUnsafeMethod(method) {
  return UNSAFE_METHODS.has(String(method || '').toUpperCase())
}

function isValidAdminCsrf(req, session) {
  const headerToken = getAdminCsrfHeader(req)
  const sessionToken = trimString(session?.csrfToken)

  return Boolean(headerToken && sessionToken && constantTimeEqual(headerToken, sessionToken))
}

export async function requireAdminAuth(req, res, next) {
  try {
    const session = await verifyAdminToken(getAdminSessionToken(req))

    if (!session) {
      clearAdminSessionCookie(req, res)
      return res.status(401).json({ error: 'Admin authentication required' })
    }

    if (isUnsafeMethod(req.method) && !isValidAdminCsrf(req, session)) {
      return res.status(403).json({ error: 'Admin CSRF token required' })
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

    if (err?.code === 'TENANT_ADMIN_BOOTSTRAP_NOT_CONFIGURED') {
      return res.status(503).json({ error: err.message })
    }

    console.error('Failed to verify admin authentication', err)
    return res.status(500).json({ error: 'Failed to verify admin authentication' })
  }
}
