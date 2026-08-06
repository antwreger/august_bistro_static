# Fix 18: Hero-CTA:n förfinad — lika bredd, tätare, mer diskret glas

**Status:** Klar
**Filer:** `src/components/Hero.jsx`, `src/components/hero.css`

## Layout — lika bredd, staplade

`Meny` och `Whiskey & Rom` wrappas nu i en gemensam `.hero-cta-group`
i `Hero.jsx`. Klassisk CSS-teknik utan JS: `width: fit-content` på
gruppen gör att den krymper till den bredaste knappens naturliga
bredd ("Whiskey & Rom"), och `align-items: stretch` (flex-column) gör
att den kortare "Meny"-knappen sträcks ut till exakt samma bredd.
Ingen hårdkodad pixelbredd någonstans — om texten någonsin ändras
justerar sig bredden automatiskt.

```css
.hero-cta-group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: fit-content;
  margin-top: 24px;
  gap: 18px;
}
.hero-cta-group .btn {
  margin-top: 0;
}
```

`.btn`s vanliga `margin-top: 20px` nollställs inuti gruppen så att
`gap: 18px` blir den enda källan till mellanrum mellan knapparna —
och `margin-top: 24px` på gruppen ger fortsatt generöst andrum mellan
brödtexten och första knappen, oberoende av knapparnas eget mellanrum.

## Glaseffekten — nedtonad

```diff
- background-color: rgba(0, 0, 0, 0.38);
- backdrop-filter: blur(10px);
+ background-color: rgba(0, 0, 0, 0.7);
+ backdrop-filter: blur(6px);
+ box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
```

Läses nu som en solid, elegant knapp med bara en antydan av
transparens/djup, inte ett tydligt glasmorphism-uttryck. Guldkanten
(1.5px) och piller-formen är oförändrade sedan förra fixen.

Hover-regeln skrivs om explicit igen (samma mönster som förra
gången) så att både bakgrundsfärg och box-shadow garanterat vinner
över viloläget vid specificitets-oavgjort — annars hade den nya
subtila skuggan riskerat att inte försvinna vid hover.

## Verifierat

- Beräknade CSS-värden: båda knapparna exakt `181.26px` breda,
  `gap: 18px`, `margin-top: 24px`, `background: rgba(0,0,0,0.7)`,
  `backdrop-filter: blur(6px)`, `box-shadow` subtil, `border: 1.5px`
  guld, `border-radius: 9999px`.
- Skärmdump desktop: knapparna staplade, lika breda, tydligt mer
  solida än innan — ölglaset skymtar bara svagt igenom.
- Hover: "Meny" växlar till fylld guld + glöd, exakt som tidigare.
- Mobil (375px): samma layout håller, centrerat, ingen overflow.
- Övriga CTA-knappar (spritsektion, meny, dryckesprovning,
  bokningsmodal) opåverkade — glaseffekten är fortsatt skopad
  enbart till `.hero-content .btn`.
- `npm run build`: rent, inga fel.
