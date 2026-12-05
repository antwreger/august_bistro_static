# Etapp 3 · Responsiv CRUD och säkra sparutfall

Genomförd 2026-12-05 i det statiska Astro-CMS:et. Kodbasen utgår från `b2d98ce751749c0bc5f34b75b0f6de26fd95f5bb` och de lokala P1-rättningarna efter etapp 2. Mätningarna använder isolerat testinnehåll. Ändringarna är lokala och omfattar ingen driftsättning, produktionskonfiguration eller trafik till augustbistro.se.

## Kartläggning och ändringar

| Konfliktgräns | Tidigare beteende | Lokalt verifierat beteende |
|---|---|---|
| Flaska | En pågående radering kunde spärra radåtgärder i hela listan. Vid transportfel avgjorde en kontrolläsning om raden såg borttagen ut. | Sparning, radering och återställning spärrar samma ID. Listan visas direkt efter inskickad sparning och andra rader går att hantera. En rad tas bort efter bekräftelse. Försenad avstämning uppdaterar bara aktuellt ID. |
| Matmeny, Öppettider, Kontaktuppgifter, Aktuellt och Provningar | Varje dokument skrevs som en enhet. Matmeny, Aktuellt och Provningar visade optimistiskt raderad post och kunde lägga tillbaka en äldre kopia vid fel. | Samma dokument är skrivgränsen. Visningen behåller senast bekräftat innehåll medan radering pågår. Dokumenten bekräftar sparning från serversvaret och utkast behålls vid fel eller revisionskonflikt. |
| Historik och återställning | Historik för två flaskor kunde komma tillbaka i omvänd ordning. Återställning kunde spärra orelaterade sektioner. | En ny begäran, stängning eller sektionsbyte ogiltigförklarar tidigare svar. Jämförelsevyn nollställs för nytt objekt. Återställning använder flaskans ID eller dokumentets nyckel. |
| Publicering | Servern reserverade publiceringen i Git och spärrade skrivningar vid pågående eller osäker publicering. | Samma kontroll körs på varje Git-försök för nya innehållsskrivningar och avbrytanden. Kontroll av en befintlig sparåtgärd är läsande. GitHub Actions och Astro-bygget har samma publiceringsflöde. |

Raderings- och utkastbekräftelser i Astro använder en namngiven dialog med Escape, avbrytknapp och fokusretur. Dialogen stängs vid bekräftelse och status visas direkt. Webbläsarens varning för osparade ändringar används fortfarande vid dokumentnavigering. Ändringarna finns i [arbetsytan](../astro/islands/LocalCms.jsx), [flaskediteraren](../src/components/admin/BottleManager.jsx), [flasklistan](../src/components/admin/BottleList.jsx), [bekräftelsedialogen](../src/components/admin/CmsConfirmation.jsx), [historikdialogen](../src/components/admin/CmsHistoryDialog.jsx) och [ordningskontrollen](../src/utils/cmsReadOrder.js). Dokumentändringarna finns i [matmenyn](../src/components/admin/FoodMenuManager.jsx), [öppettider](../src/components/admin/HoursManager.jsx), [kontakt](../astro/islands/ContactManager.jsx), [aktuellt](../src/components/admin/NewsManager.jsx) och [provningar](../src/components/admin/TastingManager.jsx).

## Dataintegritet och återhämtning

