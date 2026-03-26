export function parseCorsOrigins(value) {
  if (!value) {
    return true
  }

  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}
