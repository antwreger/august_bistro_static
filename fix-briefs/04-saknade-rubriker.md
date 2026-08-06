# Fix 4: Saknade sidrubriker (Meny-sidan, Whiskey/Rom-sektionen)

**Status:** Klar
**Filer:** `src/components/Menu.jsx`, `src/components/SpritSektion.jsx`

## Problemet

Efter fix 1 (borttagen extra `<h1>` i headern) blev det tydligt att
två sektioner saknade egen rubrik helt:

- **`/meny`** hade ingen `<h1>`/`<h2>` för sidan — rubrikträdet gick
  raka spåret från header (ingen rubrik nu) till `<h3>` för varje
  menykategori (t.ex. "Förrätter", "Varmrätter").
- **SpritSektion** (raden med knapparna "Whiskeysortiment" /
  "Romsortiment" / "Boka" på startsidan) hade ingen rubrik alls,
  bara en `aria-label="Knapprad"` på en `<div>`.

Intressant fynd: CSS:en hade redan färdiga, oanvända regler för
båda — `.menu-content #menu-title` i `menu.css` och `.sprit-content
h2` i `index.css` — som tydligt var förberedda för rubriker som
aldrig lades till i JSX:en. Sannolikt en rubrik som tappades bort i
en tidigare refaktorisering.

## Ändringen

`Menu.jsx` — lade till sidans rubrik med det id CSS:en redan
förväntade sig:

```diff
  <div className="menu-content">
+   <h1 id="menu-title">Meny</h1>
    <div id="dynamic-menu">
```

`SpritSektion.jsx` — lade till en rubrik som beskriver sektionen,
med samma text som redan används i huvudmenyn och hero-knappen
("Whiskey & Rom"):

```diff
  <div className="sprit-content">
+   <h2>Whiskey & Rom</h2>
    <div className="btn_row" aria-label="Knapprad">
```

## Verifierat

- DOM-inspektion på `/meny`: rubrikträdet är nu `h1 "Meny"` → `h2
  "Hitta Oss"` → `h3 Adress/Kontakt/Öppettider`. Endast en `<h1>` på
  sidan.
- `#menu-title` renderas synlig, med rätt färg (`--CTA_Color`,
  `rgb(202,158,114)`) och 32px — den fördefinierade CSS-en fungerade
  direkt utan justering.
- `.sprit-content h2` på startsidan: synlig, samma CTA-färg, 32px.
- Skärmdump av `/meny`: rubriken "Meny" syns tydligt under
  bordsbilden, ovanför "Boka ett bord"-knappen — ser avsiktlig och
  proffsig ut.

## Kvarstående, mindre anmärkning (ej åtgärdad nu)

När menydata faktiskt laddas (kräver backend) blir hierarkin på
`/meny` `h1 "Meny"` → `h3` per kategori — det hoppar över h2-nivån.
Inte kritiskt, men värt att åtgärda i en framtida CSS-städning om ni
vill ha en helt regelrätt hierarki (byt kategorirubrikerna i
`Menu.jsx`/`menu.css` från `h3` till `h2`).
