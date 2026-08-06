# Fix 15: "Rensa alla filter" rensar faktiskt allt

**Status:** Klar
**Fil:** `src/pages/Dryck.jsx`

## Problemet

Knappen hette "Rensa alla filter" men rensade bara valda taggar —
sökfältet och kategorivalet (Alla/Whiskey/Rom) rördes inte. Testade
tidigare live: sökte "islay" (Rom gick till 0 träffar) men knappen
förblev inaktiverad eftersom den bara lyssnade på `selectedTags`.

## Ändringen

```diff
  <button
    className="clear-filter-btn"
-   onClick={() => setSelectedTags([])}
-   disabled={selectedTags.length === 0}
+   onClick={() => {
+     setSelectedTags([])
+     setSearch('')
+     setCategoryFilter('all')
+   }}
+   disabled={
+     selectedTags.length === 0 &&
+     !search.trim() &&
+     categoryFilter === 'all'
+   }
  >
    Rensa alla filter
  </button>
```

Nu nollställer ett klick: valda taggar, sökfält och kategorival — och
knappen är bara klickbar (icke gråmarkerad) när minst en av de tre
faktiskt är aktiv.

## Verifierat

- Valde "Whiskey"-kategorin, skrev "lag" i sökfältet → chip `"lag" ✕`
  dök upp, listan filtrerades till en träff (Lagavulin), "Rensa alla
  filter" blev klickbar (inte längre gråmarkerad).
- Klickade knappen: kategori tillbaka till "Alla", sökfältet tomt,
  hela listan (Whiskey 2, Rom 2) tillbaka, knappen inaktiverad igen.
