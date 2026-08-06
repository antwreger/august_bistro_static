# Fix 10: Designtoken-drift i dryck.css

**Status:** Klar
**Fil:** `src/dryck.css`

## Problemet

`dryck.css` refererade aldrig sajtens designtoken `var(--CTA_Color)`.
Istället hade filen 15 hårdkodade träffar på `#ca9e72` — en bokstav
fel jämfört med den riktiga märkesfärgen `#ca9f72` som är definierad
i `index.css` och används överallt annars (`e` istället för `f`).
Skillnaden är i princip osynlig för ögat, men den betyder att
dryck-sidan tekniskt sett körde en egen, lätt avvikande kopia av
märkesfärgen istället för att dela källa med resten av sajten. Om
märkesfärgen någonsin ändras centralt i `index.css` skulle den här
sidan inte hänga med.

## Ändringen

```bash
sed -i '' 's/#ca9e72/var(--CTA_Color)/g' src/dryck.css
```

Alla 15 träffar (i `.filter-category-title`, `.filter-btn`,
`.filter-btn:hover/.active`, `.clear-filter-btn:hover`,
`.filter-tag:hover/.active`, `.search-icon`, `.dryck-cat-title`,
`.dryck-name`, `.dryck-more-link` m.fl.) ersattes med designtokenen.

## Verifierat

- `grep -c "#ca9e72" src/dryck.css` → 0 träffar kvar.
- `grep -c "var(--CTA_Color)" src/dryck.css` → 15 träffar.
- Skärmdump av `/dryck`: helt identiskt utseende som innan (väntat —
  detta är en källa-av-sanning-fix, ingen synlig skillnad idag, men
  sidan är nu garanterat i synk om märkesfärgen ändras).

## Bonus-fynd under grävandet

Upptäckte samtidigt hur verktygsraden faktiskt är byggd:
`.dryck-top-bar` är ett CSS Grid med named areas (`filters search
clear` / `boka boka boka`) och `z-index: 999999999`. Bra att veta
inför nästa steg (omstrukturering av verktygsraden) — grid-arean
gör det enkelt att gruppera om kontrollerna utan att bygga om HTML-
strukturen från grunden.
