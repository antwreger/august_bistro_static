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
const TENANT_ACCOUNT_TYPE = 'tenant'
const TEAM_ACCOUNT_TYPE = 'team'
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

function normalizeAccountType(accountType) {
  return trimString(accountType).toLowerCase() === TEAM_ACCOUNT_TYPE
    ? TEAM_ACCOUNT_TYPE
    : TENANT_ACCOUNT_TYPE
}

function validateTenantSlug(slug) {
  const normalizedSlug = trimString(slug).toLowerCase()

  if (!normalizedSlug) {
    throw createAdminError('INVALID_TENANT', 'Tenant slug must not be empty')
  }

  if (!/^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/.test(normalizedSlug)) {
    throw createAdminError(
      'INVALID_TENANT',
      'Tenant slug may contain lowercase letters, numbers, hyphens, and underscores'
    )
  }

  return normalizedSlug
}

function validateTenantName(name) {
  const nextName = trimString(name)

  if (!nextName) {
    throw createAdminError('INVALID_TENANT', 'Tenant name must not be empty')
  }

  return nextName
}

function isMissingAdminAuthTableError(err) {
  return err?.code === '42P01'
}

function isMissingAdminAuthColumnError(err) {
  return err?.code === '42703'
}

function mapStoredAdminProfile(row) {
  if (!row) {
    return null
  }

  const accountType =
    row.account_type === TEAM_ACCOUNT_TYPE ? TEAM_ACCOUNT_TYPE : TENANT_ACCOUNT_TYPE

  return {
    id: row.id,
    username: row.username,
    adminEmail: row.admin_email || '',
    passwordHash: row.password_hash,
    tokenVersion: Number(row.token_version) || 0,
    tenantId: accountType === TENANT_ACCOUNT_TYPE ? row.tenant_id || null : null,
    tenantSlug: accountType === TENANT_ACCOUNT_TYPE ? row.tenant_slug || '' : '',
    tenantName: accountType === TENANT_ACCOUNT_TYPE ? row.tenant_name || '' : '',
    accountType,
    isMasterAdmin: false,
    source: 'db',
  }
}

function mapTenantRow(row) {
  if (!row) {
    return null
  }

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
  }
}

async function queryAdminAuthRows(whereSql = '', params = []) {
  try {
    const { rows } = await pool.query(
      `
        SELECT
          aa.id,
          aa.username,
          aa.admin_email,
          aa.password_hash,
          aa.token_version,
          coalesce(nullif(aa.account_type, ''), 'tenant') AS account_type,
          aa.tenant_id::text AS tenant_id,
          t.slug AS tenant_slug,
          t.name AS tenant_name
        FROM public.admin_auth aa
        LEFT JOIN public.tenants t ON t.id = aa.tenant_id
        ${whereSql}
      `,
      params
    )

    return {
      tableAvailable: true,
      profiles: rows.map(mapStoredAdminProfile),
    }
  } catch (err) {
    if (isMissingAdminAuthColumnError(err)) {
      const { rows } = await pool.query(
        `
          SELECT
            aa.id,
            aa.username,
            NULL::text AS admin_email,
            aa.password_hash,
            aa.token_version,
            'tenant' AS account_type,
            NULL::text AS tenant_id,
            NULL::text AS tenant_slug,
            NULL::text AS tenant_name
          FROM public.admin_auth aa
          ${whereSql}
        `,
        params
      )

      return {
        tableAvailable: true,
        profiles: rows.map(mapStoredAdminProfile),
      }
    }

    if (isMissingAdminAuthTableError(err)) {
      return {
        tableAvailable: false,
        profiles: [],
      }
    }

    throw err
  }
}

async function loadStoredAdminProfileById(profileId) {
  const stored = await queryAdminAuthRows('WHERE aa.id = $1 LIMIT 1', [profileId])

  return {
    tableAvailable: stored.tableAvailable,
    profile: stored.profiles[0] || null,
  }
}

