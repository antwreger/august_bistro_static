import https from 'node:https'

const RESEND_API_URL = 'https://api.resend.com/emails'

const BOOKING_TYPE_LABELS = {
  middag: 'Middag / bordsbokning',
  dryckesprovning: 'Dryckesprovning',
  'sprit-whiskey': 'Dryckesprovning',
  'sprit-rom': 'Dryckesprovning',
}
const SWEDISH_LOCALE = 'sv-SE'
const STOCKHOLM_TIME_ZONE = 'Europe/Stockholm'

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function parseDurationMs(value, fallback) {
  const parsed = Number(value)

  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback
  }

  return parsed
}

function getMailConfig() {
  const apiKey = trimString(process.env.RESEND_API_KEY)
  const fromEmail = trimString(process.env.BOOKING_FROM_EMAIL)
  const fromName = trimString(process.env.BOOKING_FROM_NAME) || 'August Bistro'
  const to = trimString(process.env.BOOKING_ADMIN_EMAIL)
  const requestTimeoutMs = parseDurationMs(
    process.env.RESEND_REQUEST_TIMEOUT_MS,
    10000
  )

  if (!apiKey || !fromEmail || !to) {
    const err = new Error('Booking email is not configured')
    err.code = 'BOOKING_EMAIL_NOT_CONFIGURED'
    throw err
  }

  return {
    apiKey,
    fromEmail,
    fromName,
    to,
    requestTimeoutMs,
  }
}

function getAdminResetMailConfig(context = 'tenant') {
  const apiKey = trimString(process.env.RESEND_API_KEY)
  const isTeamContext = context === 'team'
  const fromEmail = isTeamContext
    ? trimString(process.env.PLATFORM_FROM_EMAIL) ||
      trimString(process.env.AUTH_FROM_EMAIL) ||
      trimString(process.env.BOOKING_FROM_EMAIL)
    : trimString(process.env.AUTH_FROM_EMAIL) ||
      trimString(process.env.BOOKING_FROM_EMAIL)
  const fromName = isTeamContext
    ? trimString(process.env.PLATFORM_FROM_NAME) || 'A3B Platform'
    : ''
  const resetLinkBaseUrl = isTeamContext
    ? trimString(process.env.PLATFORM_ADMIN_RESET_LINK_BASE_URL) ||
      trimString(process.env.ADMIN_RESET_LINK_BASE_URL)
    : trimString(process.env.ADMIN_RESET_LINK_BASE_URL)
  const requestTimeoutMs = parseDurationMs(
    process.env.RESEND_REQUEST_TIMEOUT_MS,
    10000
  )

  if (!apiKey || !fromEmail || !resetLinkBaseUrl) {
    const err = new Error('Admin password reset email is not configured')
    err.code = 'ADMIN_RESET_EMAIL_NOT_CONFIGURED'
    throw err
  }

  return {
    apiKey,
    fromEmail,
    fromName,
    resetLinkBaseUrl,
    requestTimeoutMs,
    context: isTeamContext ? 'team' : 'tenant',
  }
}

function requireField(payload, key, label) {
  const value = trimString(payload?.[key])

  if (!value) {
    const err = new Error(`Fältet "${label}" måste fyllas i.`)
    err.code = 'INVALID_BOOKING_REQUEST'
    throw err
  }

  return value
}

function normalizeEmail(email) {
  const value = requireField({ email }, 'email', 'e-post')

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    const err = new Error('Ange en giltig e-postadress.')
    err.code = 'INVALID_BOOKING_REQUEST'
    throw err
  }

  return value
}

