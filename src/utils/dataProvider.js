import NEWS_DATA from '../data/newsData'
import BOTTLES_DATA from '../data/bottlesData'
import TASTINGS_DATA from '../data/tastingsData'
import MENU_DATA from '../data/foodMenuData'

const KEYS = {
  NEWS: 'august_news_v1',
  BOTTLES: 'august_bottles_v1',
  TASTINGS: 'august_tastings_v1',
  MENU: 'august_menu_v1',
  HOURS: 'august_hours_v1',
}

const DEFAULT_HOURS = {
  line1: 'Tisdag - Torsdag: 16:00 - 22:00',
  line2: 'Fredag - Lördag: 16:00 - 23:00',
  line3: 'Söndag - Måndag: Stängt',
}

// Helper: Get or Default
function get(key, defaultData) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return defaultData
    return JSON.parse(raw)
  } catch (err) {
    console.error(`Error loading ${key}`, err)
    return defaultData
  }
}

// Helper: Save
function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    // Dispatch event so other components can react if needed (simple pub/sub)
    window.dispatchEvent(new Event('storage-update-' + key))
  } catch (err) {
    console.error(`Error saving ${key}`, err)
  }
}

// --- Exports ---

export function getNews() {
  return get(KEYS.NEWS, NEWS_DATA)
}
export function saveNews(data) {
  save(KEYS.NEWS, data)
}

export function getBottles() {
  return get(KEYS.BOTTLES, BOTTLES_DATA)
}
export function saveBottles(data) {
  save(KEYS.BOTTLES, data)
}

export function getTastings() {
  return get(KEYS.TASTINGS, TASTINGS_DATA)
}
export function saveTastings(data) {
  save(KEYS.TASTINGS, data)
}

export function getMenu() {
  return get(KEYS.MENU, MENU_DATA)
}
export function saveMenu(data) {
  save(KEYS.MENU, data)
}

export function getHours() {
  return get(KEYS.HOURS, DEFAULT_HOURS)
}
export function saveHours(data) {
  save(KEYS.HOURS, data)
}
