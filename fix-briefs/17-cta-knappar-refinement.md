# Fix 17: CTA-knappar förfinade (frostat glas i hero + piller-form överallt)

**Status:** Klar
**Filer:** `src/index.css`, `src/components/hero.css`, `src/components/bookingModal.css`

## Hero-sektionen — frostat glas

`Meny` och `Whiskey & Rom` i hero (`Hero.jsx`) hade solid svart
bakgrund. Ny regel, skopad enbart till `.hero-content .btn` så inget
annat på sajten påverkas:

```css
.hero-content .btn {
  background-color: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.hero-content .btn:hover {
  background-color: var(--CTA_Color);
}
```

Hero-bilden lyser nu subtilt igenom knapparna i vila. `:hover`-regeln
skrivs om explicit (inte bara ärvd) eftersom den annars hade fått
exakt samma CSS-specificitet som den nya bas-regeln och riskerat att
förlora mot källordning — nu är det garanterat att hover fortfarande
växlar till fylld guld precis som innan, ingen risk att glaseffekten
"fastnar" vid hover.

## Alla CTA-knappar (sitewide) — delade tokens

Tre värden i `:root` (`index.css`) styr **alla** knappar av typen
`.btn`/`.CTA_btn`/`.booking-btn` samtidigt, så en ändring där
propagerar konsekvent överallt:

```diff
- --CTA_Border-Radius: 32px;
- --CTA_Border: 1px solid #ca9f72;
- --CTA_Padding: 14px 28px;
+ --CTA_Border-Radius: 9999px;
+ --CTA_Border: 1.5px solid #ca9f72;
+ --CTA_Padding: 15px 32px;
```

Samt `border: 1px solid var(--CTA_Color)` → `1.5px` i de två ställen
som hårdkodar bredden separat istället för att gå via token
(`.btn` i både `index.css` och `bookingModal.css` — en känd,
sedan tidigare befintlig dubblettregel).

**Bonus-fynd under arbetet:** `.booking-btn` (Boka-knappen på
`/dryckesprovningar`) hade egna hårdkodade värden (`padding: 15px
30px`, `border-radius: 8px` — inte ens piller-formad) istället för
att dela token med resten av sajten. Bytte den till
`var(--CTA_Padding)`/`var(--CTA_Border-Radius)` så den nu matchar
alla andra CTA-knappar exakt, istället för att av misstag hamna
utanför "gör alla konsekventa"-uppdraget.

## Vad som INTE ändrades

- Navigationen (`.nav-link-btn` för "Boka" i headern) — orörd.
- Filterkontrollerna på `/dryck` (`.filter-btn`, `.cat-btn`,
  `.filter-tag` m.fl.) — de är inte "CTA-knappar" utan ett separat,
  medvetet annorlunda kontrollspråk (etablerat i en tidigare
  omgång), så de rördes inte.
- Färger (utom hero-bakgrunden, som var explicit efterfrågad).
- Typografi, hover-animationer (`.btn:hover`, `.CTA_btn:hover`,
  `.booking-btn:hover`) — alla oförändrade, ärvs som innan.
- Admin-dashboardens interna knappar (`admin/manager.css`) delar
  samma `--CTA_Border-Radius`/`--CTA_Padding`-tokens och får därför
  automatiskt något större padding/rundare hörn också — det är
  redan hur de tokens var konstruerade (delad källa), men värt att
  veta om ni vill att admin-gränssnittet ska förbli exakt som innan.
  Säg till om det ska särskiljas till egna tokens.

## Verifierat (skärmdump + beräknade CSS-värden)

- **Hero "Meny"/"Whiskey & Rom":** `background: rgba(0,0,0,0.38)`,
  `backdrop-filter: blur(10px)`, `border: 1.5px solid` guld,
  `border-radius: 9999px`, `padding: 15px 32px` — bekräftat via
  `getComputedStyle`. Hero-bilden syns igenom knappen i skärmdump.
  Hover: växlar till solid guld + skugga, som innan.
- **Spritsektionen ("Whiskey & Rom" + "Boka"):** solid svart
  respektive solid guld bakgrund, `backdrop-filter: none` — ingen
  glaseffekt läckte utanför hero.
- **Meny-sidan ("Boka ett bord"):** samma piller-form, solid guld.
- **Dryckesprovningar ("Boka", `.booking-btn`):** nu piller-formad
  istället för fyrkantig, solid svart bakgrund oförändrad.
- **Bokningsmodal ("Boka"/"Avbryt"):** piller-form, solid svart,
  `border: 1.5px`.
- **`/dryck`-verktygsraden:** testade 1280px och 480px bredd — den
  större "Boka dryckesprovning"-knappen får plats och wrappar
  fortfarande snyggt, ingen layout gick sönder.
- `npm run build`: rent bygge, inga fel.
