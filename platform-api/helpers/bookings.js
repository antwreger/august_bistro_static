import https from 'node:https'

const RESEND_API_URL = 'https://api.resend.com/emails'

const BOOKING_TYPE_LABELS = {
  middag: 'Middag / bordsbokning',
  'sprit-whiskey': 'Dryckesprovning - Whiskey',
  'sprit-rom': 'Dryckesprovning - Rom',
}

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

function requireField(payload, key, label) {
  const value = trimString(payload?.[key])

  if (!value) {
    const err = new Error(`Missing field: ${label}`)
    err.code = 'INVALID_BOOKING_REQUEST'
    throw err
  }

  return value
}

function normalizeEmail(email) {
  const value = requireField({ email }, 'email', 'email')

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    const err = new Error('Invalid email address')
    err.code = 'INVALID_BOOKING_REQUEST'
    throw err
  }

  return value
}

export function normalizeBookingRequest(payload) {
  const bookingType = trimString(payload?.booking_type) || 'middag'
  const subject =
    trimString(payload?.subject) || 'Bokningsforfragan fran webbplatsen'
  const specialNeeds = trimString(payload?.special_needs)
  const tastingTitle = trimString(payload?.tastingTitle)

  return {
    bookingType,
    bookingTypeLabel: BOOKING_TYPE_LABELS[bookingType] || bookingType,
    subject,
    name: requireField(payload, 'name', 'name'),
    email: normalizeEmail(payload?.email),
    date: requireField(payload, 'date', 'date'),
    time: requireField(payload, 'time', 'time'),
    guests: requireField(payload, 'guests', 'guests'),
    specialNeeds,
    tastingTitle,
  }
}

function buildBookingEmailText({ tenant, booking }) {
  const lines = [
    'Ny bokningsforfragan fran webbplatsen.',
    '',
    `Tenant: ${tenant}`,
    `Typ: ${booking.bookingTypeLabel}`,
    `Amne: ${booking.subject}`,
    `Namn: ${booking.name}`,
    `E-post: ${booking.email}`,
    `Datum: ${booking.date}`,
    `Tid: ${booking.time}`,
    `Antal personer: ${booking.guests}`,
  ]

  if (booking.tastingTitle) {
    lines.push(`Provning: ${booking.tastingTitle}`)
  }

  lines.push(
    `Sarskilda behov/allergier: ${booking.specialNeeds || 'Inga angivna'}`,
    `Skickad: ${new Date().toISOString()}`
  )

  return lines.join('\n')
}

function buildResendPayload({ tenant, booking, config }) {
  const from = config.fromName
    ? `${config.fromName} <${config.fromEmail}>`
    : config.fromEmail

  return {
    from,
    to: [config.to],
    replyTo: booking.email,
    subject: tenant ? `[${tenant}] ${booking.subject}` : booking.subject,
    text: buildBookingEmailText({ tenant, booking }),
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

export async function sendBookingNotification({ tenant, booking }) {
  const config = getMailConfig()
  const requestBody = JSON.stringify(
    buildResendPayload({ tenant, booking, config })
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
