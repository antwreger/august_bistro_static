# Fix 19: CTA:er integrerade i "Om August Bistro", spritsektionen borttagen

**Status:** Klar
**Filer:** `src/App.jsx`, `src/components/OmAugustBistro.jsx`, `src/components/SpritSektion.jsx` (borttagen)

## Problemet

Den fristående "Whiskey & Rom"-sektionen upprepade bara handlingar
som redan fanns i hero (samma länk till `/dryck`, samma "Boka"-knapp
som headern) utan att tillföra nytt innehåll — en extra sektion utan
eget syfte i besökarens resa nedåt på sidan.

## Ändringen

**`OmAugustBistro.jsx`** — la till en knapprad direkt efter
brödtexten, med samma `.btn_row`/`.btn`-klasser som redan används på
resten av sajten (ingen ny CSS skriven):

```jsx
<div className="btn_row" aria-label="Knapprad">
  <Link to="/dryck" className="btn">
    Whiskey & Rom
  </Link>
  <Link to="/dryckesprovningar" className="btn">
    Aktuella provningar
  </Link>
</div>
```

`.btn_row` var redan byggd för att ligga sida vid sida på desktop och
stapla på mobil (`flex-direction: column` under 560px) — exakt det
som efterfrågades, återanvänt rakt av.

**`App.jsx`** — tog bort `<SpritSektion />` och dess import.

**`SpritSektion.jsx`** — raderad. Efter att sektionen togs bort ur
`App.jsx` var filen helt oanvänd (bekräftat med `grep` innan
radering), så den lämnades inte kvar som dödkod.

## Navigation

- "Whiskey & Rom" → `/dryck` (samma sortimentsida som hero-knappen).
- "Aktuella provningar" → `/dryckesprovningar` (samma sida som
  navigationens "Dryckesprovning"-länk och headern) — **ingen**
  bokningsmodal öppnas längre härifrån, precis som efterfrågat.

## Vad som INTE ändrades

- Rubriken "Om August Bistro" och all brödtext — orörd.
- Knapparnas egen styling (`.btn`) — ärvs oförändrad, inklusive
  gårdagens piller-form/kant-uppdatering.
- CSS-reglerna för `.sprit-section`/`.sprit-content` i `index.css`
  lämnades kvar orörda (blir dödkod nu när komponenten är borta) —
  medvetet, för att hålla dagens ändring strikt begränsad till
  struktur/navigation som efterfrågat. Säg till om ni vill att jag
  städar bort dem i en separat, avgränsad omgång.

## Verifierat

- Skärmdump desktop: "Om August Bistro" avslutas nu direkt med två
  knappar sida vid sida, raka vägen till "Hitta Oss" — ingen egen
  "Whiskey & Rom"-rubrik eller sektion kvar.
- Länkarna pekar korrekt på `/dryck` respektive `/dryckesprovningar`
  (kontrollerat via DOM).
- Mobil (375px): knapparna staplar fullbredd, som väntat.
- `grep` bekräftade inga kvarvarande referenser till `SpritSektion`
  eller `#spritprovning` någonstans i kodbasen innan filen
  raderades.
- `npm run build`: rent, inga fel.