async function loadStoredAdminProfilesByUsername(username) {
  const stored = await queryAdminAuthRows(
    'WHERE aa.username = $1 ORDER BY aa.updated_at DESC, aa.id',
    [trimString(username)]
  )

  return {
    tableAvailable: stored.tableAvailable,
    profiles: stored.profiles,
  }
}

async function loadStoredAdminProfile() {
  return loadStoredAdminProfileById(ADMIN_PROFILE_ID)
}

async function isAdminAuthTableEmpty() {
  try {
    const { rows } = await pool.query(
      'SELECT count(*)::int AS count FROM public.admin_auth'
    )

    return {
      tableAvailable: true,
      empty: Number(rows[0]?.count) === 0,
    }
  } catch (err) {
    if (isMissingAdminAuthTableError(err)) {
      return {
        tableAvailable: false,
        empty: false,
      }
    }

    throw err
  }
}

async function loadOnlyTenant() {
  const { rows } = await pool.query(
    `
      SELECT id::text AS id, slug, name
      FROM public.tenants
      ORDER BY created_at, slug
      LIMIT 2
    `
  )

  return rows.length === 1 ? mapTenantRow(rows[0]) : null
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
  const tenant = await loadOnlyTenant()
  let rows

  try {
    const result = await pool.query(
      `
        INSERT INTO public.admin_auth (
          id,
          username,
          admin_email,
          password_hash,
          tenant_id
        )
        VALUES ($1, $2, $3, $4, $5::uuid)
        ON CONFLICT (id) DO NOTHING
        RETURNING id
      `,
      [
        ADMIN_PROFILE_ID,
        config.username,
        config.adminEmail,
        passwordHash,
        tenant?.id || null,
      ]
    )

    rows = result.rows
  } catch (err) {
    if (!isMissingAdminAuthColumnError(err)) {
      throw err
    }

    const result = await pool.query(
      `
        INSERT INTO public.admin_auth (id, username, admin_email, password_hash)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO NOTHING
        RETURNING id
      `,
      [ADMIN_PROFILE_ID, config.username, config.adminEmail, passwordHash]
    )

    rows = result.rows
  }

  if (rows[0]) {
    const stored = await loadStoredAdminProfile()
    return stored.profile
  }

  const stored = await loadStoredAdminProfile()
  return stored.profile
}

function mapMasterAdminProfile(config) {
  return {
    id: 'master',
    username: config.username,
    adminEmail: config.adminEmail || '',
    tokenVersion: 0,
    accountType: 'master',
    isMasterAdmin: true,
    source: 'env-master',
  }
}