export function normalizeBookingRequest(payload) {
  const bookingType = trimString(payload?.booking_type) || 'middag'
  const invalid = message => { const error = new Error(message); error.code = 'INVALID_BOOKING_REQUEST'; throw error }
  if (!Object.hasOwn(BOOKING_TYPE_LABELS, bookingType)) invalid('Välj en giltig bokningstyp.')
  const date = requireField(payload, 'date', 'datum')
  const time = requireField(payload, 'time', 'tid')
  const guests = requireField(payload, 'guests', 'antal personer')
  const parsed = new Date(`${date}T12:00:00Z`)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date())
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < today) invalid('Välj ett giltigt datum från och med idag.')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) invalid('Ange en giltig tid (HH:MM).')
  if (!/^\d+$/.test(guests) || Number(guests) < 1 || Number(guests) > 100) invalid('Ange mellan 1 och 100 personer. Kontakta oss för större sällskap.')
  const specialNeeds = trimString(payload?.special_needs)
  const tastingTitle = trimString(payload?.tastingTitle)

  return {
    bookingType,
    bookingTypeLabel: BOOKING_TYPE_LABELS[bookingType] || bookingType,
    name: requireField(payload, 'name', 'namn'),
    email: normalizeEmail(payload?.email),
    date,
    time,
    guests,
    specialNeeds,
    tastingTitle,
  }
}

function formatBookingDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (!match) {
    return value
  }

  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))

  return new Intl.DateTimeFormat(SWEDISH_LOCALE, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function formatBookingTime(value) {
  return value.replace('.', ':')
}

function formatSentAt(date = new Date()) {
  return new Intl.DateTimeFormat(SWEDISH_LOCALE, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: STOCKHOLM_TIME_ZONE,
  }).format(date)
}

function buildBookingAdminSubject(booking) {
  const parts = ['Ny bokningsförfrågan', booking.bookingTypeLabel]

  if (booking.tastingTitle) {
    parts.push(booking.tastingTitle)
  }

  return parts.join(' – ')
}

function buildBookingEmailText({ booking }) {
  const lines = [
    'Ny bokningsförfrågan från webbplatsen.',
    '',
    `Typ: ${booking.bookingTypeLabel}`,
    `Namn: ${booking.name}`,
    `E-post: ${booking.email}`,
    `Datum: ${formatBookingDate(booking.date)}`,
    `Tid: ${formatBookingTime(booking.time)}`,
    `Antal personer: ${booking.guests}`,
  ]

  if (booking.tastingTitle) {
    lines.push(`Provning: ${booking.tastingTitle}`)
  }

  lines.push(
    `Särskilda behov/allergier: ${booking.specialNeeds || 'Inga angivna'}`,
    `Skickad: ${formatSentAt()}`
  )

  return lines.join('\n')
}

function buildResendPayload({ booking, config }) {
  const from = config.fromName
    ? `${config.fromName} <${config.fromEmail}>`
    : config.fromEmail

  return {
    from,
    to: [config.to],
    reply_to: [booking.email],
    subject: buildBookingAdminSubject(booking),
    text: buildBookingEmailText({ booking }),
  }
}

function formatDurationMinutes(durationMs) {
  return Math.max(1, Math.ceil(Number(durationMs || 0) / 60000))
}

function buildAdminPasswordResetUrl(token, resetLinkBaseUrl) {
  let resetUrl

  try {
    resetUrl = new URL(resetLinkBaseUrl)
  } catch {
    const err = new Error('Admin password reset URL is not configured')
    err.code = 'ADMIN_RESET_EMAIL_NOT_CONFIGURED'
    throw err
  }

  resetUrl.searchParams.set('token', token)
  return resetUrl.toString()
}

function buildAdminPasswordResetEmailText({ resetUrl, ttlMs }) {
  const expiresInMinutes = formatDurationMinutes(ttlMs)

  return [
    'En återställning av lösenordet för August Bistro admin har begärts.',
    '',
    `Öppna länken för att välja ett nytt lösenord: ${resetUrl}`,
    '',
    'Länken kan bara användas en gång.',
    `Länken går ut om ${expiresInMinutes} minuter.`,
    '',
    'Om du inte begärde återställningen kan du ignorera det här mejlet.',
  ].join('\n')
}

