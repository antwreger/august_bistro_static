# Fix 9: Spritsektionen — en gemensam "Whiskey & Rom"-knapp

**Status:** Klar
**Fil:** `src/components/SpritSektion.jsx`

## Ändringen

På din begäran: tog bort "Whiskeysortiment" och "Romsortiment" som
separata länkar och ersatte dem med samma knapp som redan finns i
hero-sektionen ("Whiskey & Rom" → `/dryck`, utan kategorifilter).

```diff
- <Link to="/dryck?category=whiskey" className="btn">
-   Whiskeysortiment
- </Link>
- <Link to="/dryck?category=rom" className="btn">
-   Romsortiment
- </Link>
+ <Link to="/dryck" className="btn">
+   Whiskey & Rom
+ </Link>
  <button onClick={() => openModal()} className="btn CTA_btn">
    Boka
  </button>
```

Spritsektionen har nu två knappar istället för tre: "Whiskey & Rom"
(samma text/länk/stil som hero-knappen) och "Boka" (fylld, se fix 8).

## Verifierat

- Skärmdump av startsidan: knapparaden visar "Whiskey & Rom" +
  "Boka", ingen "Romsortiment" kvar.
- Länken leder till `/dryck` utan `?category=`-parameter, dvs hela
  sortimentet — samma beteende som hero-knappen.

## Notis

`/dryck?category=whiskey` och `/dryck?category=rom` (kategorifiltren)
finns kvar och fungerar precis som innan — det är bara *länkarna in
till dem från startsidan* som togs bort. Om ni vill länka direkt till
ett filtrerat sortiment någon annanstans går det fortfarande bra.
