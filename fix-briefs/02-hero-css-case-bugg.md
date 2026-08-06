# Fix 2: Case-sensitivitetsbugg i Hero.css-import

**Status:** Klar
**Fil:** `src/components/Hero.jsx`

## Problemet

`Hero.jsx` importerade `./Hero.css` (stort H), men filen på disk
heter `hero.css` (litet h). På macOS/Windows spelar det ingen roll
eftersom filsystemet är case-insensitive, så det syntes aldrig lokalt.
Men Vite/Rollup slår upp filen exakt som den skrivs i importen — på
ett case-sensitive filsystem (i princip alla Linux-baserade
CI/deploy-miljöer, t.ex. GitHub Actions) hade builden failat med
"file not found".

Det fanns ingen CI-workflow i repot som skulle ha fångat detta innan
en eventuell framtida deploy från en Linux-maskin.

## Ändringen

```diff
- import './Hero.css'
+ import './hero.css'
```

Enda ändringen. `hero.css` innehåller bara `.description`-stilen för
hero-texten ("Sidan är under uppbyggnad...").

## Verifierat

- `npm run build` kördes rent (0 fel) med den nya importen.
- Dev-server + skärmdump av startsidan: hero-texten har fortfarande
  rätt stil (vit, 1.2rem, marginal ovanför) — ingen visuell skillnad.

## Notis om build-verifieringen

`npm run build` skriver till `docs/`, som är repots faktiska
deploy-mapp för gh-pages. Jag körde builden bara för att verifiera att
importen resolvar korrekt, och återställde sedan `docs/` till senaste
committade version efteråt (`git checkout -- docs/`) så att inga
oavsiktliga deploy-ändringar ligger kvar i arbetskatalogen.
