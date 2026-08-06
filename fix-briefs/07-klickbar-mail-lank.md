# Fix 7: Klickbar e-postlänk i Hitta Oss

**Status:** Klar
**Filer:** `src/components/HittaOss.jsx`, `src/components/hittaOss.css`

## Problemet

E-postadressen i kontaktsektionen ("E-post: info@augustbistro.se")
var ren text — gick inte att klicka på för att öppna mailprogrammet.

## Ändringen

`HittaOss.jsx` — gjorde adressen till en `mailto:`-länk:

```diff
- E-post: info@augustbistro.se
+ E-post: <a className="contact-link" href="mailto:info@augustbistro.se">info@augustbistro.se</a>
```

`hittaOss.css` — lade till minimal styling så länken smälter in i
den övriga texten istället för att bli standardblå/understruken, men
ändå har en tydlig hover/fokus-indikation i sajtens accentfärg:

```css
.contact-link {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.contact-link:hover,
.contact-link:focus-visible {
  color: var(--CTA_Color);
}
```

## Verifierat

- DOM-inspektion: länken har `href="mailto:info@augustbistro.se"`,
  rätt text, och ärver rätt textfärg (`rgb(204,204,204)`, samma som
  övrig brödtext).
- Ingen global `a`-styling fanns i projektet sedan innan, så utan
  denna CSS hade länken blivit standardblå — testade och bekräftade
  att `.contact-link` matchar textfärgen korrekt.

## Notis om tidigare felsökning (npm run dev)

Terminalbilden du delade visade att `npm run dev` kördes från
`/Users/anton/Desktop/august` — men `package.json` ligger i
undermappen `august_bistro_react`. Kommandot måste köras därifrån:

```bash
cd august_bistro_react
npm run dev
```

Du körde också `git init` i `/Users/anton/Desktop/august` (den yttre
mappen). Det skapade ett nytt, tomt git-repo där — separat från
`august_bistro_react`s befintliga repo. Troligen ofarligt, men värt
att känna till om du ser oväntat git-beteende i den yttre mappen.
