import { useEffect, useRef, useState } from 'react'
import './menu.css';

const PUB_URL = "https://docs.google.com/document/d/e/2PACX-1vTbHt9TdJ771nkiO6r2TJ1AIvTRg7-8iBnb-MHJSCo19uhb1TCoJx5SMtRb0nzkBXEPqRtfO-a9uX2d/pub";

function menuHash(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16);
}

function fetchWithTimeout(url, opts = {}, ms = 7000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...opts, signal: controller.signal }).finally(() => clearTimeout(t));
}

function parseMenu(rawText) {
  let text = rawText;
  const marker = "Markdown Content:";
  if (text.includes(marker)) text = text.split(marker)[1].trim();
  text = text.replace(/\r/g, "").replace(/\u00A0/g, " ").replace(/\u200B/g, "").trim();
  const lines = text.split('\n').map(s => s.trim());

  const sections = [];
  let current = null;
  let lastItem = null;

  const isPriceLine = s => /\d+\s*kr\b/i.test(s);
  const isAddonLine = s => /^-\s+/.test(s);
  const looksLikeHeader = s => s.length > 0 && !s.includes("-") && !isPriceLine(s) && !isAddonLine(s);

  for (const raw of lines) {
    const line = raw;
    if (!line) { lastItem = null; continue; }

    if (looksLikeHeader(line) && !current) {
      current = { title: line, items: [] };
      sections.push(current);
      continue;
    }

    if (looksLikeHeader(line) && current && current.items.length === 0) {
      current.title = line; continue;
    }

    if (!current) { current = { title: 'Meny', items: [] }; sections.push(current); }

    if (isAddonLine(line) && lastItem) {
      lastItem.addons.push(line.replace(/^-+\s*/, ''));
      continue;
    }

    const normalized = line.replace(/[–—]/g, "-").replace(/\s*-\s*/g, ' - ');
    let price = '';
    const priceMatch = normalized.match(/(\d+)\s*kr\b$/i);
    const beforePrice = priceMatch ? normalized.slice(0, priceMatch.index).trim() : normalized;
    if (priceMatch) price = priceMatch[0].trim();
    const idx = beforePrice.indexOf(' - ');
    const name = idx >= 0 ? beforePrice.slice(0, idx).trim() : beforePrice;
    const ingredients = idx >= 0 ? beforePrice.slice(idx + 3).trim() : '';

    const item = { name, ingredients, price, addons: [] };
    current.items.push(item);
    lastItem = item;
  }

  return sections;
}

export default function Menu() {
  const sectionRef = useRef(null);
  const [sections, setSections] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return loadMenu();
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) { io.disconnect(); loadMenu(); }
      }, { threshold: 0.1 });
      io.observe(el);
      return () => io.disconnect();
    } else {
      loadMenu();
    }
  }, []);

  async function loadMenu() {
    setLoading(true);
    const BASE = 'https://r.jina.ai/http://' + PUB_URL.replace(/^https?:\/\//, '');
    const CACHE_KEY = 'dynamicMenu_raw_v1';
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      try { setSections(parseMenu(cached)); setLoading(false); } catch { }
    }

    try {
      const res = await fetchWithTimeout(`${BASE}?v=${Date.now()}`, { cache: 'no-store' }, 7000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const latest = await res.text();
      if (cached !== latest) {
        const parsed = parseMenu(latest);
        setSections(parsed);
        localStorage.setItem(CACHE_KEY, latest);
      }
    } catch (err) {
      console.error('Failed to load menu', err);
      if (!cached) setSections(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="menu-section fade-near-header-text" id="meny" ref={sectionRef}>
      <div className="menu-content">
        <h2 id="menu-title">Meny</h2>
        {loading && <div id="menu-loading">Laddar meny…</div>}

        {sections ? (
          <div id="dynamic-menu">
            {sections.map((s, i) => (
              <div className="dyn-section" key={i}>
                <h3>{s.title}</h3>
                <div className="dyn-section__items">
                  {s.items.map((it, j) => (
                    <div className="dyn-item" key={j}>
                      <div className="dyn-item__row">
                        <div className="dyn-item__title">{it.name}</div>
                        {it.price && <div className="dyn-item__price">{it.price}</div>}
                      </div>
                      {it.ingredients && <div className="dyn-item__ingredients">{it.ingredients}</div>}
                      {it.addons.map((a,k) => <div className="dyn-item__addon" key={k}>{a}</div>)}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div id="static-menu">
            <div className="menu-category">
              <h3>Förrätter</h3>
              <ul>
                <li className="menu-item">
                  <div className="item-name">Rödbetscarpaccio</div>
                  <p className="item-description">En fräsch och färgglad rätt med rödbetor, getost och valnötter.</p>
                </li>
              </ul>
            </div>
          </div>
        )}

        <a href="#booking-form" className="btn CTA_btn">Boka ett bord</a>
      </div>
    </section>
  )
}