- **Idempotens.** Workern binder varje `X-CMS-Operation` till Access-identiteten, metod, sökväg, `If-Match` och normaliserad begäran. Bildbegäran binds till bildens bytehash och typ. En annan begäran med samma ID avvisas. Den privata Git-posten för utfallet skapas i samma `expectedHeadOid`-transaktion som innehållet och eventuellt katalogindex eller återställningspost. Omförsök får samma sparresultat. Ett nyare Git-HEAD exponeras därför aldrig som den ursprungliga operationens commit. [Worker](../cloudflare/worker.mjs) · [Lagring](../cloudflare/content-store.mjs) · [GitHub-klient](../cloudflare/github-content.mjs)
- **ABA och gamla objektgenerationer.** Varje faktisk flaskändring får en ny privat generationsmarkör. Dokument får en generationsmarkör i JSON-whitespace som lämnar de lästa värdena och dokumentstrukturen intakta. Blobbaserade revisioner kan fortfarande läsas från gamla filer. `If-Match`, originalrevisionen och `expectedHeadOid` kontrolleras även efter en konkurrerande commit. Historisk återställning använder aktuell borttagningspost när flaskan saknas. Ingen migrering krävs. [Lagring](../cloudflare/content-store.mjs)
- **Obekräftat utfall.** Ett avbrutet API-svar frigör bara klientens väntan på det ursprungliga anropet. Samma flask-ID eller dokument är skrivspärrat i fliken tills ett auktoritativt besked hämtas. En tom kontrolläsning behandlas som väntande. Användaren kan kontrollera operationen eller avbryta den om den ännu inte sparats. Avbrytandet tävlar om samma Git-HEAD och skapar en spärrpost, så en fördröjd commit får antingen hinna före och visas som sparad eller stoppas vid ref-konflikten. Efter omladdning finns identifierare och etikett kvar i flikens `sessionStorage`. Vid bekräftad radering eller återställning hämtas aktuell flaska. Ett öppet dokumentutkast bevaras även om det kräver manuell avstämning med senast sparad version. [Transport](../src/utils/localCmsData.js) · [Client state](../src/utils/cmsOperations.js) · [Åtgärdspanel](../src/components/admin/CmsOperationRecovery.jsx)
- **Publicering.** Kvittoposterna ingår inte i innehållsfingeravtrycket och skickas inte med publika filer. Ett kvitto utan innehållsändring skapar därför inga opublicerade innehållsändringar. En ändrad generationsmarkör i själva innehållsfilen innebär en ny sparad revision och kan ge en opublicerad ändring även om fältvärdena återgått till publicerade värden. [Fingeravtryck](../cloudflare/validation.mjs) · [Publiceringsstatus](../cloudflare/publication.mjs)

## Regressioner och tester

| Scenario | Före | Efter |
|---|---|---|
| Flask- och dokumentinnehåll A → B → A, sedan gammal revision | Den gamla flaskrevisionen blev identisk i det permanenta testets ABA-assertion. | Nya revisioner för både flaska och dokument. Fördröjda ändringar avvisas och Git-innehållet förblir korrekt. |
| Förlorat raderingssvar och för tidig kontroll | Den tidigare granskningen visade besked om att flaskan fanns kvar innan raderingen hann committa. Det nya kontraktstestet fick 404 från den äldre Workern där 202 `unknown` krävs. | Testet verifierar fortsatt låsning med den ursprungliga flaskfilen kvar, därefter bekräftelse via samma ID och exakt en borttagningspost. Chrome provar också förlorat svar efter commit samt återhämtning efter omladdning. |
| Fördröjt historiksvar för A efter val av B | Samma Chrome-assertion återgav felet. Dialogens rubrik bytte tillbaka till A. | Rubriken förblir B. Ett separat deterministiskt test verifierar att även stängning ogiltigförklarar väntande svar. |
| Upprepade klick och direkta omförsök | Tidigare klick- och publiceringsprov utgör referens. | Chrome anropar skapa, spara, bekräfta radering och återställ tio gånger per prov. Git-fixturens fil, index och återställningspost jämförs. Tio direkta omförsök återger samma resultat; annan payload avvisas. |
| Konkurrens, validering och rollback | Revisionskonflikter, CAS och P1-test fanns redan. | Oberoende flaskor kan ändras samtidigt, även i Chrome. Två sessioner konkurrerar inom samma dokument. Felaktig payload avvisas. Återspelning av gammal radering och gammal återställning påverkar inte en senare cykel. Avbrytande innan Git-commit bevarar fil och index. |
| Publicering och fel | Tidigare prov för osäker dispatch, fördröjd återställning och byggfel. | Tidigare P1-tester passerar. Testsuiten kontrollerar även blockerad ny skrivning och blockerat avbrytande under publicering, statusfel, återanslutning och kvarvarande utkast. |

