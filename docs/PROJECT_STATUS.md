# Projektstatus – August Bistro Static

Uppdaterad 2026-12-01. Publika Astro-sidor och lokalt CMS för katalog, matmeny, öppettider och kontakt är färdiga för lokal granskning. Katalogcheckpointen `7d8a850` följs av denna samlade kodleverans till `main`. Ingen extern deployment har gjorts; kontrollera aktuell commit med `git log -1`.

## Prioritet och beslut

- Whiskey-/romkatalogen är produktens högsta prioritet.
- Nya Astro-versionen och dess CMS ska vara helt databasfria. Befintligt CMS betyder återanvänt gränssnitt/arbetsflöde, inte gammal backendlagring.
- Användaren har skjutit upp privata GitHub-repon och externa CMS-tjänster tills produkten är färdig. Nu används endast lokal JSON/Git utan remote; inga nya betaltjänster eller externa repos har skapats.
- En större UX-genomgång väntar. Nu har endast kategorinamnens kontrast rättats och den redundanta ”Alla”-knappen tagits bort. Whiskey/Rom avgränsar; nytt klick på vald kategori visar båda.

## Genomfört

1. Avgränsad inventering av React 19/Vite 7-appen, routing, CSS, innehållshämtning och SEO.
2. Separat Astro 7.4.13 med officiell React-integration 7.1.9. Startsidan förrenderas med återanvänd design, lokala verifierade öppettider och små islands. Karusellens verkliga övertoning på 1,6s har verifierats.
3. `/meny`: fyra sektioner och 16 rätter från en verifierad lokal publik snapshot. Presentation delas med Vite.
4. `/dryck`: 160 whiskey och 22 rom med original-ID:n, alla publika detaljer i HTML, lokal sökning, kategorier, OR/AND-filter, resultatantal och URL-återställning. Native produktdetaljer går att öppna utan JavaScript. Gin exkluderas som i originalet; lagerantal, dolda flaskor och administrativa revisioner publiceras inte.
5. Lokalt CMS på `/ab-admin-portal`: befintlig `BottleManager` skriver en JSON-fil per flaska till en ignorerad lokal Git-katalog. Skapa, redigera, dölj, radera, historik och återställning stöds med versionskontroll. Sparning och lokal publicering är separata. Publicering kör en riktig Astro-build med egen cache/output och behåller den fungerande katalogen om validering/build misslyckas. Tester använder en isolerad projektkopia, inte riktiga användardata.
6. Katalogens lokala CMS-flöde färdigställt: **Borttagna flaskor** återställer senast sparat innehåll med samma ID, synlighet och lagerantal. Borttagningsposter i historiken kan inte väljas som innehåll. Separat säkerhetskopiering och återställning till ny innehållskatalog dokumenteras i `docs/LOCAL_CMS.md`; ingen automatisk/extern backup har konfigurerats.
7. Aktuellt migrerat: `/aktuellt`, statisk sidindelning och `/news/<id>` med förrenderade artiklar, metadata, lokal bild och delad bokningsinteraktion. Befintlig design bevaras; kortpresentation delas med Vite. Ny 404-sida återanvänder originalets utseende. Livesidans nyhetskälla innehöll noll inlägg; fem tydligt märkta lorem ipsum-artiklar och en AI-genererad illustrationsbild har lagts till på användarens uttryckliga begäran. Ersätt testinnehållet före beta/produktion. Se `docs/STATIC_NEWS.md`.
8. Dryckesprovningar migrerade: `/dryckesprovningar` och båda `/tasting/<id>` med verifierad lokal publik snapshot och lokala bilder. Befintliga ID:n, ordning, innehåll och design bevaras. Bokningsdialogen får valt datum/tid/titel; vanlig bordsbokning förblir separat. Inga riktiga utskick. En passerad provning och en fullbokad-markering finns i originalet och bevaras; platsantal är inte verifierad aktuell tillgänglighet. Se `docs/STATIC_TASTINGS.md`.

9. Matmeny, öppettider och kontakt kopplade till lokal JSON/Git. Befintliga meny-/öppettidsredigerare återanvänds. Menyn har stabila sektions-/rätt-ID:n och sparas som ett dokument med versionskontroll; timmar och kontakt är separata dokument. Historik/återställning och gemensam publicering bygger alla publika uppgifter från samma version. Footer och Restaurant-schema använder samma kontaktkälla. Storlekskontroll stoppar oväntad menykrympning; fel vid bygge/hanterat filbyte behåller tidigare publicering. Inga nya beroenden.

## Struktur och gränser

`astro/pages`, `astro/layouts/PublicLayout.astro`, `astro/islands` och `astro/data` utgör nya sidan. `src/components` och `src/utils/bottleData.js` delas med Vite/CMS. `scripts/cms` är den lokala JSON-/Git-tjänsten. Gammal Vite-app och `platform-api` finns kvar som referens men används inte som backend för Astro-CMS:et.

Befintlig CSS-importordning, bilder och fonter återanvänds. Statisk SEO finns i layouten; samtliga Astro-lägen har noindex. Full sitemap/omdirigeringar återstår. Båda byggverktygen skyddar `docs/`; output är `dist-astro/`, `dist-vite/` och `dist-pages/`.

## Lokala kommandon

Node ≥22.23.4 krävs. Starta från repositoryroten:

```sh
npm run dev:cms
npm run dev:astro
npm run build:astro
npm run dev
npm run build
```

