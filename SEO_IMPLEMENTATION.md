# SEO Implementation Guide

**Datum:** 13 maj 2026  
**Status:** ✅ Implementerad och testad  
**Bygg-status:** ✓ Success

---

## Vad som gjordes

### 1. Skapade återanvändbar SEO-komponent
**Fil:** `src/components/Seo.jsx`

En universal React-komponent som hanterar all SEO-metadata dynamiskt för varje sida:

```jsx
<Seo
  title="Custom title"
  description="Custom description"
  keywords="keyword1, keyword2"
  jsonLd={schemaObject}
/>
```

**Hanterade elementer:**
- `<title>` - Sidtitel
- `<meta name="description">` - Sidtitel i sökresultat
- `<meta name="robots">` - Indexeringsregler
- `<meta name="keywords">` - Relevanta nyckelord
- `<meta name="author">` - Författare
- `<link rel="canonical">` - Kanonisk URL
- **Open Graph taggar** - Facebook, LinkedIn, Pinterest
- **Twitter Card taggar** - Twitter-delning
- **JSON-LD scheman** - Strukturerad data för sökmotorer

### 2. Integrerad Seo-komponenten i alla huvudsidor

| Sida | Fil | Keywords |
|------|-----|----------|
| Startsida | `src/App.jsx` | whisky, Kungälv, Göteborg, 800 sorters |
| Meny | `src/pages/Meny.jsx` | meny, bistro, whisky, rom |
| Aktuellt | `src/pages/Aktuellt.jsx` | whiskynyheter, provningar, evenemang |
| Dryckesprovningar | `src/pages/Dryckesprovningar.jsx` | whiskyprovning, Göteborg, boka |
| Dryck | `src/pages/Dryck.jsx` | dryck, whiskylista, 800 sorters |
| Artiklar (dynamisk) | `src/pages/Blob.jsx` | Baserad på innehål |
| Felmeddelanden | `src/pages/ErrorPage.jsx` | Error-kod specifikt |

### 3. Lade till JSON-LD strukturerad data

**Startsidan (App.jsx):** Restaurant schema
- Namn, URL, adress, koordinater
- Öppettider (mån-sönd)
- Meny-länk
- Priskategori
- ServesCuisine

**index.html:** Organization schema
- Grundläggande organisationsinformation
- Logo, description
- ContactPoint

### 4. Uppdaterade index.html
- Ny startsida-title med lokala keywords
- Ny meta description
- Rensad bort gamla hardcodade Open Graph taggar
- Behållit Organization JSON-LD

---

## Hur systemet fungerar

### Metadata Flow

```
Page Component (ex: App.jsx)
    ↓
<Seo title="..." description="..." />
    ↓
Seo.jsx (useEffect)
    ↓
document.head manipulation
    ├─ <title>
    ├─ <meta>
    ├─ <link rel="canonical">
    └─ <script type="application/ld+json">
```

### Defaults

Om en sida inte specificerar metadata, används defaults från `Seo.jsx`:
```javascript
const DEFAULTS = {
  title: 'August Bistro | Whiskybar i Kungälv med 800+ sorters whisky',
  description: 'August Bistro i Kungälv är whiskystället för Göteborgsområdet...',
  siteName: 'August Bistro',
  locale: 'sv_SE',
  author: 'August Bistro',
  robots: 'index, follow',
}
```

### Dynamic Pages (Blob.jsx)

Nyhets- och provningsartiklar genererar SEO automatiskt:
```javascript
const seoTitle = `${item.title} – ${type === 'news' ? 'Aktuellt' : 'Dryckesprovning'} | August Bistro`
const seoDescription = `Läs mer om ${item.title} hos August Bistro i Kungälv...`
```

---

## Så använder du SEO-komponenten

### Grundläggande användning
```jsx
import Seo from '../components/Seo'

export default function MyPage() {
  return (
    <>
      <Seo
        title="Unik sidtitel"
        description="Unik beskrivning som syns i sökresultat"
        keywords="keyword1, keyword2, keyword3"
      />
      {/* Resten av innehållet */}
    </>
  )
}
```

