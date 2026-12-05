# Etapp 2 för det statiska CMS:et

Etappen utgår från kodrevision `b2d98ce751749c0bc5f34b75b0f6de26fd95f5bb` och [etapp 1:s baslinje](CMS_STAGE1_BASELINE.md). Implementationen och proven kördes lokalt med syntetiskt innehåll, utan ändringar i produktionsrepo, data, konfiguration eller driftsättning. Serverns spärr för innehållsskrivningar under pågående publicering kvarstår.

Senaste bedömningen och verifieringen finns i [P1-uppföljningen](#p1-uppföljning-2026-12-05).

## Tekniska beslut

- **Publicering.** Den befintliga Git-commiten för begäran fungerar som reservation mellan sessioner. En avvisad dispatch markeras på rätt begäran via revisionskontrollerad commit. Ett transportfel eller annat tvetydigt svar behåller reservationen. Servern kontrollerar Actions för begärans-ID innan nytt försök bedöms, med befintliga tidsgränser när ett jobb eller den driftsatta versionen ännu inte syns. Statusen för publicerat innehåll kommer från den betjänande Workerns publiceringsmetadata.
- **Radering.** Återställningsposten sparar nu den raderade flaskans revision. Ett senare identiskt omförsök när flaskan saknas bekräftas endast med exakt matchande återställningspost. En konkurrerande transaktion som redan såg flaskan behandlas fortsatt som en konflikt om den förlorar skrivningen. Återskapade flaskor får en ny privat generationsmarkör så att samma fältvärden efter återställning aldrig ger det gamla revisionsvillkoret. Okända flask-ID:n och gamla återställningsposter utan revisionsbevis får inte generell framgångsstatus. Klienten hämtar auktoritativt läge vid fel eller timeout och uppdaterar bara den drabbade raden. Radering och kontrolläsning har varsin tidsgräns.
- **Gränssnitt.** Befintligt publiceringsfält visar start, väntan på bekräftelse, aktiv publicering, statusfel och verifierad status. Hela arbetsytan är tillgänglig. Sparning, uppladdning, radering och återställning följer den avgränsade skrivspärren. Sidomenyn behåller ordinarie dokumentnavigering och använder lokal historik vid osparade utkast, pågående operationer eller okänd status. Bara aktiv sektion och sektioner med utkast eller pågående mutation hålls monterade. Befintlig webbläsarvarning skyddar vid omladdning, stängning eller annan dokumentnavigering med osparat arbete.
- **Klick och återanslutning.** Första klicket registreras med ett synkront ref-lås. Web Locks används när tillgängligt för att samordna flikar, BroadcastChannel delar status och serverns Git-reservation avgör parallella skrivförsök även mellan oberoende sessioner. Statusavläsningar kan avbrytas, äldre svar ignoreras och timeout eller nätfel följs upp via pollning, återanslutning eller en manuell kontroll.

## Testutfall

| Kontroll | Utfall |
|---|---|
| Ordinarie enhets- och integrationstester | 84 godkända, varav fyra nya regressioner |
| Två tidigare underkända tester och simulerat bygg- eller driftsättningsfel | Samma assertions för de två regressionsfallen. Faktiskt slutläge och tidigare betjänad statisk version kontrolleras. |
| Definitiv dispatch, osäkert accepterad dispatch, två parallella sessioner och verifierad driftrevision | Integration verifierar begärans-ID, låst commit/fingeravtryck, högst ett jobb, skrivspärr samt enbart verifierad publiceringsbekräftelse. |
| Förlorat raderingssvar och fördröjt omförsök efter återställning | Integration och Chrome verifierar flaskfil, katalogindex, återställningspost och orelaterad revisionshash. |
| Snabba klick i två flikar och duplicerade direkta API-anrop | Browserprovet kräver ett klientanrop och ett jobb. API-proven kräver högst ett jobb vid konkurrens. |
| Statusfel, frånkoppling, återanslutning, navigering och redigering | Chrome verifierar att arbetsytan fortsätter fungera, att ett osparat utkast överlever navigering och tillbaka, att innehållet inte påstås vara publicerat och att skrivknappen öppnas först när serverstatus tillåter det. |
| Navigering, omladdning och stängning under sparning | Chrome kontrollerar fortsatt exakt en flaska, rätt ID och revision efter att Git accepterat skrivningen medan svaret hölls tillbaka. |

Det ordinarie Astro-bygget, workerd med Chrome, den lokala CMS-sviten och den redaktionella webbläsarsviten passerade. De två ursprungliga regressionerna och bygg- och driftsättningsintegrationen gav tre godkända tester i den separata körningen.

## Prestandajämförelse

Lokala tider i millisekunder från 20 prov per operation. Publiceringsstart är ett prov per etapp och saknar p95. Mätserien avslutades före tillägget av klientens deadlines för radering och avstämning. Ett separat avslutande försök kördes med deadlines på plats.

| Operation | Etapp 1 p50 / p95 | Etapp 2 p50 / p95 | Första feedback i etapp 2 p50 | CMS-/GitHub-anrop i etapp 2 p50 |
|---|---:|---:|---:|---:|
| Start, kall | 283 / 300 | 307 / 331 | 73 | 4 / 9 |
| Start, varm | 149 / 165 | 231 / 243 | 37 | 3 / 9 |
| Matmeny | 144 / 159 | 149 / 166 | 64 | 3 / 9 |
| Öppettider | 136 / 156 | 145 / 166 | 52 | 3 / 9 |
| Kontaktuppgifter | 127 / 141 | 125 / 141 | 40 | 3 / 9 |
| Aktuellt | 200 / 208 | 204 / 216 | 51 | 3 / 9 |
| Provningar | 202 / 228 | 214 / 238 | 72 | 3 / 9 |
| Flaskor | 164 / 185 | 185 / 198 | 66 | 3 / 9 |
| Kategorifilter | 38 / 45 | 41 / 47 | 41 | 0 / 0 |
| Flasksökning | 10 / 10 | 8 / 10 | 8 | 0 / 0 |
| Skapa flaska | 415 / 449 | 419 / 423 | 21 | 2 / 11 |
| Redigera flaska | 419 / 422 | 423 / 426 | 29 | 2 / 11 |
| Radera flaska | 460 / 483 | 467 / 486 | 78 | 2 / 11 |
| Återställa flaska | 643 / 648 | 648 / 663 | 136 | 3 / 22 |
| Hämta publiceringsstatus | 64 / 67 | 66 / 67 | – | 1 / 4 |
| Starta publicering | 124 / – | 166 / – | 52 | 1 / 6 |

Vid vanlig start och navigering tog det i etapp 1 mellan 24 och 78 ms i median från synlig arbetsyta till att det globala låset släpptes. I etapp 2 observerades inget globalt lås. Varm starts totalmått steg från 149 till 231 ms. Etapp 2:s prov väntar också uttryckligen på bekräftad publiceringsstatus i foten, medan arbetsytans första återkoppling observerades efter 37 ms. Normala sektionsbyten behåller dokumentnavigeringen. Särskilda ändringar för att korta CRUD, cachetider eller byggtid ingår inte.

Första publiceringsfeedback visades efter **52 ms** i etapp 2, jämfört med 46 ms i etapp 1. Den lokala kedjan tog **5,52 s** jämfört med 5,74 s, varav **1,87 s** från den simulerade driftsättningen till bekräftad status i CMS, jämfört med 2,38 s. Dessa enstaka observationer visar ingen säker förändring i publiceringstid. Det tidigare klickprovet skickade tio klientanrop för ett jobb. Det nya provet gav ett klientanrop och ett jobb trots klick i två flikar.

## Ändrade filer

- Server och dataintegritet i [publication.mjs](../cloudflare/publication.mjs) och [content-store.mjs](../cloudflare/content-store.mjs).
- Arbetsyta, statushantering och stil i [LocalCms.jsx](../astro/islands/LocalCms.jsx), [cms.css](../astro/styles/cms.css) och [localCmsData.js](../src/utils/localCmsData.js) och [dataProvider.js](../src/utils/dataProvider.js).
- Avgränsade skrivkontroller i [cmsWriteLock.js](../src/components/admin/cmsWriteLock.js), [CmsSaveButton.jsx](../src/components/admin/CmsSaveButton.jsx), [BottleList.jsx](../src/components/admin/BottleList.jsx), [BottleManager.jsx](../src/components/admin/BottleManager.jsx), [CmsEditorialList.jsx](../src/components/admin/CmsEditorialList.jsx), [CmsHistoryDialog.jsx](../src/components/admin/CmsHistoryDialog.jsx), [FoodMenuManager.jsx](../src/components/admin/FoodMenuManager.jsx), [HoursManager.jsx](../src/components/admin/HoursManager.jsx), [NewsManager.jsx](../src/components/admin/NewsManager.jsx), [TastingManager.jsx](../src/components/admin/TastingManager.jsx) och [ContactManager.jsx](../astro/islands/ContactManager.jsx).
- Testerna i [cms-stage2.test.mjs](../qa/cms-stage2.test.mjs), [baslinjeskriptets etapp 2-läge](../qa/cms-stage1-baseline.mjs), [hosted-browser.mjs](../qa/helpers/hosted-browser.mjs), [local-cms-e2e.mjs](../qa/local-cms-e2e.mjs) och [editor-cms-e2e.mjs](../qa/editor-cms-e2e.mjs). De två ursprungliga assertions i `qa/cms-stage1.known.mjs` ändrades inte.

## Reproduktion

Använd verktygsuppsättningen och isoleringsförutsättningarna i [etapp 1](CMS_STAGE1_BASELINE.md#reproduktion). Kör från projektroten med Node 24, låsta appberoenden, Playwright och lokalt Chromium. `CHROME_PATH` kan ange systemets Chrome.

```sh
npm test
node --test qa/cms-stage1.known.mjs qa/cms-stage1-build.integration.mjs
ASTRO_TELEMETRY_DISABLED=1 npm run build
WRANGLER_PACKAGE="$qa_tools/node_modules/wrangler/package.json" node qa/hosted-worker-runtime.mjs
PLAYWRIGHT_MODULE="$qa_tools/node_modules/playwright/index.mjs" QA_OUT="$(mktemp -d)" node qa/local-cms-e2e.mjs
PLAYWRIGHT_MODULE="$qa_tools/node_modules/playwright/index.mjs" QA_OUT="$(mktemp -d)" node qa/editor-cms-e2e.mjs
qa_raw="$(mktemp)"
QA_STAGE2=1 QA_SAMPLES=20 QA_GITHUB_MS=20 QA_BASELINE_OUT="$qa_raw" \
  PLAYWRIGHT_MODULE="$qa_tools/node_modules/playwright/index.mjs" node qa/cms-stage1-baseline.mjs
node qa/cms-stage1-summary.mjs "$qa_raw"
```

Jämförelseprovet kördes i ett temporärt arkiv av den verifierade bascommiten med etapp 2:s ändringar och QA-filer pålagda. Det uteslöt arbetskopians redan befintliga ändring i `PublicLayout.astro`. Driftuppgifter från etapp 1 redovisas separat från den lokala profilen. I profilen används 20 ms simulerad GitHub-latens och Chrome rapporterar webbläsartid till observerad UI-återkoppling. Ingen verklig jobbkö eller utrullning mäts.

## Kvarstående risker och rollback

- Ett tvetydigt dispatchutfall håller kvar den ursprungliga reservationen. GitHub kan ha accepterat jobbet även efter ett transportfel eller ett HTTP 503-svar. Efter tidsgränsen byter CMS meddelande och fortsätter kontrollera status. Sparning och ny dispatch väntar på verifierat slutläge. Om leverantören aldrig visar någon körning och den betjänade revisionen aldrig ändras krävs driftmässig avstämning. En tom körningslista räcker inte för att frigöra begäran.
- Utkast vid navigering är per flik. En full sidomladdning eller stängning med osparad text varnas med webbläsarens vanliga skydd. Ett utkast som uttryckligen lämnas osparat där sparas aldrig automatiskt.
- Vid en framtida rollback, återställ server- och UI-koden samordnat från den kända bascommiten och behåll det privata innehållsrepots HEAD och Git-historik. Säkerställ först att inget publiceringsjobb eller inskickat skrivförsök pågår och kontrollera den betjänade revisionen. Extra metadata i flaskor, tombstones och publiceringsbegäran är kompatibel med tidigare läsare. En äldre version tappar däremot klientens avstämning, säkert bekräftade raderingsomförsök och tolkningen av avvisad dispatch. Rulla därför aldrig tillbaka enbart servern medan en ny klient fortfarande utgår från dessa garantier.

## Bedömning

De funktionella acceptanskriterierna är uppfyllda i den isolerade miljön. Publiceringsfeedback klarade riktvärdet på 100 ms i det uppmätta provet. Återställning av flaska hade 136 ms till observerad återkoppling i median, så riktvärdet är inte uppnått för varje kontroll. Det finns stöd för att påbörja etapp 3 lokalt. Verklig Actions- och Cloudflare-latens, fördröjd leverantörssynlighet och kompatibilitet vid utrullning behöver fortsatt bedömas före någon driftsättning. Etapp 3 är inte påbörjad.

## P1-uppföljning 2026-12-05

Den oberoende granskningen efter etapp 2 hittade två blockerande fel. Den här uppföljningen ersätter den ursprungliga bedömningen för de fallen.

- **Dispatch.** CMS behåller samma reservation när en accepterad körning svarar med 503, när svaret försvinner eller när körningen saknas bland listade jobb även efter 120 sekunder. En explicit avvisningskod från GitHub registreras på rätt Git-revision och kan frigöra reservationen även när körningslistan är otillgänglig. CMS begär och sparar körnings-ID när GitHub returnerar det. Begärans titel används vid saknat ID. Ett lyckat Actions-jobb frigör publiceringen när innehållet bekräftas av den betjänande Workern. [Publisher](../cloudflare/publication.mjs) · [GitHub REST API](https://docs.github.com/en/rest/actions/workflows?apiVersion=2022-11-28#create-a-workflow-dispatch-event)
- **Återställning.** Återställningsanropet binds till aktuell borttagningspost och omprövas inne i varje Git-omförsök. Ett upprepat anrop för samma genomförda återställning är en oförändrad operation när den återställda revisionen fortfarande finns. Ett fördröjt PUT med nyskapandevillkor får inte återuppliva ett borttaget ID. [HostedStore](../cloudflare/content-store.mjs)
- **Regressioner.** Sju permanenta tester täcker tid, jobbsynlighet, avvisning, förlorat svar, körnings-ID och konkurrerande återställningar. Den historiska avvisningsfixturen svarar nu med GitHub-HTTP 422 för ett definitivt avslag. Testets assertions är oförändrade, inklusive CMS-svaret 503. Totalt passerade 91 tester i `npm test` och tre tester i den separata körningen med de historiska regressionerna och byggintegrationen. Astro-bygget, Workerd med Chrome och det isolerade Chrome-stressprovet passerade. [Nya tester](../qa/cms-publication-integrity.test.mjs) · [Ursprunglig regression](../qa/cms-stage1.known.mjs)

**Lokalt GO för etapp 3 utifrån de två P1-kriterierna.** Fynden med innehållsrevision som återkommer, raderingsavstämning i UI och sena historiksvar ligger kvar. Innan driftsättning behöver den verkliga kopplingen mellan Actions och Cloudflare samt den operativa hanteringen av en reservation som inte går att stämma av verifieras i avskild miljö.
