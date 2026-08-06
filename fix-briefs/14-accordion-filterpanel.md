# Fix 14: Filterpanelen som accordion, Destilleri flyttad upp

**Status:** Klar
**Filer:** `src/pages/Dryck.jsx`, `src/dryck.css`

## Problemet

Filterpanelen visade alla sex kategorier fullt utfällda samtidigt,
klämda in i en hårdkodad `max-height: 300px` med tvingad
inre scrollbar — även med bara 4 testflaskor behövde man scrolla
för att se allt. Destilleri, som du ville ha nära toppen, låg sist
och krävde mest scrollande.

## Lösningen

**1. Ny kategoriordning**, definierad som en egen konstant istället
för att luta sig på objekt-nycklars implicita ordning:

```js
// Stil and Destilleri are the facets guests reach for first when
// browsing a whisky/rom-lista, so they lead the accordion. Ålder,
// Rökighet and Fat are finer-grained narrowing filters for someone
// who already has a shortlist, so they sit further down.
const FILTER_CATEGORY_ORDER = [
  'Stil', 'Destilleri', 'Land & Region', 'Ålder', 'Rökighet', 'Fat',
]
```

**2. Varje kategori är nu en egen hopfällbar sektion**, precis som
Whiskey/Rom-kolumnerna redan gör längre ner på sidan (samma
`+`/`-`-indikator, samma sorts collapse-animation). Ny state
`openFilterCategories` (ett `Set`) håller reda på vilka som är
uppfällda — alla stängda som startläge, så panelen är kompakt tills
man aktivt öppnar en kategori man bryr sig om.

**3. Bort med den tvingade scrollrutan.** `.filter-tags-container`
använder nu samma "stort godtyckligt max-height"-trick
(`5000px`) som redan fanns för Whiskey/Rom-kolumnerna i samma fil,
istället för ett hårt 300px-tak med `overflow-y: scroll`. Panelen
växer naturligt och följer sidans egen scroll — ingen inre
scrollbar behövs längre eftersom varje kategori är kompakt hopfälld
som standard.

**4. Städat bort dödkod som hörde till det gamla systemet:**
`.filter-scroll-hint` (definierad i CSS, aldrig använd i JSX) och
den anpassade scrollbar-stylingen (`::-webkit-scrollbar` m.fl.),
eftersom inget längre scrollar internt.

## Verifierat

- Öppnade Filter: alla sex kategorier syns direkt utan scroll —
  **Stil (3), Destilleri (4), Land & Region (5), Ålder (4),
  Rökighet (2), Fat (2)** — i den ordningen, alla hopfällda.
- Klickade "Destilleri": expanderar till en rad med 4 taggar
  (Ardbeg, Demerara Distillers, Lagavulin, Long Pond/Clarendon),
  `-`-ikon visas, övriga kategorier förblir stängda.
- Klickade taggen "Ardbeg": blev vald (fylld), dök upp som chip
  ovanför ("Ardbeg ✕"), "Filter (1)" och "Rensa alla filter"
  uppdaterades i synk, listan filtrerades till Whiskey (1) / Rom (0)
  — precis som innan, bara den visuella strukturen runt är ny.
- Bekräftade via DOM-mätning att expanderad kategori faktiskt
  renderar sitt innehåll synligt (64px hög rad med 4 taggpiller,
  `display:flex`) — inte bara en CSS-klass som säger "open" utan
  effekt.
