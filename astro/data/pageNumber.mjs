// Page number for the [...page] routes, or null when the address does not exist.
export function pageNumber(param, pages) {
  if (param === undefined) return 1
  const page = Number(/^sida\/([1-9]\d*)$/.exec(param)?.[1])
  return page >= 2 && page <= pages ? page : null
}
