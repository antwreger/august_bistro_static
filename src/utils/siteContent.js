export const DEFAULT_CONTACT = { street: 'Västra Gatan 62', postalCode: '442 31', city: 'Kungälv', telephone: '+46706730442', phoneDisplay: '0706-730 442', email: 'info@augustbistro.se' }
const text = (value, required = false) => {
  if (typeof value !== 'string' || value.length > 2000 || (required && !value.trim())) throw new Error('Kontrollera innehållets textfält.')
  return value
}
export function validateSiteDocument(key, value, { allowEmpty = false } = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Ogiltigt innehåll.')
  if (key === 'menu') {
    if (!Array.isArray(value.sections) || (!allowEmpty && !value.sections.length)) throw new Error('Matmenyn måste innehålla sektioner.')
    const ids = new Set()
    const identity = item => {
      if (item.id == null) return {}
      if (typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(item.id) || ids.has(item.id)) throw new Error('Menyns ID:n måste vara unika.')
      ids.add(item.id); return { id: item.id }
    }
    const sections = value.sections.map(section => {
      if (!section || !Array.isArray(section.items)) throw new Error('Ogiltig menysektion.')
      return { ...identity(section), title: text(section.title, true), items: section.items.map(item => {
        if (!item || (item.addons != null && !Array.isArray(item.addons))) throw new Error('Ogiltig maträtt.')
        return { ...identity(item), name: text(item.name, true), price: text(item.price ?? ''), ...(item.ingredients != null ? { ingredients: text(item.ingredients) } : {}), ...(item.addons ? { addons: item.addons.map(addon => text(addon)) } : {}) }
      }) }
    })
    if (!allowEmpty && !sections.some(section => section.items.length)) throw new Error('Den sista maträtten får inte tas bort.')
    return { sections }
  }
  if (key === 'hours') {
    const lines = [text(value.line1 ?? ''), text(value.line2 ?? ''), text(value.line3 ?? '')]
    if (!Array.isArray(value.extraLines ?? [])) throw new Error('Ogiltiga extrarader.')
    const extraLines = (value.extraLines || []).map(line => text(line))
    if (!allowEmpty && ![...lines, ...extraLines].some(line => line.trim())) throw new Error('Ange öppettider eller text om att kontakta restaurangen.')
    return { line1: lines[0], line2: lines[1], line3: lines[2], extraLines, lines: [...lines, ...extraLines].filter(line => line.trim()) }
  }
  if (key === 'contact') {
    if (allowEmpty && Object.keys(DEFAULT_CONTACT).every(field => value[field] === '')) return Object.fromEntries(Object.keys(DEFAULT_CONTACT).map(field => [field, '']))
    const result = Object.fromEntries(Object.keys(DEFAULT_CONTACT).map(field => [field, text(value[field], true)]))
    if (!/^\+\d{7,15}$/.test(result.telephone) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email) || !/^\d{3}\s?\d{2}$/.test(result.postalCode)) throw new Error('Kontrollera telefon (+landsnummer), e-post och postnummer.')
    return result
  }
  throw new Error('Innehållstypen stöds inte.')
}