**Resultat.** 100 ordinarie tester och 3 separata tester passerade. Astro-byggen för publik och hosted testvariant passerade. Cloudflare Workerd och Chrome passerade fyra scenarier med signerad Access, autentiserade medier och publiceringsdispatch. Lokala Chrome-proven passerade 11 katalog-/CMS-scenarier och 7 redaktionella scenarier. Chrome-baslinjen använder en isolerad Worker-fixtur. Workerd-provet kör den bundlade Workern och simulerar dess GitHub-svar.

Permanenta tester finns i [API-regressionerna](../qa/cms-stage3.test.mjs), [flikens operationsregister](../qa/cms-stage3-client.test.mjs), [historikens ordningskontroll](../qa/cms-stage3-history.test.mjs) och [Chrome-stressproven](../qa/helpers/cms-stage3-browser.mjs). [Baslinjeverktyget](../qa/cms-stage1-baseline.mjs), [Workerd-provet](../qa/hosted-worker-runtime.mjs), [Workerds Chrome-hjälpare](../qa/helpers/hosted-browser.mjs) och de två [lokala](../qa/local-cms-e2e.mjs) och [redaktionella](../qa/editor-cms-e2e.mjs) sviterna kör samma normala ingångar med nya assertions för etapp 3.

## Prestanda

Samma syntetiska browserprofil som etapp 1 och 2 med 183 publika flaskor, Chrome 158, Node 24 och 20 ms simulerad latens per GitHub-anrop. Tider i millisekunder. p50/p95 bygger på 20 prov per operation. Publiceringsstart är ett prov. Första feedback är tiden tills Playwright observerade ändringen. [Mätresultat](CMS_STAGE3_RESULTS.json) · [Etapp 1](CMS_STAGE1_BASELINE.md) · [Etapp 2](CMS_STAGE2_REPORT.md)

| Operation | Etapp 1 totalt p50 / p95 | Etapp 2 totalt p50 / p95 | Etapp 3 totalt p50 / p95 | Första feedback etapp 3 p50 | Lås från första feedback p50 | CMS-/GitHub-anrop p50 |
|---|---:|---:|---:|---:|---:|---:|
| Start, kall | 283 / 300 | 307 / 331 | 298 / 316 | 67 | 0 | 4 / 9 |
| Start, varm | 149 / 165 | 231 / 243 | 226 / 243 | 33 | 0 | 3 / 9 |
| Matmeny | 144 / 159 | 149 / 166 | 137 / 152 | 51 | 0 | 3 / 9 |
| Öppettider | 136 / 156 | 145 / 166 | 137 / 165 | 42 | 0 | 3 / 9 |
| Kontaktuppgifter | 127 / 141 | 125 / 141 | 127 / 157 | 42 | 0 | 3 / 9 |
| Aktuellt | 200 / 208 | 204 / 216 | 203 / 234 | 48 | 0 | 3 / 9 |
| Provningar | 202 / 228 | 214 / 238 | 203 / 221 | 56 | 0 | 3 / 9 |
| Flaskor | 164 / 185 | 185 / 198 | 175 / 191 | 59 | 0 | 3 / 9 |
| Kategorifilter | 38 / 45 | 41 / 47 | 39 / 47 | 39 | – | 0 / 0 |
| Flasksökning | 10 / 10 | 8 / 10 | 7 / 11 | 7 | – | 0 / 0 |
| Skapa flaska | 415 / 449 | 419 / 423 | 418 / 422 | 32 | 180 | 2 / 11 |
| Redigera flaska | 419 / 422 | 423 / 426 | 423 / 428 | 40 | 180 | 2 / 11 |
| Radera flaska | 460 / 483 | 467 / 486 | 426 / 430 | 29 | 151 | 2 / 11 |
| Återställa flaska | 643 / 648 | 648 / 663 | 537 / 544 | 118 | 170 | 3 / 17 |
| Hämta publiceringsstatus | 64 / 67 | 66 / 67 | 66 / 67 | – | – | 1 / 4 |
| Starta publicering | 124 / – | 166 / – | 164 / – | 55 | – | 1 / 6 |