export async function authenticateAdminCredentials(username, password) {
  const inputUsername = trimString(username)
  const inputPassword = trimString(password)
  const matchingStored = await loadStoredAdminProfilesByUsername(inputUsername)
  let hasStoredAdminProfile = false

  if (matchingStored.tableAvailable) {
    for (const profile of matchingStored.profiles) {
      hasStoredAdminProfile = true
      const usernameValid = constantTimeEqual(inputUsername, profile.username)
      const passwordValid = await validatePassword(
        inputPassword,
        profile.passwordHash
      )

      if (usernameValid && passwordValid) {
        return profile
      }
    }

    if (!hasStoredAdminProfile) {
      const authTable = await isAdminAuthTableEmpty()
      hasStoredAdminProfile = !authTable.empty

      if (authTable.tableAvailable && authTable.empty) {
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
    if (err?.code !== 'ADMIN_AUTH_NOT_CONFIGURED' || !hasStoredAdminProfile) {
      throw err
    }
  }

  return null
}

function createAdminToken(profile, csrfToken, expiresAt) {
  const config = getAdminSessionConfig()
  const accountType =
    profile?.accountType === TEAM_ACCOUNT_TYPE ? TEAM_ACCOUNT_TYPE : TENANT_ACCOUNT_TYPE
  const payload =
    profile?.source === 'db'
      ? {
          acct: accountType,
          sub: profile.id,
          tid: accountType === TENANT_ACCOUNT_TYPE ? profile.tenantId || null : null,
          tslug:
            accountType === TENANT_ACCOUNT_TYPE ? profile.tenantSlug || null : null,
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

  if (
    payload?.acct === TENANT_ACCOUNT_TYPE ||
    payload?.acct === TEAM_ACCOUNT_TYPE ||
    payload?.sub === ADMIN_PROFILE_ID
  ) {
    const profileId =
      typeof payload?.sub === 'string' && payload.sub.trim()
        ? payload.sub
        : ADMIN_PROFILE_ID
    const stored = await loadStoredAdminProfileById(profileId)
    const profile = stored.profile
    const payloadAccountType =
      payload?.acct === TEAM_ACCOUNT_TYPE ? TEAM_ACCOUNT_TYPE : TENANT_ACCOUNT_TYPE

    if (!profile) {
      return null
    }

    if (
      profile.accountType !== payloadAccountType ||
      payload?.username !== profile.username ||
      payload?.ver !== profile.tokenVersion
    ) {
      return null
    }

    const isTeamAccount = profile.accountType === TEAM_ACCOUNT_TYPE
    if (!isTeamAccount) {
      const { rows } = await pool.query('SELECT active FROM public.tenants WHERE id = $1', [profile.tenantId])
      if (!rows[0] || rows[0].active === false) return null
    }

    return {
      sub: profile.id,
      profileId: profile.id,
      username: profile.username,
      tenantId: profile.tenantId,
      tenantSlug: profile.tenantSlug,
      tenantName: profile.tenantName,
      csrfToken: payload.csrf,
      exp: payload.exp,
      accountType: profile.accountType,
      isMasterAdmin: isTeamAccount,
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
    accountType: 'master',
    isMasterAdmin: true,
    source: 'env-master',
  }
}

function createHiddenTemporaryPassword() {
  let password = ''

  for (let i = 0; i < GENERATED_PASSWORD_LENGTH; i += 1) {
    const index = crypto.randomInt(0, READABLE_PASSWORD_ALPHABET.length)
    password += READABLE_PASSWORD_ALPHABET[index]
  }

  return password
}

function assertTenantAdminSession(admin) {
  if (admin?.accountType !== 'tenant' || !admin?.profileId) {
    throw createAdminError(
      'TENANT_ADMIN_AUTH_REQUIRED',
      'Tenant admin account required'
    )
  }
}

async function loadAuthenticatedTenantProfile(admin) {
  assertTenantAdminSession(admin)

  const stored = await loadStoredAdminProfileById(admin.profileId)

  if (!stored.profile) {
    throw createAdminError(
      'TENANT_ADMIN_AUTH_REQUIRED',
      'Tenant admin account required'
    )
  }

  return stored.profile
}

async function assertAdminUsernameAvailable(username, currentProfileId) {
  const { rows } = await pool.query(
    `
      SELECT id
      FROM public.admin_auth
      WHERE username = $1
        AND id <> $2
      LIMIT 1
    `,
    [username, currentProfileId]
  )

  if (rows[0]) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Admin username is already in use'
    )
  }
}

export async function getAdminProfile(admin) {
  const profile = await loadAuthenticatedTenantProfile(admin)

  return {
    username: profile.username,
    adminEmail: profile.adminEmail || '',
    tenantId: profile.tenantId,
    tenantSlug: profile.tenantSlug,
    tenantName: profile.tenantName,
    source: profile.source,
  }
}

export async function updateAdminUsername(admin, username, adminEmail) {
  const nextUsername = trimString(username)
  const nextAdminEmail = validateOptionalAdminEmail(adminEmail)
  const profile = await loadAuthenticatedTenantProfile(admin)

  if (!nextUsername) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Admin username must not be empty'
    )
  }

  await assertAdminUsernameAvailable(nextUsername, profile.id)

  await pool.query(
    `
      UPDATE public.admin_auth
      SET
        username = $2,
        admin_email = $3,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
    `,
    [profile.id, nextUsername, nextAdminEmail]
  )

  const updated = await loadStoredAdminProfileById(profile.id)
  return updated.profile
}