CMS-API: `127.0.0.1:8787`, Astro: `127.0.0.1:4321`. Detaljer om lokal session, sparning, publicering och privata filer finns i [LOCAL_CMS.md](LOCAL_CMS.md). `.local-cms/` har egen Git-historik, ingen remote och ignoreras/blockeras i kodrepot/devservern. Verkliga lagerantal och dolda poster har inte importerats; sådana uppgifter gissas inte. Säkerhetskopiera lokal innehållskatalog separat.

Vites vanliga testbuild använder `VITE_API_URL=https://qa-api.august.invalid VITE_TENANT_SLUG=poc`; inga API-anrop görs av builden. Astro behöver inga databas-/API-variabler. `import:catalogue` är en uttrycklig engångsimport från lokal fil, inte en synk mot gammal backend.

## Verifiering

- Astro- och Vite-build godkända; projektdokumentationen bevarades byte-för-byte vid byggkontrollerna.
- Katalogens 182 poster, sökning/filter, URL-länkar, tangentbord och no-JavaScript-detaljer verifierade i Chrome på 1440×900 och 390×844. Även de avgränsade kategoriförändringarna har kontrollerats: synliga rubriker, ingen ”Alla”-knapp och avval med nytt klick. Astro/Vite-jämförelsen passerar.
- 16 tester för CMS/datakontrakt, Git-sparning, samtidighetskonflikter, idempotenta försök, validering, radering/återställning, misslyckad commit/build och avbruten operation passerar. De nya testerna verifierar listan över borttagna flaskor, skydd mot föråldrad återställning samt återhämtning av privat innehåll och Git-historik från en separat kopia utan originalkatalogen. Befintligt `bottle-ui-regression.mjs` passerar.
- Isolerat Chrome-test verifierar skapa → redigera/dölja → riktig Astro-build → radera → återställa via listan på mobil, samt individuell versionshistorik. ID, dold status och lagerantal bevaras vid återställning; privata data saknas i publiceringen. HTTP-test verifierar session, origin/CSRF och HttpOnly-cookie. Inga externa skrivningar eller ändringar av riktiga katalogfiler gjordes.
- Privata lokala filer blockeras med tidig devserver-middleware, även via kodade adresser och `/@fs`. Direkt HTTP-kontroll passerar efter omstart av utvecklingsservern.
- Aktuellt: 3 nya kontraktstester passerar (19 totalt med katalog/CMS). Isolerad build med tom nyhetskälla visar originalets tomläge. Chrome-jämförelsen mot sparad Vite-referens matchar layout/typografi/färger för list- och detaljsida på desktop/mobil. Sidindelning och artiklar fungerar utan JavaScript; metadata, lokala bilder, bokningsdialog, mobilmeny och riktig HTTP 404 verifierade. Inga oväntade externa anrop eller JavaScript-/hydrationsfel. Admin-CSS har isolerats till CMS-routen för att undvika påverkan på publika nyhetskort.
- Provningar: 4 nya kontraktstester passerar (23 totalt). Isolerade builds verifierar tom källa och femposter med statisk sidindelning, utan ändring av riktiga data. Chrome-jämförelsen matchar originalets layout/typografi/färger för listan och båda detaljsidorna på 1440/390 px. Förval, testutskick utan nätverksanrop, stängning/fokus, vanlig bordsbokning, mobilmeny, no-JavaScript och HTTP 404 passerar; inga JavaScript-/hydrationsfel. Aktuellt-regressionen passerar efter delning av listlayout och utökning av bokningsinteraktionen. Testskript och avgränsningar finns i `docs/STATIC_TASTINGS.md`.
- Testfiler: `qa/astro-catalogue.mjs`, `qa/catalogue-contract.test.mjs`, `qa/local-cms.test.mjs`, `qa/local-cms-e2e.mjs`. Playwright finns separat; `PLAYWRIGHT_MODULE`, `CHROME_PATH` och `QA_OUT` kan anges. Resultat/bilder ligger utanför kodrepot i `../astro-catalogue-checks/`, `../astro-catalogue-ux-checks/` och `../local-cms-checks/`.

- Utökat CMS: 6 nya tester verifierar separata dokument, stabila meny-ID:n, konflikter, historik, validering, storleksvakt samt rollback efter ett sent publiceringsfel. Totalt 29 kontrakts-/lagringstester. Isolerat Chrome-test verifierar verklig menyredigering, öppettider, mobil kontaktredigering, Git-sparning, gemensam Astro-publicering, uppdaterad footer/Restaurant-schema och opublicerad återställning. Riktiga användardata ändrades inte av testerna.

## Kvarvarande arbete

CMS-sessionen är endast lokal datoråtkomst, inte extern personalautentisering. Extern Git-lagring/serverless-publicering väljs senare. CMS för Aktuellt, provningar och bilduppladdning återstår. Aktuellt använder tills vidare lokal test-JSON. Verklig separat säkerhetskopia av användarens innehåll behöver ordnas enligt instruktionen; återställning är verifierad med isolerade testdata.

Full tillgänglighetsgranskning, Safari/Firefox, verkliga mobiler och Core Web Vitals återstår. Befintligt beroendeträd har 15 rapporterade säkerhetsadvisories som inte detaljgranskats. Skillnaden mellan livesidans och kodbasens e-postadress behöver avgöras före lansering.

Nästa rekommenderade utvecklingsetapp är lokalt CMS för Aktuellt och provningar, inklusive lokal bildhantering. Behåll lokal JSON/Git och samma separata spar-/publiceringsflöde. Starta inte nästa utvecklingsfas eller en större UX-genomgång utan separat instruktion. Originalrepo, produktion, DNS och databas är orörda.
