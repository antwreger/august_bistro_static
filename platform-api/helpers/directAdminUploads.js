import crypto from 'node:crypto'

export const DIRECTADMIN_IMAGE_CONTENT_TYPES = [
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]

const IMAGE_EXTENSIONS_BY_TYPE = new Map([
  ['image/avif', 'avif'],
  ['image/gif', 'gif'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

const DEFAULT_UPLOAD_TIMEOUT_MS = 15000

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function createUploadError(code, message, extra = {}) {
  const err = new Error(message)
  err.code = code
  Object.assign(err, extra)
  return err
}

function readPositiveInteger(value, fallback) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function normalizeBaseUrl(value, envName) {
  const rawValue = trimString(value)

  try {
    return new URL(rawValue).toString().replace(/\/$/, '')
  } catch {
    throw createUploadError(
      'DIRECTADMIN_UPLOAD_NOT_CONFIGURED',
      `${envName} must be a valid absolute URL`
    )
  }
}

function normalizeRootDir(value) {
  return trimString(value)
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
}

function joinDir(...segments) {
  return segments
    .map((segment) => trimString(segment).replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}

function getDirectAdminUploadConfig() {
  const apiUrl = normalizeBaseUrl(
    process.env.DIRECTADMIN_API_URL,
    'DIRECTADMIN_API_URL'
  )
  const username = trimString(process.env.DIRECTADMIN_USERNAME)
  const loginKey = trimString(process.env.DIRECTADMIN_LOGIN_KEY)
  const rootDir = normalizeRootDir(process.env.DIRECTADMIN_UPLOAD_ROOT_DIR)
  const publicBaseUrl = normalizeBaseUrl(
    process.env.DIRECTADMIN_PUBLIC_BASE_URL,
    'DIRECTADMIN_PUBLIC_BASE_URL'
  )
  const timeoutMs = readPositiveInteger(
    process.env.DIRECTADMIN_UPLOAD_TIMEOUT_MS,
    DEFAULT_UPLOAD_TIMEOUT_MS
  )

  if (!username || !loginKey || !rootDir) {
    throw createUploadError(
      'DIRECTADMIN_UPLOAD_NOT_CONFIGURED',
      'DirectAdmin image upload storage is not configured'
    )
  }

  return {
    apiUrl,
    username,
    loginKey,
    rootDir,
    publicBaseUrl,
    timeoutMs,
  }
}

function getImageExtension(contentType) {
  return IMAGE_EXTENSIONS_BY_TYPE.get(contentType) || ''
}

function buildPublicImageUrl(publicBaseUrl, tenantId, scope, filename) {
  const baseUrl = publicBaseUrl.endsWith('/')
    ? publicBaseUrl
    : `${publicBaseUrl}/`
  const path = [
    encodeURIComponent(tenantId),
    encodeURIComponent(scope),
    encodeURIComponent(filename),
  ].join('/')

  return new URL(path, baseUrl).toString()
}

function buildDirectAdminAuthHeader(config) {
  return Buffer.from(
    `${config.username}:${config.loginKey}`,
    'utf8'
  ).toString('base64')
}

async function readDirectAdminError(response) {
  const responseText = await response.text()

  if (!responseText) {
    return ''
  }

  try {
    const parsed = JSON.parse(responseText)
    return parsed?.message || parsed?.reason || parsed?.type || responseText
  } catch {
    return responseText
  }
}

async function createDirectAdminDirectory({ config, authHeader, targetDir }) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs)

  try {
    const response = await fetch(
      `${config.apiUrl}/api/filemanager-actions/mkdir`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path: targetDir }),
        signal: controller.signal,
      }
    )

    if (response.status !== 204) {
      const details = await readDirectAdminError(response)
      throw createUploadError(
        'DIRECTADMIN_UPLOAD_FAILED',
        details ||
          `DirectAdmin directory creation failed with status ${response.status}`,
        { status: response.status }
      )
    }
  } catch (err) {
    if (err?.code) {
      throw err
    }

    if (err?.name === 'AbortError') {
      throw createUploadError(
        'DIRECTADMIN_UPLOAD_FAILED',
        'DirectAdmin directory creation timed out'
      )
    }

    throw createUploadError(
      'DIRECTADMIN_UPLOAD_FAILED',
      err?.message || 'DirectAdmin directory creation failed'
    )
  } finally {
    clearTimeout(timeout)
  }
}

export async function uploadDirectAdminImage({
  tenantId,
  scope,
  buffer,
  contentType,
}) {
  const normalizedContentType = trimString(contentType).split(';')[0].toLowerCase()
  const extension = getImageExtension(normalizedContentType)

  if (!extension || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createUploadError(
      'INVALID_IMAGE_UPLOAD_REQUEST',
      'Request must contain a supported image body'
    )
  }

  const config = getDirectAdminUploadConfig()
  const filename = `${scope}-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${extension}`
  const targetDir = joinDir(config.rootDir, tenantId, scope)
  const publicUrl = buildPublicImageUrl(
    config.publicBaseUrl,
    tenantId,
    scope,
    filename
  )
  const authHeader = buildDirectAdminAuthHeader(config)
  const formData = new FormData()
  const uploadBlob = new Blob([buffer], { type: normalizedContentType })

  formData.set('dir', targetDir)
  formData.set('name', filename)
  formData.set('overwrite', 'false')
  formData.set('file', uploadBlob, filename)

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs)

  try {
    await createDirectAdminDirectory({ config, authHeader, targetDir })

    const response = await fetch(
      `${config.apiUrl}/api/filemanager-actions/upload`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
        },
        body: formData,
        signal: controller.signal,
      }
    )

    if (response.status !== 204) {
      const details = await readDirectAdminError(response)
      throw createUploadError(
        'DIRECTADMIN_UPLOAD_FAILED',
        details || `DirectAdmin upload failed with status ${response.status}`,
        { status: response.status }
      )
    }
  } catch (err) {
    if (err?.code) {
      throw err
    }

    if (err?.name === 'AbortError') {
      throw createUploadError(
        'DIRECTADMIN_UPLOAD_FAILED',
        'DirectAdmin upload timed out'
      )
    }

    throw createUploadError(
      'DIRECTADMIN_UPLOAD_FAILED',
      err?.message || 'DirectAdmin upload failed'
    )
  } finally {
    clearTimeout(timeout)
  }

  return {
    url: publicUrl,
    dir: targetDir,
    filename,
    mimeType: normalizedContentType,
    byteSize: buffer.length,
  }
}
