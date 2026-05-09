export function parseCorsOrigins(value) {
  if (!value) {
    return []
  }

  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  if (origins.includes('*')) {
    throw new Error('CORS_ORIGINS must list exact origins and must not include *')
  }

  return origins
}