export async function updateAdminPassword(admin, currentPassword, nextPassword) {
  const current = trimString(currentPassword)

  if (!current) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Current password must not be empty'
    )
  }

  const next = validateNewAdminPassword(nextPassword)

  const profile = await loadAuthenticatedTenantProfile(admin)
  const currentPasswordValid = await validatePassword(current, profile.passwordHash)

  if (!currentPasswordValid) {
    throw createAdminError('INVALID_ADMIN_PROFILE', 'Current password is incorrect')
  }

  const passwordHash = await createPasswordHash(next)

  await pool.query(
    `
      UPDATE public.admin_auth
      SET
        password_hash = $2,
        token_version = token_version + 1,
        updated_at = now()
      WHERE id = $1
    `,
    [profile.id, passwordHash]
  )

  const updated = await loadStoredAdminProfileById(profile.id)
  return updated.profile
}

export async function createAdminPasswordReset(
  email,
  accountType = TENANT_ACCOUNT_TYPE
) {
  const normalizedEmail = normalizeAdminEmail(email)
  const resetAccountType = normalizeAccountType(accountType)

  if (!normalizedEmail) {
    return null
  }

  let profileId = ''

  try {
    const { rows } = await pool.query(
      `
        SELECT id
        FROM public.admin_auth
        WHERE admin_email IS NOT NULL
          AND lower(btrim(admin_email)) = $1
          AND coalesce(nullif(account_type, ''), 'tenant') = $2
        ORDER BY updated_at DESC, id
        LIMIT 1
      `,
      [normalizedEmail, resetAccountType]
    )

    profileId = rows[0]?.id || ''
  } catch (err) {
    if (isMissingAdminAuthTableError(err)) {
      return null
    }

    if (isMissingAdminAuthColumnError(err)) {
      if (resetAccountType === TEAM_ACCOUNT_TYPE) {
        return null
      }

      const { rows } = await pool.query(
        `
          SELECT id
          FROM public.admin_auth
          WHERE admin_email IS NOT NULL
            AND lower(btrim(admin_email)) = $1
          ORDER BY updated_at DESC, id
          LIMIT 1
        `,
        [normalizedEmail]
      )

      profileId = rows[0]?.id || ''
    } else {
      throw err
    }
  }

  if (!profileId) {
    return null
  }

  return createPasswordResetForAdminProfileId(profileId)
}

