# Fix 11: Verktygsraden på /dryck omstrukturerad

**Status:** Klar
**Filer:** `src/pages/Dryck.jsx`, `src/dryck.css`

## Problemet

Sju kontroller (Filter, Alla/Whiskey/Rom, sök, Rensa alla filter,
Boka dryckesprovning) låg i en enda rad utan visuell gruppering.
Layouten byggde dessutom på ett CSS Grid med namngivna areor
(`filters search clear` / `boka boka boka`) som fick separata,
manuellt underhållna `grid-template-areas`-omdefinitioner vid **fyra
olika brytpunkter** (900/800/520/380px) — skört och svårt att ändra
utan att något annat brytpunkt-fönster gick sönder.

## Lösningen

**Två tydliga rader istället för en:**
- **Bläddra-raden:** `Alla / Whiskey / Rom` + sökfält (hör ihop —
  det är så man utforskar listan) + "Boka dryckesprovning" längst
  till höger (`margin-left: auto`), separerad från filtren.
- **Filter-raden:** `Filter`-knappen + "Rensa alla filter", på egen
  rad under.

**Bytte grid mot flexbox med `flex-wrap`.** Istället för fyra
separata hårdkodade grid-layouter per brytpunkt reflowar raderna nu
naturligt: när utrymmet tar slut wrappar "Boka dryckesprovning" ner
till en egen rad (höger-justerad via `margin-left:auto`), och under
380px sträcks den ut till full bredd för ett tydligare touch-mål.
Det gamla, sköra grid-area-systemet med fyra separata
brytpunktsdefinitioner är borta — kvar är bara storleksjusteringar
(padding/font-size) per brytpunkt, som fortfarande behövs.

**Städade bort dödkod:** en orphanad `.controls-left`-basstil (CSS-
klassen används inte längre sedan JSX:en döptes om) och sänkte
`z-index: 999999999` → `50` på verktygsraden (fungerade som en
absurt hög "för säkerhets skull"-siffra som inte fyllde något syfte
här — 50 räcker gott och minskar risken för konstiga
stapel-ordningsbuggar mot annat innehåll i framtiden).

## Verifierat

- Desktop (1280px): två tydliga rader, Boka-knappen står fritt till
  höger.
- 750px: samma tydliga uppdelning, listan går till en kolumn (redan
  befintligt beteende, opåverkat).
- 480px: "Boka dryckesprovning" wrappar ner till egen rad,
  höger-justerad.
- 360px: "Boka dryckesprovning" är full bredd, centrerad text.
- Klickade Filter-knappen på riktigt (inte bara programmatiskt) på
  flera bredder — panelen öppnas/stängs korrekt, inget bröts av
  grid→flex-bytet.

## Vad som INTE ändrades i det här steget

Filter-knappens (bakvända) färglogik, filterpanelens 300px-scrollruta
och taggordningen (Destilleri sist) är oförändrade — det är nästa
steg.
