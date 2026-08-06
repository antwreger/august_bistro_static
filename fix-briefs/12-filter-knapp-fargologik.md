# Fix 12: Filter-knappens färglogik vänd rätt

**Status:** Klar
**Fil:** `src/dryck.css`

## Problemet

`.filter-btn` var fylld guld **i vila** och bytte till kontur **när
den var öppen** — precis tvärtom mot `.filter-tag.active` och
`.cat-btn.active`, som redan korrekt fyller sig när de är valda. Det
gjorde att "Filter" alltid såg ut som sidans viktigaste knapp
(identisk med "Alla"), oavsett om panelen faktiskt var öppen.

## Ändringen

```diff
  .filter-btn {
-   background-color: var(--CTA_Color);
-   color: #000;
-   border: 1px solid transparent;
+   background-color: transparent;
+   color: var(--CTA_Color);
+   border: 1px solid var(--CTA_Color);
    ...
  }
- .filter-btn:hover,
- .filter-btn.active {
-   background-color: #000;
-   color: var(--CTA_Color);
-   border-color: var(--CTA_Color);
- }
+ .filter-btn:hover:not(.active) {
+   background-color: rgba(202, 159, 114, 0.12);
+ }
+
+ .filter-btn.active {
+   background-color: var(--CTA_Color);
+   color: #000;
+   border-color: var(--CTA_Color);
+   font-weight: 700;
+ }
```

Nu är logiken: kontur i vila (som "Whiskey"/"Rom" när de inte är
valda) → svag guldton vid hover → fylld guld + fetare text när
panelen faktiskt är öppen. Ingen ny regel uppfanns — det är samma
mönster `.filter-tag`/`.cat-btn` redan använder, bara applicerat på
`.filter-btn` också.

## Verifierat

- Skärmdump i vila: "Filter" är kontur, tydligt skild från "Alla"
  (som är fylld eftersom den är vald kategori).
- Klickade Filter på riktigt: knappen blir fylld guld med mörk text
  när panelen öppnas — och panelen visar taggarna som väntat.
