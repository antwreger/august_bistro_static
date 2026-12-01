# Projektstatus – August Bistro Static

Uppdaterad 2026-12-01. Fas 1–2 och fade-korrigeringen är sparade på `main` i commit `4a2a73d720a095a165da011ba462eb8493a0e619`. Fas 3A (`/meny`) är sparad i commit `d0340549246bd47da29959570ec0ae5cb0e9ac26`. Fas 3B prioriterar efter användarens instruktion whiskey-/romkatalogen; denna checkpoint sparas efter uttryckligt godkännande av commit och push. Ingen deployment ingår.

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

## Fas 3A – statisk matmeny

- Ny Astro-route `/meny` med återanvänd `PublicLayout`, header, footer och bokningsdialog i testläge. Endast sidans interaktioner hydreras; hela menyn finns i HTML. Sidtitel, beskrivning, canonical `/meny`, Open Graph och noindex förrenderas.
- Befintlig markup flyttades till `src/components/MenuView.jsx` och delas mellan Vite och Astro. Vites API-hämtning, laddnings-/feltillstånd och bokningskontext ligger kvar i `Menu.jsx`. Ingen CSS ändrades; Vites genererade globala CSS är byte-identisk med referensen.
- `astro/data/menu.json` är en verifierad lokal kopia av livesidans publika `content/menu`, läst 2026-12-01 (källans uppdatering: 2026-11-19). Fyra sektioner och 16 rätter; samtliga namn, priser, ingredienser och tillägg bevarade exakt. Enkel kontroll vid build avvisar ogiltiga fälttyper. Ingen fullständig innehållsarkitektur eller synkronisering infördes.
- Gemensam ankarscroll körs även efter sid-/fontladdning för att bevara 80px-avståndet vid direktnavigering till `/meny#dynamic-menu`. Menysidan aktiverar inte startsidans extra fade-effekter, i enlighet med Vite-originalet.
- Inga nya beroenden. Utvecklings-/byggkommandon är oförändrade. `node qa/astro-menu.mjs` verifierar statisk Astro på port 4323 mot Vite-referens på 5173, med samma miljövariabler för separat Playwright som startsidans test. Referensens API mockas med lokala snapshots; oväntade anrop och skrivningar blockeras.
- Verifierat: Astro-build (två routes), Vite-build, oförändrad projektdokumentation efter build, exakt innehåll med och utan JavaScript, metadata, bokningsknappar i meny/header, fokusåtergång, avbryt/Escape, säkert testinskick och ankarnavigation. Layoutjämförelser på 1440×900 och 390×844: inga avvikelser i kontrollerade mått, färger, typsnitt eller avstånd. Fullsidesskärmbilder granskades; inga pixlar skilde mer än 10 färgnivåer per kanal efter att lazy-bilder laddats. Inga API-anrop/skrivningar eller hydreringsfel registrerades. Startsidan klarade sitt regressionstest inklusive 1,6s-karusellfade. Resultat och bilder finns i `../astro-menu-checks/` och `../astro-home-regression/`.

## Fas 3B – prioriterad whiskey- och romkatalog

- `/dryck` är statiskt genererad från lokal JSON med 160 whiskey och 22 rom. Unika original-ID:n och samtliga publika fält bevaras; gin exkluderas som i originalkatalogen. Inga databaser eller API-anrop behövs vid build eller visning. Den ursprungliga källan lästes endast för första importen.
- Gemensamma `CatalogueView` och `bottleData` återanvänder befintlig presentation, sökning, filtergrupper och CMS-fältmappning. Ingen befintlig CSS eller CMS-komponent ändrades. Astro använder en katalog-island och native produktdetaljer: samtliga detaljer förrenderas och går att öppna utan JavaScript. Extra CSS döljer endast native-markören och bevarar befintlig pilrotation.
- `npm run import:catalogue -- --input <lokal-export.json>` är en separat databasfri engångsimport. Ingen nätverkskod finns i verktyget. Publik fältlista hindrar lagerantal, revisioner, tenantuppgifter och dolda flaskor från att publiceras. Storleksändring över 20 procent och ogiltiga data stoppar importen före atomisk filersättning.
- Verifierat: Astro-build (tre routes), Vite-build, sex datakontrakt-/importtester samt befintligt `qa/bottle-ui-regression.mjs` för CMS-redigering, felhantering och stabila ID:n. `qa/astro-catalogue.mjs` verifierar samtliga 182 poster, sökning, kategorier, OR/AND-filter, resultatantal, URL-återställning, tangentbord och no-JavaScript-detaljer. Desktop 1440×900 och mobil 390×844: samma kontrollerade layout; jämförda vybilder hade inga pixlar med skillnad över 10 färgnivåer per kanal. Sökrespons i denna lokala körning: 27 respektive 22 ms (inte ett fältmått eller garanti).
- Inga oväntade API-anrop/skrivningar eller hydreringsfel registrerades. Resultat/bilder: `../astro-catalogue-checks/`. Inga nya beroenden, externa deployments eller produktionsskrivningar.
- **CMS-status:** gränssnittets fältformat och befintliga mockade redigeringsflöde är verifierade, men inloggning/Git-sparning/publicering är inte inkopplad i Astro. Befintligt CMS ska återanvändas med Git/JSON-lagring, aldrig med den gamla databasbackenden som mellanlösning. Se [CMS-kontraktet](CATALOGUE_CMS_CONTRACT.md).

## Kvarvarande risker och nästa steg

Startsidan, `/meny` och `/dryck` finns i Astro. Övriga publika routes finns tills vidare endast i Vite-appen. Öppettiderna är en daterad snapshot; ingen synkronisering eller fullständig innehållsmodell är implementerad. Kontaktadresskillnaden behöver avgöras före innehållsmigrering.

Safari/Firefox, verkliga mobiler, fullständig tillgänglighetsgranskning och Lighthouse/Core Web Vitals har inte testats. Installationen rapporterade 15 säkerhetsadvisories i beroendeträdet; dessa har inte detaljgranskats eller automatiskt åtgärdats. Säkerhetsgranskning återstår inför beta.

**Nästa rekommenderade uppgift:** koppla befintlig flaskredigering till säker Git/JSON-lagring i en isolerad CMS-etapp. Verifiera ett komplett spar-/byggflöde utan databas innan fler mindre prioriterade publika sidor migreras. Privata CMS-data behöver ett privat Git-utrymme eftersom kodrepot är publikt. Autentisering, verklig Git-sparning och publicering är fortfarande kvarvarande arbete; den gamla backendmiljön lämnas orörd.
