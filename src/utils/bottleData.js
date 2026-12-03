// Pure mapping shared by the existing CMS and the static catalogue.
export function apiItemToBottleUi(row) {
  const meta = row.metadata || {}

  // Accept either Swedish keys (ålder) or ascii keys (alder) just in case
  const alder = meta['ålder'] ?? meta.alder ?? ''
  const rokighet = meta['rökighet'] ?? meta.rokighet ?? ''
  const importor = meta['importör'] ?? meta.importor ?? ''
  const priceRaw = row.price_text ?? meta.pris ?? 0
  const parsedPrice = Number(priceRaw)

  return {
    id: row.id,
    revision: row.revision,
    isActive: row.is_active !== false,
    namn: row.name ?? meta.namn ?? '',
    ålder: String(alder),
    procent: String(meta.procent ?? ''),
    fat: String(meta.fat ?? ''),
    rökighet: String(rokighet),
    destilleri: String(meta.destilleri ?? ''),
    serie: String(meta.serie ?? ''),
    flaska: String(meta.flaska ?? ''),
    lagerantal: meta.lagerantal ?? '',
    region: String(meta.region ?? ''),
    land: String(meta.land ?? ''),
    stil: String(meta.stil ?? ''),
    importör: String(importor),
    buteljerad: String(meta.buteljerad ?? ''),
    buteljerare: String(meta.buteljerare ?? ''),
    fritext: String(meta.fritext ?? ''),
    pris: Number.isFinite(parsedPrice) ? parsedPrice : 0,
  }
}

export function bottleUiToApiItem(item, category, sortOrder) {
  const priceRaw =
    item?.pris !== undefined && item?.pris !== null && item?.pris !== ''
      ? item.pris
      : ''

  const metadata = {
    namn: item?.namn || '',
    alder: item?.ålder || item?.alder || '',
    procent: item?.procent || '',
    fat: item?.fat || '',
    rokighet: item?.rökighet || item?.rokighet || '',
    destilleri: item?.destilleri || '',
    serie: item?.serie || '',
    flaska: item?.flaska || '',
    lagerantal: item?.lagerantal ?? '',
    region: item?.region || '',
    land: item?.land || '',
    stil: item?.stil || '',
    importor: item?.importör || item?.importor || '',
    buteljerad: item?.buteljerad || '',
    buteljerare: item?.buteljerare || '',
    fritext: item?.fritext || '',
    pris: priceRaw.toString(),
  }

  return {
    category,
    name: item?.namn || '',
    description: item?.fritext || '',
    price_text: priceRaw.toString(),
    is_active: item?.isActive !== false,
    sort_order: sortOrder,
    metadata,
  }
}

export function compareBottleNames(left, right) {
  return (left?.namn || '').localeCompare(right?.namn || '', 'sv-SE', {
    sensitivity: 'base',
    numeric: true,
  })
}


export function groupBottles(rows) {
  const whiskey = []
  const rums = []

  for (const raw of rows) {
    const item = apiItemToBottleUi(raw)
    const c = (raw.category || raw.category_slug || '')
      .toString()
      .trim()
      .toLowerCase()

    if (c === 'whiskey' || c === 'whisky') {
      whiskey.push(item)
    } else if (c === 'rum' || c === 'rom' || c === 'rums') {
      rums.push(item)
    }
  }

  return {
    whiskey: whiskey.sort(compareBottleNames),
    rums: rums.sort(compareBottleNames),
  }
}
