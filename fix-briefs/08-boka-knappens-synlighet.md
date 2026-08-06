# Fix 8: Boka-knappens synlighet

**Status:** Klar
**Fil:** `src/index.css`

## Problemet

`.CTA_btn` — klassen som läggs på alla "Boka"/"Boka ett bord"-knappar
sajten över (spritsektionen, menysidan, nyhets-/provningssidor,
felsidan) — hade **ingen egen bas-stil**, bara en `:hover`-regel. I
vila var Boka-knappen alltså pixel-för-pixel identisk med
sekundära knappar som "Whiskeysortiment"/"Romsortiment": samma
svarta yta, samma tunna guldkant. Eftersom hover inte existerar på
touch-enheter (mobil) såg besökaren aldrig någon skillnad — den
viktigaste konverterande handlingen på hela sajten stack inte ut.

## Ändringen

Lade till en egen bas-stil för `.CTA_btn` direkt efter den
befintliga hover-regeln i `index.css`, samt en tydligare hover som
mörkar guldtonen istället för att bara upprepa samma färg:

```diff
  .btn:hover,
  .CTA_btn:hover {
    background-color: var(--CTA_Color);
    color: black;
    box-shadow: 0 5px 15px rgba(202, 159, 114, 0.4);
    text-decoration: none;
  }

+ .CTA_btn {
+   background-color: var(--CTA_Color);
+   color: black;
+   font-weight: 700;
+ }
+
+ .CTA_btn:hover {
+   background-color: #b8895c;
+   border-color: #b8895c;
+ }
```

Ingen JSX ändrades — `.CTA_btn` sätts redan på rätt knappar
(`SpritSektion.jsx`, `Menu.jsx`, `Blob.jsx`, `ErrorPage.jsx`), så
fixen slår igenom överallt automatiskt.

## Explicit avgränsning

Testade även att göra "Boka" i huvudnavigationen (`Header.jsx`,
`.nav-link-btn`) fylld på samma sätt, men du bad mig låta headern
vara — det är återställt till ursprungsläget (ren textlänk, ingen
CSS-ändring kvar där). Endast pill-knapparna (`.CTA_btn`) är
ändrade.

## Verifierat

- Startsidan (spritsektionen): "Boka" är nu en fylld guldknapp med
  svart, fet text — tydligt skild från de tunnare
  "Whiskeysortiment"/"Romsortiment"-knapparna bredvid.
- `/meny`: "Boka ett bord" är fylld på samma sätt.
- Header-navigationen: oförändrad, "Boka" är fortfarande vanlig
  textlänk precis som övriga menypunkter.
