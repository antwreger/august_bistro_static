# Fix 20: "Provningar"-knappen fylld + navbar-text ändrad

**Status:** Klar
**Filer:** `src/components/OmAugustBistro.jsx`, `src/components/Header.jsx`

## Ändringen

**`OmAugustBistro.jsx`** — knappen som tidigare hette "Aktuella
provningar" (kontur, samma stil som "Whiskey & Rom") heter nu
"Provningar" och är fylld precis som Boka-knapparna:

```diff
- <Link to="/dryckesprovningar" className="btn">
-   Aktuella provningar
- </Link>
+ <Link to="/dryckesprovningar" className="btn CTA_btn">
+   Provningar
+ </Link>
```

Länken (`/dryckesprovningar`) är oförändrad — bara text och stil
ändrades.

**`Header.jsx`** — navigationslänken "Dryckesprovning" heter nu
"Provningar":

```diff
- <Link to="/dryckesprovningar">Dryckesprovning</Link>
+ <Link to="/dryckesprovningar">Provningar</Link>
```

Eftersom `MobileNav` återanvänder samma `#primary-nav`-DOM (ingen
egen kopia av menylänkarna) uppdaterades mobilmenyn automatiskt med
samma ändring — ingen separat fil att röra.

## Vad som INTE ändrades

- Sidans egen rubrik ("Kommande dryckesprovningar") och URL:en
  `/dryckesprovningar` — bara navbar-texten och knapp-etiketten,
  precis det som efterfrågades.

## Verifierat

- Skärmdump: navbaren visar "Provningar" istället för
  "Dryckesprovning", och Om Oss-sektionens andra knapp är nu fylld
  guld med texten "Provningar", visuellt identisk med
  Boka-knapparna på övriga sidan.
- `npm run build`: rent, inga fel.
