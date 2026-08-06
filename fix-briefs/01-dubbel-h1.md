# Fix 1: Dubbel <h1> på varje sida

**Status:** Klar
**Fil:** `src/components/Logo.jsx`

## Problemet

Varje sida hade två `<h1>`-taggar: en för logotypen i headern
(`Logo.jsx`) och en för hero-bilden på startsidan (`Hero.jsx`). Det
bryter mot regeln "en h1 per sida" och gör att skärmläsare och Google
inte kan avgöra vilken rubrik som faktiskt beskriver sidans innehåll.

## Ändringen

`Logo.jsx` gjorde loggan (varumärke, inte innehåll) till `<h1>`. Bytt
till `<div className="header-logo">` — samma klass, samma CSS, ingen
visuell skillnad. `Hero.jsx` rörs inte och är nu sidans enda `<h1>`.

```diff
- <h1 className="header-logo">
+ <div className="header-logo">
    <Link to="/" className="header-left" onClick={handleClick}>
      <p className="logo-p">August</p>
      <p className="logo-p-small">Bistro & Co. 2022</p>
    </Link>
- </h1>
+ </div>
```

## Varför div och inte t.ex. p?

`.header-logo` wrappar en `<Link>` som i sin tur innehåller två
`<p>`-element. En `<p>` får inte innehålla block-element som andra
`<p>`, så `<div>` är det korrekta valet här.

## Verifierat

- Körde dev-servern och kontrollerade rubrikträdet i DOM: endast en
  `<h1>` kvar (hero-bilden), resten av hierarkin oförändrad
  (h2 "Om August Bistro", h2 "Hitta Oss", h3 Adress/Kontakt/Öppettider).
- Skärmdump av headern: identiskt utseende före/efter, ingen CSS
  förlorades (`.header-logo` hade ingen egen styling, bara
  `.logo-p`/`.logo-p-small` som är oförändrade).

## Påverkar detta andra sidor?

Ja, i positiv bemärkelse — `Header`/`Logo` används på alla sidor, så
samtliga sidor tappar nu sin extra `<h1>` automatiskt. Kvarstående
problem (separat fix): flera sidor (t.ex. `/meny`) saknar fortfarande
en egen sidrubrik och hoppar direkt från h1 till h3.
