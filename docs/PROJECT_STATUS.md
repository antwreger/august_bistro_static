# Projektstatus – August Bistro Static

Uppdaterad 2026-12-01. Fas 1 och fas 2 slutförda lokalt. Underlag: `main`, commit `ff7e5a03d79f741e83e01eba9ce7462d9164646e`. Denna checkpoint samlar projektinstruktioner, inventering, Astro-proof of concept och fade-korrigering för versionshantering i `antwreger/august_bistro_static`, efter användarens uttryckliga godkännande av commit och push. Ingen deployment ingår.

## Genomförda faser

**Fas 1:** avgränsad inventering av React 19/Vite 7-appen. Publika routes: `/`, `/meny`, `/dryck`, `/aktuellt`, `/dryckesprovningar`, `/news/:id`, `/tasting/:id` samt felvyer. CMS ligger under `/ab-admin-portal/*`; backend är separat i `platform-api/`. API-hämtning i React-effekter, Router/BookingContext och klientgenererad SEO identifierades som migrationsgränser. Designtillgångar finns i `src/index.css`, komponent-/sid-CSS, `src/images`, `src/fonts` och `public`.

**Fas 2:** endast `/` har fått statisk Astro-generering. `astro/layouts/PublicLayout.astro` innehåller språk, sidtitel, beskrivning, canonical, Open Graph, Twitter och Restaurant-JSON-LD direkt i HTML. Statisk header, presentation och footer återanvänder befintliga React-komponenter. Två islands hanterar karusell respektive navigation/scroll/bokningsdialog. Hela startsidan hydreras inte.

## Tekniska beslut

- Separat `astro/` som Astro-källkatalog; Vite-entry/routing/CMS behålls.
- Nya direkta utvecklingsberoenden: `astro` 7.4.13 och officiella `@astrojs/react` 7.1.9, låsta i `package-lock.json`. Befintliga direkta beroendens installerade versioner ändrades inte. Kräver Node ≥22.23.4; verifierat med Node 24.22.3.
- `astro/styles/home.css` importerar oförändrade stilar i den ursprungliga Vite-buildens ordning. Astro-specifik transform tar bort komponenternas dubbla CSS-importer för att bevara kaskaden. Vite påverkas inte av transformen. Bilder/fonter återanvänds.
- Små bakåtkompatibla props skiljer vanliga länkar och lokalt innehåll från Vites Router/API-flöde. Karusellens `matchMedia` läses efter montering med stabilt första renderingsläge.
- Ett delegerat klick på `data-booking-trigger` öppnar en enda bokningsdialog; ingen delad island-store behövs. `previewOnly` blockerar inskick före API-koden. Ingen persondata sparas.
- `astro/data/home.json` är en lokal ögonblicksbild av livesidans publika öppettider, hämtad 2026-12-01 efter användarens instruktion. Källans uppdatering: 2026-11-26. Ordinarie tider och samtliga fyra datumavvikelser har bevarats. Käll-URL:er finns i filen; inga runtime-anrop används.
- Restaurant-namn, telefon och adress kontrollerades mot livesidans publika JavaScript. Overifierade koordinater, prisnivå, kökstyp och åtkomstpåstående utelämnades. Befintlig titel/beskrivning behölls. E-post utelämnas ur JSON-LD eftersom livesidan visar `augustbistro@outlook.com` medan kodbasen visar `info@augustbistro.se`; den befintliga kontakttexten ändrades inte.
- Alla Astro-lägen har noindex. Separata robots/headers-filer och CSP blockerar externa API-anslutningar och formulärnavigation. Detta ersätter inte framtida åtkomstskydd för beta. Ingen sitemap eller omdirigeringsstruktur migrerades.
- Astro skriver till `dist-astro/`, Vite till `dist-vite/` och Pages-läget till `dist-pages/`. Båda byggverktygen avvisar output i `docs/`, dess underkataloger eller överordnade kataloger. Befintligt deploy-skript pekar på Vites nya output, men har inte körts.

## Lokala kommandon

Kör från repositoryts rot efter `npm ci`:

