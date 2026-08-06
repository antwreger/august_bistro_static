# Fix 3: Borttagen övergiven style.css

**Status:** Klar
**Fil:** `src/style.css` (borttagen)

## Problemet

`src/style.css` (779 rader) importerades ingenstans i appen — helt
död kod. Den var en tidig, nästan identisk kopia av `src/index.css`
(samma header-kommentar "AUGUST BISTRO - MAIN STYLESHEET") men med
*andra värden* på samma designtokens, t.ex.:

- `--font-family: 'P22MorrisGolden', serif` vs `'Playfair Display', serif` i index.css
- `--CTA_Border-Radius: 30px` vs `32px` i index.css

Risken: en utvecklare öppnar `style.css` (rimligt namn att gissa på),
ändrar en färg eller radie, sparar — och undrar varför ingenting
händer på sajten, eftersom filen aldrig laddas.

## Ändringen

Bekräftade med `grep` att `style.css` inte refereras från någon
`.jsx`/`.js`/`.html`/`.css`-fil i projektet, och raderade den.
`index.css` (importerad i `main.jsx`) är den enda källan till
designtokens och global styling nu.

## Verifierat

- `grep -rln "style\.css" src` → inga träffar innan borttagning.
- Dev-server startad om från scratch, inga konsolfel, startsidan ser
  identisk ut som innan (skärmdump jämförd).