Vid radering började etapp 3:s mätning vid bekräftelseknappen. Tidigare prov började vid radåtgärden som öppnade webbläsarens bekräftelse. Första återkopplingen och totalvärdet för radering ska därför läsas med den mätgränsen. Återställning ersatte omladdning av katalogen med en läsning av flaskan. Den tog 537 ms i median jämfört med 648 ms och sparade fem GitHub-anrop. Första observerade återkopplingen vid återställning var 118 ms i median och låg över riktvärdet 100 ms. Låstiden i tabellen avser tiden från första synliga feedback till observerad bekräftelse. Flaskproven verifierar separat att en orelaterad rad är tillgänglig under låset.

Den simulerade publiceringskedjan tog 5,50 s. Astro-bygget tog 2,70 s och det tog 2,35 s från simulerad driftsättning till bekräftelse i CMS. Etapp 1 och 2 hade 5,74 respektive 5,52 s för hela kedjan. Ett prov per etapp ger inget stöd för en förändrad drifttid. Worker-, webbläsar- och GitHub-tider per rutt finns i mätfilen.

Separat Worker-mätning för dokumenten med 20 prov per operation och samma simulerade GitHub-latens. Ett CMS-anrop per skrivförsök. Varje cell visar etapp 3:s p50/p95. Sista kolumnen anger kostnaden för GitHub-anrop per normal skrivning respektive återställning, före och efter. Tabellen mäter servertid. Ett formulärs visuella återkoppling och webbläsarens totala tid ingår inte. [Mätresultat](CMS_STAGE3_RESULTS.json)

| Dokument | Skapa eller ange | Redigera | Radera eller återställ fält | Återställ version | GitHub-anrop, skrivning / återställning |
|---|---:|---:|---:|---:|---|
| Matmeny | 113 / 119 | 113 / 115 | 113 / 116 | 156 / 160 | 5 / 7 → 6 / 8 |
| Öppettider | 113 / 119 | 113 / 115 | 114 / 116 | 156 / 159 | 5 / 7 → 6 / 8 |
| Kontaktuppgifter | 113 / 119 | 113 / 115 | 113 / 116 | 156 / 159 | 5 / 7 → 6 / 8 |
| Aktuellt | 113 / 119 | 113 / 117 | 113 / 116 | 156 / 160 | 5 / 7 → 6 / 8 |
| Provningar | 113 / 119 | 113 / 115 | 114 / 116 | 156 / 159 | 5 / 7 → 6 / 8 |

En extra GitHub-läsning per dokumentskrivning behövs för att jämföra de lästa värdena före en ny revisionsmarkör. En lyckad förstamutation lägger kvittot i befintlig Git-commit. Ett omförsök läser kvittot och gör ingen ny innehållsskrivning.

## Kvarstående risker och rollback

1. **P2 · Kvittotillväxt och riktiga tjänstegränser.** Kvittoposter läggs till i det privata Git-trädet och avsiktlig gallring saknas. Nuvarande snapshots avbryts om GitHub returnerar ett trunkerat träd. Kontrollera realistisk kvittovolym och CAS-omförsök i ett separat GitHub-/Cloudflare-test före extern användning. Simulerade svar visar transaktionsegenskaperna men säger inget om verkliga kvoter, fördröjd synlighet eller vid vilken kvittovolym driften påverkas.
2. **P3 · Avstämning efter osäker dokumentändring.** Fliken återställer operationsstatus efter omladdning. Formulärdata lagras i arbetsytan under redigering men skrivs inte till `sessionStorage`. Ett öppet utkast med en äldre revision kan behöva jämföras manuellt med senast sparad version. Om fliken stängs helt upphör den lokala återhämtningslistan medan serverkvittot finns kvar.
3. **P3 · Separat utvecklingsserver.** `npm run dev:cms` använder den äldre, fjärrlösa lokala demonstratorn med egna Git-lås och eget publiceringsflöde. Gränssnittet delar dialoger och lokala lås. Lagringskontraktet för idempotens, ABA-skydd och kvitton är verifierat på den byggda Workern. Använd Workerd-provet vid ändringar i de kontrakten.
4. **P3 · Täckning.** Felinjektion för förlorat svar i Chrome fokuserar på flaskradering. Dokumentvägarna delar serverkontrakt och transport, medan transportsvaret för varje enskild dokumentsektion inte har isolerats i ett eget Chrome-prov. Mätningen av första feedback avser flaskflöden och lokala webbläsarobservationer.