```sh
npm run dev:astro
npm run build:astro
npm run preview:astro
npm run dev
npm run build
npm run build:pages
```

Vites vanliga build kräver fortfarande sina tidigare API-/tenant-variabler. Testbuilden använde `VITE_API_URL=https://qa-api.august.invalid VITE_TENANT_SLUG=poc`; builden kontaktar inte API:et. Astro kräver inga API-variabler. I den begränsade agentmiljön användes CLI:erna direkt med den tillgängliga Node-runtime och `ASTRO_TELEMETRY_DISABLED=1`.

`node qa/astro-poc.mjs` kör fokuserad webbläsar-QA mot Astro på port 4321 och en Vite-referens på 5173. Playwright behöver finnas separat; `PLAYWRIGHT_MODULE`, `CHROME_PATH`, `ASTRO_URL`, `VITE_URL` och `QA_OUT` kan anges. Referensen ska byggas med ovanstående ofarliga API-URL; testet mockar endast öppettider och blockerar oväntade anrop/skrivningar.

## Verifierat

- Astro-build: en statisk route, utan fel. Utvecklingsserver: HTTP 200.
- Vite-standardbuild och Pages-build: godkända.
- Avsiktliga försök att bygga till `docs/` avvisades av både Astro och Vite. Dokumentationen behölls byte-för-byte vid byggkontrollerna.
- Chrome, 1440×900 och 390×844: samma kontrollerade layoutmått, typsnitt, färger och avstånd som referensen. Skärmbilder granskade; pixeljämförelsen fann inga skillnader över 10 färgnivåer per kanal.
- Statiskt innehåll/öppettider, en H1, språk, canonical, metadata och Restaurant-JSON-LD verifierade. JavaScript avstängt: centralt innehåll, öppettider och första hero-bilden synliga.
- Mobilmeny/Escape, länkmål, ankarscroll, bokningsdialogens öppning/stängning och testinskick godkända. Karusellen växlar bild; reduced-motion behåller första bilden.
- Inga oväntade API-anrop/skrivningar, webbläsarfel eller hydreringsfel registrerades. Testresultat och bilder finns i `../astro-poc-checks/` utanför repositoryt. `git diff --check` godkänd.

## Korrigering efter fas 2: bildspelets fade

Den inkommande bilden monterades tidigare direkt med full opacitet, vilket kunde dölja uttoningen. Karusellen monterar nu nästa bild osynligt i förväg så att befintlig CSS kan övertona under 1,6 sekunder. Ingen CSS eller övergångstid ändrades. Regressionstestet mäter nu mellanliggande opacitet för både inkommande och utgående bild.

Verifierat 2026-12-01 i Chrome: två efterföljande övertoningar i både Astro-dev och statisk build, fungerande reduced-motion och inga webbläsarfel. Astro- och Vite-build godkända. Resultat: `../astro-poc-checks/carousel-fade.json`. Den tidigare kontrollen av enbart bildbyte var otillräcklig för att verifiera fade.

## Kvarvarande risker och nästa steg

Endast startsidan finns i Astro. Länkar till övriga publika sidor behåller rätt sökvägar men deras målsidor finns tills vidare bara i Vite-appen. Öppettiderna är en daterad snapshot; ingen synkronisering eller fullständig innehållsmodell är implementerad. Kontaktadresskillnaden behöver avgöras före innehållsmigrering.

Safari/Firefox, verkliga mobiler, fullständig tillgänglighetsgranskning och Lighthouse/Core Web Vitals har inte testats. Installationen rapporterade 15 säkerhetsadvisories i beroendeträdet; dessa har inte detaljgranskats eller automatiskt åtgärdats. Säkerhetsgranskning återstår inför beta.

**Nästa rekommenderade uppgift:** en separat beställning för fas 3: migrera resterande publika routes och återanvänd layouten med bevarade URL:er och design. Fastställ uttryckligen lokalt testinnehåll för dessa sidor tills innehållsmigrering beställs. CMS, autentisering, databas och bokningsbackend har inte migrerats. Ingen deployment eller produktionsändring har genomförts.
