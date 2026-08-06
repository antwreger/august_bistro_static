# Fix 6: Sökordsstuffad alt-text + död kommenterad kod

**Status:** Klar
**Fil:** `src/components/Hero.jsx`

## Problemet

Hero-loggans `alt`-text var en lång, sökordsstuffad mening:

> "August Bistro - intim och personlig whiskeybar i kungälv, nära
> göteborg. erbjuder provningar och god bistro meny"

Alt-text ska beskriva bilden för den som inte kan se den (t.ex.
skärmläsarnvändare) — inte fungera som en dold SEO-brödtext. En för
lång, keyword-stuffad alt-text är dåligt för tillgänglighet och kan
uppfattas som spam av sökmotorer.

Precis under låg också ett dött, utkommenterat `<span>`-block med en
alternativ tagline som aldrig användes:

```jsx
{/* <span className="description">
  Liten intim krog med stort utbud i utkanten av Göteborg
</span> */}
```

## Ändringen

```diff
- alt="August Bistro - intim och personlig whiskeybar i kungälv, nära göteborg. erbjuder provningar och god bistro meny"
+ alt="August Bistro – whiskybar och bistro i Kungälv"
```

Kort, naturlig beskrivning av vad bilden faktiskt visar (logotyp och
verksamhetstyp/ort). Tog också bort det döda kommentarblocket.

## Verifierat

- DOM-inspektion: `img.alt` returnerar den nya, korta texten.
- Skärmdump av startsidan: ingen visuell skillnad (alt-text påverkar
  inte layout/utseende, bara vad skärmläsare/sökmotorer läser).

## Alla planerade fixar är nu klara

1. Dubbel `<h1>` — klar
2. Hero.css case-bugg — klar
3. Död style.css — klar
4. Saknade sidrubriker (Meny, SpritSektion) — klar
5. Tomma tillstånd (öppettider, meny) — klar
6. Alt-text + död kod — klar

Ett kvarstående, medvetet ej åtgärdat fynd: `Menu.jsx`-kategorierna
renderas som `<h3>` direkt under sidans `<h1>` (hoppar h2) när
menydata finns — se anteckning i `04-saknade-rubriker.md`. Utöver det
identifierades tidigare (i den ursprungliga genomgången) några mer
arkitektoniska frågor som inte är buggar i sig och som medvetet
lämnades utanför denna fixomgång: `Footer.jsx` bär både
kontaktinfo och den faktiska footern under samma komponentnamn, och
`MobileNav.jsx` styr menyn imperativt via `document.getElementById`
istället för React-state. Värt en egen diskussion om ni vill
prioritera det.