function buildTeamPasswordResetEmailText({ resetUrl, ttlMs }) {
  const expiresInMinutes = formatDurationMinutes(ttlMs)

  return [
    'An A3B dashboard account has been created for you.',
    '',
    `Open this link to set up your password: ${resetUrl}`,
    '',
    'The link can only be used once.',
    `The link expires in ${expiresInMinutes} minutes.`,
    '',
    'If you did not expect this account, you can ignore this email.',
  ].join('\n')
}

function buildAdminPasswordResetPayload({ adminEmail, token, ttlMs, config }) {
  const resetUrl = buildAdminPasswordResetUrl(token, config.resetLinkBaseUrl)
  const isTeamContext = config.context === 'team'
  const from = config.fromName
    ? `${config.fromName} <${config.fromEmail}>`
    : config.fromEmail

  return {
    from,
    to: [adminEmail],
    subject: isTeamContext
      ? 'Set up your A3B dashboard password'
      : 'Återställ lösenord för August Bistro admin',
    text: isTeamContext
      ? buildTeamPasswordResetEmailText({ resetUrl, ttlMs })
      : buildAdminPasswordResetEmailText({ resetUrl, ttlMs }),
  }
}

function parseJsonBody(raw) {
  if (!raw) {
    return null
  }

  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function postJson(url, body, { apiKey, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        timeout: timeoutMs,
      },
      (response) => {
        let raw = ''

        response.setEncoding('utf8')
        response.on('data', (chunk) => {
          raw += chunk
        })
        response.on('end', () => {
          resolve({
            statusCode: response.statusCode || 0,
            body: raw,
          })
        })
      }
    )

    request.on('timeout', () => {
      const timeoutError = new Error('Resend API request timed out')
      timeoutError.code = 'BOOKING_EMAIL_SEND_FAILED'
      request.destroy(timeoutError)
    })

    request.on('error', (err) => {
      reject(err)
    })

    request.write(body)
    request.end()
  })
}

export async function sendBookingNotification({ booking }) {
  const config = getMailConfig()
  const requestBody = JSON.stringify(buildResendPayload({ booking, config }))

  try {
    const response = await postJson(RESEND_API_URL, requestBody, {
      apiKey: config.apiKey,
      timeoutMs: config.requestTimeoutMs,
    })

    const payload = parseJsonBody(response.body)

    if (response.statusCode < 200 || response.statusCode >= 300) {
      const err = new Error(
        payload?.message ||
          payload?.code ||
          'Resend API request failed to send booking notification'
      )
      err.code = 'BOOKING_EMAIL_SEND_FAILED'
      err.responseCode = response.statusCode
      err.response = payload
      throw err
    }

    return payload
  } catch (err) {
    if (!err?.code) {
      err.code = 'BOOKING_EMAIL_SEND_FAILED'
    }

    throw err
  }
}

export async function sendAdminPasswordResetEmail({
  adminEmail,
  token,
  ttlMs,
  context = 'tenant',
}) {
  const config = getAdminResetMailConfig(context)
  const requestBody = JSON.stringify(
    buildAdminPasswordResetPayload({ adminEmail, token, ttlMs, config })
  )

  try {
    const response = await postJson(RESEND_API_URL, requestBody, {
      apiKey: config.apiKey,
      timeoutMs: config.requestTimeoutMs,
    })

    const payload = parseJsonBody(response.body)

    if (response.statusCode < 200 || response.statusCode >= 300) {
      const err = new Error(
        payload?.message ||
          payload?.code ||
          'Resend API request failed to send admin password reset'
      )
      err.code = 'ADMIN_RESET_EMAIL_SEND_FAILED'
      err.responseCode = response.statusCode
      err.response = payload
      throw err
    }

    return payload
  } catch (err) {
    if (!err?.code) {
      err.code = 'ADMIN_RESET_EMAIL_SEND_FAILED'
    }

    throw err
  }
}