### Med JSON-LD schema
```jsx
const eventSchema = {
  '@context': 'https://schema.org/',
  '@type': 'Event',
  'name': 'Whiskyprovning',
  'startDate': '2026-05-20',
  'location': { '@type': 'Place', 'name': 'August Bistro' }
}

<Seo
  title="Whiskyprovning"
  description="Boka whiskyprovning..."
  jsonLd={eventSchema}
/>
```

### Med noIndex (admin, test-sidor)
```jsx
<Seo
  title="Admin Panel"
  description="..."
  noIndex={true}
  robots="noindex, nofollow"
/>
```

---

## Filstruktur

```
src/
├── components/
│   └── Seo.jsx              ← Återanvändbar SEO-komponent
├── App.jsx                  ← Startsida med Restaurant schema
├── pages/
│   ├── Meny.jsx             ← Meny-sida
│   ├── Aktuellt.jsx         ← Nyheter
│   ├── Dryckesprovningar.jsx ← Provningar
│   ├── Dryck.jsx            ← Whiskylistan
│   ├── Blob.jsx             ← Enskilda artiklar (dynamisk SEO)
│   └── ErrorPage.jsx        ← 404/504 felhantering
├── index.html               ← Startsida HTML + Organization schema
└── main.jsx                 ← React Router setup
```

---

## Underhål och uppdateringar

### Uppdatera metadata på en sida
1. Öppna sidans komponent (t.ex. `src/pages/Meny.jsx`)
2. Ändra `<Seo>` props:
```jsx
<Seo
  title="Ny titel" // Uppdatera
  description="Ny beskrivning" // Uppdatera
  keywords="nya, keywords" // Uppdatera
/>
```
3. Kör `npm run build` för att verifiera

### Lägg till JSON-LD på en ny sidtyp
1. Skapa schema-objektet i komponenten
2. Skicka det via `jsonLd` prop:
```jsx
<Seo
  title="..."
  description="..."
  jsonLd={mySchema}
/>
```

### Lägg till ny sida
1. Skapa komponent i `src/pages/`
2. Importera `Seo`
3. Lägg till `<Seo>` direkt i returnerad JSX
4. Registrera route i `src/main.jsx`

---

## Testing & Verification

### Build-test
```bash
npm run build
```
✅ Ska säga `✓ built in X.XXs`

### Lint-test
```bash
npm run lint
```
✅ Ska ge 0 errors

### Google Search Console
1. Gå till https://search.google.com/search-console
2. Lägg till August Bistro webbplats
3. Testa individuella sidor med URL Inspection-verktyget
4. Verifiera att Open Graph och JSON-LD ser ut korrekt

### Schema Validation
1. Gå till https://schema.org/validator
2. Paste in HTML eller URL
3. Verifiera Organization och Restaurant scheman

---

## SEO-strategi för Göteborg/Kungälv

Denna implementation fokuserar på:
- ✅ **Lokal SEO** - Kungälv, Göteborg, Västra Götaland
- ✅ **Nisch SEO** - Whisky, dryckesprovningar, bistro
- ✅ **Long-tail keywords** - "whiskybar Kungälv", "dryckesprovning Göteborg"
- ✅ **Rich snippets** - Restaurang-info, öppettider, adress

### Framtida förbättringar (senare)
- [ ] AggregateRating schema (om recensioner läggs till)
- [ ] Event schema för provningar
- [ ] BreadcrumbList för navigation
- [ ] FAQ schema för vanliga frågor
- [ ] Backlink-strategi och lokala kartlistringar

---

## Kontakt & Support

**Skapad av:** GitHub Copilot  
**Datum:** 13 maj 2026  
**Teknologi:** React 19, React Router 6  

Om du har frågor om SEO-implementationen, se kommentarer i `src/components/Seo.jsx`.
