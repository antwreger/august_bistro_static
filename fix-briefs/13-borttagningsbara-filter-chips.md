# Fix 13: Borttagningsbara filter-chips

**Status:** Klar
**Filer:** `src/pages/Dryck.jsx`, `src/dryck.css`

## Problemet

Innan var enda sättet att se eller ta bort ett aktivt filter (sökord
eller vald tagg) att öppna hela filterpanelen igen och leta upp
exakt vad man klickat på tidigare. Ingen sammanfattning fanns.

## Ändringen

Lade till en rad chips som bara visas när något faktiskt är
filtrerat (sökord och/eller valda taggar), direkt under filter-raden
i `Dryck.jsx`:

```jsx
{(search.trim() || selectedTags.length > 0) && (
  <div className="active-filters-row" aria-label="Aktiva filter">
    {search.trim() && (
      <button className="active-filter-chip" onClick={() => setSearch('')}>
        &ldquo;{search.trim()}&rdquo; <span aria-hidden="true">✕</span>
      </button>
    )}
    {selectedTags.map((tag) => (
      <button key={tag} className="active-filter-chip" onClick={() => toggleTag(tag)}>
        {tag} <span aria-hidden="true">✕</span>
      </button>
    ))}
  </div>
)}
```

Varje chip är klickbar i sin helhet och tar bort exakt det filtret
(sökordet töms, taggen avmarkeras) — ingen skillnad mellan att klicka
chippen eller att öppna panelen och avmarkera taggen där, de delar
samma state (`toggleTag`/`setSearch`).

Ny CSS-klass `.active-filter-chip`: kontur i märkesfärgen, fylls vid
hover — samma visuella språk som `.filter-tag`.

## Verifierat

- Sökte "ardbeg": chip `"ardbeg" ✕` dök upp, listan filtrerades
  korrekt (Whiskey 1, Rom 0). Klick på chippen tömde sökningen och
  återställde listan.
- Öppnade filterpanelen, klickade taggen "Islay": chip `Islay ✕`
  dök upp, taggen visades samtidigt som vald (fylld) i panelen,
  "Filter (1)"-räknaren och "Rensa alla filter"-knappen uppdaterades
  i synk. Klick på chippen tog bort taggen och återställde allt.