En eventuell framtida rollback ska samordna frontend och Worker efter att väntande skrivningar och publiceringsförsök har stämts av. Behåll privat Git-HEAD, kvitton och historik. Äldre kod kan läsa redan sparade JSON-filer men saknar skyddet för nya generationsbyten och kan inte hantera operationskvitton. Undvik att rulla tillbaka servern separat medan öppna flikar fortfarande behöver kunna hämta besked.

## Reproduktion

Använd samma isolering och beroenden som i [etapp 1](CMS_STAGE1_BASELINE.md#reproduktion). Kör med Node 24, Chrome/Chromium, Playwright och Wrangler från en tillfällig projektkopia. Worker-fixturen blockerar externa GitHub-anrop. Inga riktiga GitHub-uppgifter behövs.

```sh
export ASTRO_TELEMETRY_DISABLED=1
export PLAYWRIGHT_MODULE="$qa_tools/node_modules/playwright/index.mjs"
export WRANGLER_PACKAGE="$qa_tools/node_modules/wrangler/package.json"

npm test
node --test qa/cms-stage1.known.mjs qa/cms-stage1-build.integration.mjs
npm run build
CMS_HOSTED=1 CMS_DASHBOARD_TEST=1 npm run build
node qa/hosted-worker-runtime.mjs
QA_OUT="$(mktemp -d)" node qa/local-cms-e2e.mjs
QA_OUT="$(mktemp -d)" node qa/editor-cms-e2e.mjs

qa_raw="$(mktemp)"
QA_STAGE3=1 QA_SAMPLES=20 QA_GITHUB_MS=20 QA_BASELINE_OUT="$qa_raw" \
  node qa/cms-stage1-baseline.mjs
node qa/cms-stage1-summary.mjs "$qa_raw"
QA_SAMPLES=20 QA_GITHUB_MS=20 node qa/cms-stage3-docs-benchmark.mjs
```

För Workerd med Chrome, skapa ett statiskt testbygge med 198 syntetiska flaskrader. Fixturen publicerar 183 av dem.

```sh
qa_build="$(mktemp -d)"
node --input-type=module -e '
  import { stage } from "./qa/helpers/cms-stage1.mjs"
  import { buildSnapshot } from "./qa/helpers/cms-stage1-build.mjs"
  const f = await stage({ size: 198 })
  await buildSnapshot(f, f.published.commit, f.config.PUBLISHED_CONTENT_FINGERPRINT, process.argv[1])
' "$qa_build"
QA_SITE_DIR="$qa_build/build/site" QA_OUT="$(mktemp -d)" node qa/hosted-worker-runtime.mjs
```

Det röda historikprovet kan köras med `QA_STAGE2=1 QA_HISTORY_REGRESSION=1 QA_SAMPLES=1` i en isolerad kopia av etapp 2 med baslinjeskriptet och webbläsarhjälparen från etapp 3. Provet förväntar sig samma rubrik oavsett version. Den nya Worker-fixturen och samtliga testfiler ska användas gemensamt för normal verifiering av etapp 3.

## Beslut

**GO för lokal implementation av etapp 4.** De tre kvarstående fynden är korrigerade på Worker-vägen, de tidigare P1-regressionerna passerar och isolerade prov har verifierat rätt Git-sluttillstånd efter konkurrens och förlorade svar. Ta med samma regressionsprov när navigering och cache förändras. Verkliga GitHub- och Cloudflare-prov samt bedömning av kvittotillväxt återstår före eventuell driftsättning. Etapp 4 är fortfarande ostartad.