async function createPasswordResetForAdminProfileId(profileId) {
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
        AND admin_email IS NOT NULL
        AND length(btrim(admin_email)) > 0
      RETURNING btrim(admin_email) AS admin_email
    `,
    [profileId, tokenHash, expiresAt]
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
        aa.id,
        aa.username,
        aa.admin_email,
        aa.password_hash,
        aa.token_version,
        aa.tenant_id::text AS tenant_id,
        t.slug AS tenant_slug,
        t.name AS tenant_name,
        aa.reset_token_expires_at,
        aa.reset_token_used_at
      FROM public.admin_auth aa
      LEFT JOIN public.tenants t ON t.id = aa.tenant_id
      WHERE aa.reset_token_hash = $1
      LIMIT 1
    `,
    [tokenHash]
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
      RETURNING id
    `,
    [profile.id, passwordHash, tokenHash]
  )

  if (!updated.rows[0]) {
    throw createInvalidResetTokenError(
      'Återställningslänken är ogiltig eller har gått ut.'
    )
  }

  const stored = await loadStoredAdminProfileById(profile.id)
  return stored.profile
}

function createTenantAdminProfileId(tenantId) {
  return `tenant:${tenantId}`
}

function mapTenantAdminSummary(row) {
  if (!row?.admin_id) {
    return null
  }

  return {
    id: row.admin_id,
    username: row.admin_username,
    adminEmail: row.admin_email || '',
    updatedAt: row.admin_updated_at || null,
  }
}

function mapTenantAdminManagementRow(row) {
  if (!row) {
    return null
  }

  return {
    id: row.tenant_id,
    slug: row.tenant_slug,
    name: row.tenant_name,
    active: row.tenant_active !== false,
    admin: mapTenantAdminSummary(row),
  }
}

function mapTeamUserRow(row) {
  if (!row) {
    return null
  }

  return {
    id: row.id,
    username: row.username,
    adminEmail: row.admin_email || '',
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  }
}

async function loadTenantWithAdminById(tenantId) {
  const { rows } = await pool.query(
    `
      SELECT
        t.id::text AS tenant_id,
        t.slug AS tenant_slug,
        t.name AS tenant_name,
        t.active AS tenant_active,
        aa.id AS admin_id,
        aa.username AS admin_username,
        aa.admin_email,
        aa.updated_at AS admin_updated_at
      FROM public.tenants t
      LEFT JOIN public.admin_auth aa ON aa.tenant_id = t.id
      WHERE t.id::text = $1
      LIMIT 1
    `,
    [trimString(tenantId)]
  )

  return mapTenantAdminManagementRow(rows[0])
}

async function loadAdminProfileForTenantId(tenantId) {
  const stored = await queryAdminAuthRows(
    'WHERE aa.tenant_id::text = $1 LIMIT 1',
    [trimString(tenantId)]
  )

  return stored.profiles[0] || null
}

export async function listTenantAdmins() {
  const { rows } = await pool.query(
    `
      SELECT
        t.id::text AS tenant_id,
        t.slug AS tenant_slug,
        t.name AS tenant_name,
        t.active AS tenant_active,
        aa.id AS admin_id,
        aa.username AS admin_username,
        aa.admin_email,
        aa.updated_at AS admin_updated_at
      FROM public.tenants t
      LEFT JOIN public.admin_auth aa ON aa.tenant_id = t.id
      ORDER BY t.slug
    `
  )

  return rows.map(mapTenantAdminManagementRow)
}

export async function createTenant(slug, name) {
  const nextSlug = validateTenantSlug(slug)
  const nextName = validateTenantName(name)

  try {
    const { rows } = await pool.query(
      `
        INSERT INTO public.tenants (slug, name, active)
        VALUES ($1, $2, true)
        RETURNING id::text AS id
      `,
      [nextSlug, nextName]
    )

    return getTenantAdmin(rows[0].id)
  } catch (err) {
    if (err?.code === '23505') {
      throw createAdminError('TENANT_SLUG_EXISTS', 'Tenant slug already exists')
    }

    throw err
  }
}

export async function getTenantAdmin(tenantId) {
  const tenant = await loadTenantWithAdminById(tenantId)

  if (!tenant) {
    throw createAdminError('TENANT_NOT_FOUND', 'Tenant not found')
  }

  return tenant
}

export async function updateTenant(tenantId, name, active) {
  const nextName = validateTenantName(name)

  if (typeof active !== 'boolean') {
    throw createAdminError('INVALID_TENANT', 'Tenant active status is required')
  }

  const { rows } = await pool.query(
    `
      UPDATE public.tenants
      SET
        name = $2,
        active = $3
      WHERE id::text = $1
      RETURNING id::text AS id
    `,
    [trimString(tenantId), nextName, active]
  )

  if (!rows[0]) {
    throw createAdminError('TENANT_NOT_FOUND', 'Tenant not found')
  }

  return getTenantAdmin(rows[0].id)
}

export async function saveTenantAdmin(tenantId, username, adminEmail) {
  const tenant = await getTenantAdmin(tenantId)
  const nextUsername = trimString(username)
  const nextAdminEmail = validateOptionalAdminEmail(adminEmail)

  if (!nextUsername) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Admin username must not be empty'
    )
  }

  const existingProfile = await loadAdminProfileForTenantId(tenant.id)
  const profileId = existingProfile?.id || createTenantAdminProfileId(tenant.id)

  await assertAdminUsernameAvailable(nextUsername, profileId)

  if (existingProfile) {
    await pool.query(
      `
        UPDATE public.admin_auth
        SET
          username = $2,
          admin_email = $3,
          token_version = token_version + 1,
          updated_at = now()
        WHERE id = $1
      `,
      [existingProfile.id, nextUsername, nextAdminEmail]
    )

    return {
      created: false,
      tenant: await getTenantAdmin(tenant.id),
    }
  }

  const passwordHash = await createPasswordHash(createHiddenTemporaryPassword())

  await pool.query(
    `
      INSERT INTO public.admin_auth (
        id,
        tenant_id,
        username,
        admin_email,
        password_hash
      )
      VALUES ($1, $2::uuid, $3, $4, $5)
    `,
    [profileId, tenant.id, nextUsername, nextAdminEmail, passwordHash]
  )

  const createdTenant = await getTenantAdmin(tenant.id)
  let reset = null

  if (createdTenant.admin?.adminEmail) {
    reset = await createTenantAdminPasswordReset(tenant.id)
  }

  return {
    created: true,
    reset,
    tenant: createdTenant,
  }
}

export async function createTenantAdminPasswordReset(tenantId) {
  const tenant = await getTenantAdmin(tenantId)

  if (!tenant.admin) {
    throw createAdminError('TENANT_ADMIN_NOT_FOUND', 'Tenant admin not found')
  }

  if (!tenant.admin.adminEmail) {
    throw createAdminError(
      'TENANT_ADMIN_EMAIL_REQUIRED',
      'Tenant admin email is required before a reset link can be sent'
    )
  }

  return createPasswordResetForAdminProfileId(tenant.admin.id)
}

export async function listTeamUsers() {
  const { rows } = await pool.query(
    `
      SELECT
        id,
        username,
        admin_email,
        created_at,
        updated_at
      FROM public.admin_auth
      WHERE account_type = $1
      ORDER BY username ASC, created_at ASC
    `,
    [TEAM_ACCOUNT_TYPE]
  )

  return rows.map(mapTeamUserRow)
}

export async function createTeamUser(username, adminEmail) {
  const nextUsername = trimString(username)
  const nextAdminEmail = validateOptionalAdminEmail(adminEmail)
  const profileId = `team:${crypto.randomUUID()}`

  if (!nextUsername) {
    throw createAdminError(
      'INVALID_ADMIN_PROFILE',
      'Team user username must not be empty'
    )
  }

  if (!nextAdminEmail) {
    throw createAdminError(
      'TEAM_USER_EMAIL_REQUIRED',
      'Team user email is required'
    )
  }

  await assertAdminUsernameAvailable(nextUsername, profileId)

  const passwordHash = await createPasswordHash(createHiddenTemporaryPassword())

  await pool.query(
    `
      INSERT INTO public.admin_auth (
        id,
        account_type,
        tenant_id,
        username,
        admin_email,
        password_hash
      )
      VALUES ($1, $2, NULL, $3, $4, $5)
    `,
    [profileId, TEAM_ACCOUNT_TYPE, nextUsername, nextAdminEmail, passwordHash]
  )

  const reset = await createPasswordResetForAdminProfileId(profileId)
  const { rows } = await pool.query(
    `
      SELECT
        id,
        username,
        admin_email,
        created_at,
        updated_at
      FROM public.admin_auth
      WHERE id = $1
      LIMIT 1
    `,
    [profileId]
  )

  return {
    reset,
    user: mapTeamUserRow(rows[0]),
  }
}

export async function deleteTeamUser(profileId) {
  const { rows } = await pool.query(
    `
      DELETE FROM public.admin_auth
      WHERE id = $1
        AND account_type = $2
      RETURNING
        id,
        username,
        admin_email,
        created_at,
        updated_at
    `,
    [trimString(profileId), TEAM_ACCOUNT_TYPE]
  )

  if (!rows[0]) {
    throw createAdminError('TEAM_USER_NOT_FOUND', 'Team user not found')
  }

  return mapTeamUserRow(rows[0])
}

export function isMasterAdminSession(admin) {
  return (
    admin?.accountType === 'master' ||
    admin?.accountType === TEAM_ACCOUNT_TYPE ||
    admin?.isMasterAdmin === true
  )
}

export function requireMasterAdminAuth(req, res, next) {
  return requireAdminAuth(req, res, () => {
    if (!isMasterAdminSession(req.admin)) {
      return res.status(403).json({ error: 'Master admin required' })
    }

    return next()
  })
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
  const secureCookie = shouldUseSecureCookie(req)

  return {
    httpOnly: true,
    secure: secureCookie,
    sameSite: secureCookie ? 'none' : 'lax',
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
