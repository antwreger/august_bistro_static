import nodemailer from 'nodemailer'

const BOOKING_TYPE_LABELS = {
  middag: 'Middag / bordsbokning',
  'sprit-whiskey': 'Dryckesprovning - Whiskey',
  'sprit-rom': 'Dryckesprovning - Rom',
}

let cachedTransporter = null
let cachedTransportKey = null

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function parseBoolean(value) {
  if (typeof value !== 'string') {
    return undefined
  }

  const normalized = value.trim().toLowerCase()
  if (normalized === 'true') {
    return true
  }
  if (normalized === 'false') {
    return false
  }

  return undefined
}

function parseDurationMs(value, fallback) {
  const parsed = Number(value)

  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback
  }

  return parsed
}

function getMailConfig() {
  const host = trimString(process.env.SMTP_HOST)
  const port = Number(process.env.SMTP_PORT || 587)
  const secure = parseBoolean(process.env.SMTP_SECURE) ?? port === 465
  const user = trimString(process.env.SMTP_USER)
  const pass = trimString(process.env.SMTP_PASS)
  const from =
    trimString(process.env.BOOKING_FROM_EMAIL) ||
    trimString(process.env.SMTP_FROM_EMAIL) ||
    user
  const to = trimString(process.env.BOOKING_ADMIN_EMAIL)
  const connectionTimeout = parseDurationMs(
    process.env.SMTP_CONNECTION_TIMEOUT_MS,
    10000
  )
  const greetingTimeout = parseDurationMs(
    process.env.SMTP_GREETING_TIMEOUT_MS,
    10000
  )
  const socketTimeout = parseDurationMs(
    process.env.SMTP_SOCKET_TIMEOUT_MS,
    15000
  )

  if (!host || !Number.isFinite(port) || !from || !to) {
    const err = new Error('Booking email is not configured')
    err.code = 'BOOKING_EMAIL_NOT_CONFIGURED'
    throw err
  }

  return {
    host,
    port,
    secure,
    from,
    to,
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout,
    greetingTimeout,
    socketTimeout,
  }
}

function getTransporter() {
  const config = getMailConfig()
  const transportKey = JSON.stringify(config)

  if (cachedTransporter && cachedTransportKey === transportKey) {
    return { transporter: cachedTransporter, config }
  }

  cachedTransporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
    connectionTimeout: config.connectionTimeout,
    greetingTimeout: config.greetingTimeout,
    socketTimeout: config.socketTimeout,
  })
  cachedTransportKey = transportKey

  return { transporter: cachedTransporter, config }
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

export async function sendBookingNotification({ tenant, booking }) {
  const { transporter, config } = getTransporter()
  const subjectPrefix = tenant ? `[${tenant}] ` : ''

  return transporter.sendMail({
    from: config.from,
    to: config.to,
    replyTo: booking.email,
    subject: `${subjectPrefix}${booking.subject}`,
    text: buildBookingEmailText({ tenant, booking }),
  })
}
