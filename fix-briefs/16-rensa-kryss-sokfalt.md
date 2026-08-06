# Fix 16: Rensa-kryss i sökfältet

**Status:** Klar
**Filer:** `src/pages/Dryck.jsx`, `src/dryck.css`

## Ändringen

Sista finputsen i den här omgången: ett litet "✕" dyker upp inuti
sökrutan så fort man skrivit något, för att snabbt kunna tömma
fältet utan att markera och radera manuellt eller leta upp
"Rensa alla filter".

```jsx
{search && (
  <button
    type="button"
    className="search-clear-btn"
    onClick={() => setSearch('')}
    aria-label="Rensa sökning"
  >
    ✕
  </button>
)}
```

Ligger mellan textfältet och förstoringsglas-ikonen, med enkel
hover-färg mot märkesfärgen. Osynlig när fältet är tomt.

## Verifierat

- Skrev "ardbeg" i sökfältet: krysset dök upp direkt, chip
  `"ardbeg" ✕` visades ovanför, listan filtrerades till en träff.
- Klickade krysset i sökfältet: sökningen tömdes, hela listan
  (Whiskey 2, Rom 2) kom tillbaka, chippen försvann.

---

## Hela dryck-sidans ombyggnad — sammanfattning

Det här var sista steget i en sexdelad omgång (fix 10–16) som
tillsammans adresserade allt vi kom överens om:

1. Designtoken-drift fixad (`#ca9e72` → `var(--CTA_Color)`)
2. Verktygsraden omstrukturerad till två tydliga rader
3. Filter-knappens färglogik vänd rätt
4. Borttagningsbara filter-chips
5. Filterpanelen är nu en accordion, Destilleri flyttad till plats
   nummer två (efter Stil)
6. "Rensa alla filter" rensar faktiskt allt
7. Rensa-kryss i sökfältet

Sidan bör nu kännas betydligt mer sammanhållen och medveten i sina
designval — inga fler bakvända färglägen, ingen tvingad scrollruta,
och Destilleri är lätt att nå istället för längst ner i en lång
lista.
