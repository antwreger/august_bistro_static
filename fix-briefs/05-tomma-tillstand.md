# Fix 5: Saknade fallback-texter (Öppettider, Meny)

**Status:** Klar
**Filer:** `src/components/HittaOss.jsx`, `src/components/Menu.jsx`

## Problemet

Både öppettider och menyn hämtas från backend-API:et (`src/utils/dataProvider.js`).
Om ingen data finns — t.ex. innan API:et är driftsatt/konfigurerat,
eller om ett tenant-konto ännu inte har lagt in öppettider — renderade
komponenterna bara tomma element utan förklaring:

- `HittaOss.jsx`: `getHours()`/`getPublicHours()` faller tillbaka på
  `createEmptyHours()` (tomma strängar) i flera kodvägar — inte bara
  ett dev-miljö-fenomen utan en riktig, avsedd kodväg. Resultatet
  blev en `<p>` med bara två `<br>` under rubriken "Öppettider".
- `Menu.jsx`: om `loadMenu()` misslyckas eller returnerar en tom
  lista renderades ingenting alls under rubriken "Meny" — bara
  "Boka ett bord"-knappen syntes, utan förklaring.

## Ändringen

`HittaOss.jsx` — visar ett fallback-meddelande när `hoursLines` är
tom istället för en tom paragraf:

```diff
- <p>
-   {primaryLines[0] || ''}
-   <br />
-   {primaryLines[1] || ''}
-   <br />
-   {primaryLines[2] || ''}
- </p>
+ {hoursLines.length > 0 ? (
+   <p>
+     {primaryLines[0] || ''}
+     <br />
+     {primaryLines[1] || ''}
+     <br />
+     {primaryLines[2] || ''}
+   </p>
+ ) : (
+   <p>Kontakta oss för aktuella öppettider.</p>
+ )}
```

`Menu.jsx` — visar ett meddelande när menyn har försökt ladda klart
(`isMenuLoaded`) men inga sektioner finns:

```diff
  <div id="dynamic-menu">
+   {isMenuLoaded && sections.length === 0 && (
+     <p className="menu-empty">
+       Menyn kan inte visas just nu. Kontakta oss gärna för dagens
+       utbud.
+     </p>
+   )}
    {sections && sections.map((s, i) => (...))}
```

Meddelandet visas bara efter att laddningen är klar (`isMenuLoaded`),
så det blinkar inte till under den korta stund menyn faktiskt hämtas.

## Verifierat

- Körde `/meny` mot en miljö utan backend-anslutning (samma situation
  som en riktig 404/tom-tenant skulle ge): "Menyn kan inte visas just
  nu. Kontakta oss gärna för dagens utbud." och "Kontakta oss för
  aktuella öppettider." visas nu båda, korrekt placerade under
  respektive rubrik.
- Skärmdump av `/meny`: meddelandet syns tydligt, snyggt, samma
  textstil som övrig brödtext — ser inte ut som ett fel.
