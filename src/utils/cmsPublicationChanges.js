const collectionPaths = new Set(['content/menu.json', 'content/news.json', 'content/tastings.json'])

function countItemChanges(before, after) {
  const previous = new Map(before.map(item => [String(item.id), item]))
  let changed = 0

  for (const item of after) {
    const id = String(item.id)
    const old = previous.get(id)
    if (!old || [...new Set([...Object.keys(old), ...Object.keys(item)])].some(key =>
      JSON.stringify(old[key]) !== JSON.stringify(item[key])
    )) changed += 1
    previous.delete(id)
  }

  return changed + previous.size
}

function menuRecords(menu) {
  return (menu?.sections ?? []).flatMap(({ items, ...section }) => [
    section, ...items.map(item => ({ ...item, sectionId: section.id })),
  ])
}

export async function countPublicationChanges(changedPaths, readVersions) {
  const counts = await Promise.all(changedPaths.map(async path => {
    if (!collectionPaths.has(path)) return 1
    const [before, after] = await readVersions(path)
    const changed = path === 'content/menu.json'
      ? countItemChanges(menuRecords(before), menuRecords(after))
      : countItemChanges(before?.items ?? [], after?.items ?? [])
    // Keep a document-level count for changes such as a reorder.
    return Math.max(1, changed)
  }))
  return counts.reduce((total, count) => total + count, 0)
}
