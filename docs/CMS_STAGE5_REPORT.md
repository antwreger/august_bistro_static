# CMS-etapp 5 – Samtidig redigering och publicering

2026-12-05 · Verifierad lokalt och driftsatt på August Bistro Static-betan efter godkännande. De lokala proven använder syntetiskt innehåll, lokala Git-repon och kontrollerade leverantörssvar. Betaprovet använde en tillfällig, dold testflaska. Den dynamiska sajten ingår inte.

**NO-GO för lokal implementation av etapp 6.** De ordinarie kod- och innehållsflödena är verifierade med GitHub Actions och Cloudflare på betan. En säkert verifierad väg vidare återstår när både driftsättningssvaret och beskedet om pågående aktivering saknas efter att jobbet fått ensamrätt.

## Arbetsrevision och publiceringsrevision

- Varje publiceringsbegäran sparar ett UUID, den Git-commit som ska byggas och dess SHA-256-fingeravtryck. Reservationen görs atomiskt med `expectedHeadOid` innan Actions anropas. Vid konflikt omprövas hela beslutet mot senaste HEAD, inklusive om en tidigare begäran redan håller publiceringsplatsen. Bygget checkar ut begärans commit och verifierar dess fingeravtryck före generering. [Publisher](../cloudflare/publication.mjs) · [Astro-bygget](../scripts/build-beta.mjs)
- I en Worker med `pinned-v1` kan redaktörer spara medan en kompatibel begäran köar, byggs eller väntar på verifiering. Skrivningarna sker mot aktuell arbets-HEAD. Lås för etablerade äldre begäranden, revisionskontroll, atomiska commits för flaskfil, index och återställningspost samt mutationskvitton är kvar. Samma kvitto kan läsas efter ett förlorat svar. En akut statusstörning i Actions påverkar en statusläsning men stoppar inte en innehållstransaktion under en redan verifierad kompatibel begäran. [Skrivvägen](../cloudflare/content-store.mjs) · [Git-transaktionen](../cloudflare/github-content.mjs)
- Både kod- och innehållsjobb använder samma Actions-kö och reserverar driftsättningen i `publication/release.json` med en atomisk Git-transaktion precis före Wrangler. Reservationen innehåller körnings-ID inklusive försök, innehållscommit, fingeravtryck och vid innehållspublicering begärans UUID. En aktuell innehållsbegäran får reservera sin egen revision. Ett kodjobb måste använda den betjänade innehållsrevisionen och föra vidare dess begärans UUID. Ett gammalt jobb stoppas av den uppdaterade begäran, den upptagna driftsättningsplatsen eller den ändrade betjänade revisionen. [Workflowmallen](../cloudflare/content-repository/publish-beta.yml) · [Git-reservation](../cloudflare/publication-release.mjs) · [Slutkontroll](../scripts/beta-publication-claim.mjs) · [GitHub Actions samtidighetskontroll](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
- Den aktiva Cloudflare-versionens metadata läses från driftsättningen och därefter från just den ID-märkta Worker-versionen. Slutkontrollen kräver en version som har 100 procent av trafiken. En ny reservation kräver att föregående driftsättnings-ID, innehållscommit, fingeravtryck och begärans UUID alla matchar den aktiva versionen. För CMS-status gäller motsvarande värden i svarande Worker. Ett lyckat Actions-resultat ensamt bekräftar aldrig att innehållet betjänas. Cloudflare dokumenterar att propagationen kan ge tillfälligt olika versioner på olika platser. Den svarande Workern väntar på bekräftelse om dess värden fortfarande ligger efter Git-reservationen. [Versionsläsning](../scripts/beta-active-deployment.mjs) · [Cloudflare-versioner och driftsättningar](https://developers.cloudflare.com/workers/versions-and-deployments/)
- Redaktören ser sparåterkoppling, eventuell pågående publicering och att senare sparade ändringar väntar på nästa publicering. När Worker-versionen har ändrats räknas opublicerade innehållsändringar mot den revisionen. Layout, lokala åtgärdslås, historik, sektionsnavigering och utkast i öppna flikar använder befintliga flöden. [CMS-gränssnittet](../astro/islands/LocalCms.jsx)

## Driftinstruktion vid osäkert utfall

1. Läs den autentiserade CMS-statusen från `GET /_cms/publication?detail=summary`. Anteckna `requestedId`, `requestedCommit` och `publishedCommit`. Lägg till fingeravtryck, eventuell driftsättningsreservation och körnings-ID från det privata innehållsrepots aktuella `publication/request.json` och `publication/release.json`. Stäm av mot Actions-körningen och den aktiva Cloudflare-versionen. Ett förlorat svar, ett tomt sökresultat, lång väntetid eller ett avslutat Actions-jobb räcker inte för att avgöra om en driftsättning skedde.
2. **Före driftsättningsreservation.** Efter operatörens beslut kan exakt den väntande begäran återtas. Använd den inloggade CMS-sessionens CSRF-värde mot samma ursprung och skicka `POST /_cms/publication/retire` med `{"requestId":"<det verifierade UUID:t>"}`. Hämta CSRF-värdet med `GET /_cms/session` och skicka det i `X-CMS-CSRF`. Den autentiserade ändpunkten kontrollerar UUID och aktuell Git-HEAD. Kontrollera `retired: true`, att begäran har `retiredAt` och att statusen visar önskat slutläge innan normal publicering används igen. Ett jobb som blir synligt sent kan fortfarande synas i Actions, men det kan inte få driftsättningsplatsen. Om återtag och driftsättningsreservation konkurrerar kan bara en vinna. [Worker-rutt](../cloudflare/worker.mjs) · [Atomiskt återtag](../cloudflare/publication.mjs)
3. **Efter driftsättningsreservation.** Ett HTTP 409 vid återtag betyder att operatören ska utgå från den befintliga driftsättningsreservationen. Verifiera den aktiva Cloudflare-versionens värden `PUBLISHED_RELEASE_ID`, `PUBLISHED_CONTENT_COMMIT`, `PUBLISHED_CONTENT_FINGERPRINT` och `PUBLISHED_REQUEST_ID`. Vid exakt matchning hämtas CMS-status på nytt. Systemet kan då gå vidare även om Wrangler eller Actions tappat svaret. Vid utebliven matchning behåll reservationen, samla bevis från Actions och Cloudflare och eskalera till driftansvarig. Om leverantören inte kan ge säkra besked får nya publiceringar vänta. Redaktörer kan fortsätta spara. Det finns ingen automatisk frigöring eller omstart efter att ensamrätten har registrerats.
4. **Definitivt avvisad dispatch eller bekräftat byggfel före ensamrätt.** När GitHub har avvisat dispatch med en explicit avvisningskod, eller identifierad körning har slutförts med fel före reservationen, får normal publicering skapa en ny begäran från aktuell arbetsrevision. Den nya begäran använder ett nytt UUID. Ett tidsgräns- eller nätfel tolkas som osäkert även när körningslistan är tom.

## Verifiering

| Prov | Lokalt verifierat resultat |
| --- | --- |
| CRUD under publicering | Skapa, redigera, radera och återställ under obekräftad start, kö, pågående jobb och driftsättningsverifiering. Samtliga flaskrevisioner, katalograder och borttagningsposter kontrolleras. Det låsta Git-trädet förblir identiskt. |
| Två sessioner och upprepade klick | Tio samtidiga API-anrop ger en dispatch. En Git-barriär provar både att sparningen vinner före reservationen och att den hamnar efter den. Samtidiga uppdateringar av samma flaskrevision väljer en vinnare. En oberoende flaska sparas. Föregående webbläsarprov för upprepade klick, snabba sektionsbyten och nätverksavbrott kördes som del av samma Chrome-körning. |
| Förlorade svar | Förlorat dispatchsvar håller publiceringsplatsen. Förlorat raderingssvar verifieras via det atomiska kvittot, samma Git-HEAD och exakt en borttagningspost. Ett sent raderingsförsök får inte ta bort den återställda revisionen. |
| Fördröjda jobb och statusfel | Båda ordningsföljderna för återtag respektive driftsättningsreservation körs med en kontrollerad barriär före Git-commit. Fel från Actions påverkar status men den låsta innehållsrevisionen är kvar och senare skrivningar lyckas. Fel Worker-ID blockerar även vid korrekt commit och fingeravtryck. |
| Bygg- och driftsättningsfel | Fel fingeravtryck stoppar ett faktiskt Astro-bygge. Ett byggfel före reservation får ersättas. Efter reservation hålls publiceringsplatsen trots ett misslyckat Actions-resultat. Verifierad aktiv version kan senare stämma av det förlorade svaret. |
| Kodjobb mot innehållsjobb | Båda ordningsföljderna med konkurrens vid Git-commit. Endast en reservation åt gången. Kod med gammal innehållsrevision och ett omspel av redan betjänad innehållsbegäran avvisas. Den faktiska slutkontrollens konfigurations- och API-kontrakt testas med syntetiska svar. |
| Faktisk kundvy och senare sparning | Astro bygger vald commit och gör kandidatflaskan synlig i den simulerat driftsatta kundvyn. Flaskan sparad efter begäran finns bara på arbetsgrenen. Slutläget kontrollerar 13 flaskfiler i den valda revisionen, 14 rader i arbetskatalogen, exakt ett opublicerat objekt samt fingeravtrycket och begärans ID. |
| UI och plattform | Chrome verifierar utkast genom sektionsbyten under publicering, sparning, spärr av nästa publicering och en kvarvarande ändring vid bekräftelse. Bundlad Worker körs i workerd med signerad syntetisk Access och CSRF, både med äldre beteende och `pinned-v1`. |
| Verklig Actions och Cloudflare | Kodpublicering, innehållspublicering och radering under pågående publicering är verifierade på den statiska betan. Avsiktliga leverantörsfel kördes lokalt. |

120 ordinarie tester och 4 separata regressioner och byggintegrationer passerade. Astro-bygget, Workerd i båda lägena och de tre Chrome-körningarna passerade. Tidigare P1-assertions är oförändrade. Nya tester finns i [API-regressioner](../qa/cms-stage5.test.mjs), [byggintegration](../qa/cms-stage5-build.integration.mjs) och [Chrome-prov](../qa/helpers/cms-stage5-browser.mjs). Äldre browser- och runtime-sviter behåller sina tidigare assertions. Etapp 5 aktiveras med en separat testflagga.

## Verifiering på den statiska betan

Kod `018f01f` installerade `pinned-v1` på Workern. Den skyddade koddriftsättningen tog 101 sekunder från jobbstart och behöll innehållsrevision `fdb628d`. Betans workflow använder en kortlivad GitHub-token med skrivbehörighet i det privata betainnehållsrepot för att spara driftsättningsreservationen. [Koddriftsättningen](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47553025136)

En dold testflaska skapades och publiceringen låste revision `48412bc`. Flaskan raderades medan Actions fortfarande körde. Git visade flaskan i den låsta revisionen och enbart en borttagningspost i arbetsrevisionen. Cloudflare betjänade den begärda revisionen efter 91 sekunder från jobbstart. CMS visade därefter en opublicerad ändring. Kundvyn visade fortsatt 150 whiskeyflaskor och gav noll träffar på testnamnet. [Första innehållspubliceringen](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47553456628)

Nästa publicering tog 90 sekunder från jobbstart och låste revision `36bf8eb`, utan testflaskan. Aktiv Worker-version `21e0a880-2e8e-465f-939b-58effd1e1847` och Git-reservationen matchade begäran och det ursprungliga innehållsfingeravtrycket `0396e65656d8beb5c4009587279bfacf57959bbc07ebf9e7931a4f08ce1562c1`. Arbetskatalogen innehöll åter 173 flaskor totalt och CMS visade **Webbplatsen är uppdaterad**. Testpostens historik finns kvar i det privata betarepot. [Avslutande innehållspublicering](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47553653646)

## Uppföljning av återhämtning 2026-12-05

Återhämtningsfixen verifierades först lokalt med syntetiska data och driftsattes därefter på den statiska betan efter godkännande.

1. Workflowet laddar först upp en oföränderlig Worker-version med dess statiska filer. Uppladdningen ändrar inte trafiken. Slutsteget läser exakt det versions-ID som Wrangler returnerade och kontrollerar att den uppladdade versionen har rätt release-ID, begärans UUID, Git-commit, fingeravtryck och versionsbindning. [Workflowmallen](../cloudflare/content-repository/publish-beta.yml) · [Wrangler versions upload](https://developers.cloudflare.com/workers/wrangler/commands/workers/#versions-upload)
2. Git sparar först driftsättningsreservationen med Cloudflares versions-ID. En separat atomisk Git-commit markerar att aktivering ska påbörjas. Därpå görs ett aktiveringsanrop till Cloudflare, utan automatisk omsändning. Ett återtag och markeringen kan inte båda vinna på samma Git-HEAD. [Git-reservation](../cloudflare/publication-release.mjs) · [Aktiveringsanrop](../scripts/beta-active-deployment.mjs) · [Cloudflare Create Worker Deployment](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/create/)

| Tillstånd | Säker åtgärd |
| --- | --- |
| Begäran har ännu ingen reservation | Återta exakt publiceringsbegäran enligt driftinstruktionen ovan. |
| Versionen har reserverats och aktiveringen har inte påbörjats | Läs `releaseId` från `GET /_cms/publication?detail=summary`. Skicka `POST /_cms/publication/release/retire` med `{"releaseId":"<det verifierade driftsättnings-ID:t>"}`, JSON och den inloggade sessionens `X-CMS-CSRF`. Vid bekräftat återtag kan en ny begäran göras. En försenad runner kan inte aktivera den övergivna versionen. |
| Cloudflare avvisade själva aktiveringen | Endast ett direkt 401/403-svar med Cloudflares verifierade felkod `10000` och utan resultat sparas som avvisning för den exakta releasen. En ny normal publicering får därefter använda en ny begäran. |
| Aktiveringen påbörjades och svaret försvann | Läs den faktiskt betjänande Worker-versionen och matcha versions-ID, release-ID, publiceringsbegäran, innehållscommit och fingeravtryck. En exakt matchning frigör nästa publicering. Rätt innehåll i en annan Worker-version räcker inte. |
| Varken aktivering eller definitiv avvisning går att bekräfta | Behåll reservationen. Skrivningar kan fortsätta. Utför ingen manuell frigöring baserad på tidsgräns, jobbstatus eller tom driftsättningshistorik. Det gäller även om Git hann spara aktiveringsmarkeringen och dess svar försvann innan körningen kunde skicka Cloudflare-anropet. |

135 ordinarie tester och 4 separata regressioner och byggintegrationer passerade, inklusive tidigare P1-assertions. Den nya sviten testar bland annat fel version, förlorat svar både från Git och Cloudflare, bägge ordningsföljderna för återtag och aktivering, uteblivet leverantörsbesked samt ett återtag av ett kodjobb som låter en köad innehållsbegäran ligga kvar. Astro-bygget, bundlad Worker med syntetisk Access och `wrangler versions upload --dry-run` på syntetiskt innehåll passerade. Kör de nya testerna med `node --test qa/cms-stage5-recovery.test.mjs`. [Återhämtningsregressioner](../qa/cms-stage5-recovery.test.mjs) · [Cloudflare-version i Worker-runtime](https://developers.cloudflare.com/workers/runtime-apis/bindings/version-metadata/) · [Cloudflares autentiseringsavvisning](https://developers.cloudflare.com/changelog/post/2026-08-20-contextual-403s/)

### Verifiering på betan

- Kod `e6de50e` driftsattes först genom den befintliga mallen och fortsatte betjäna samma innehåll. Den uppdaterade mallen installerades därefter på `dashboard-test` i privata betarepot. [Kompatibilitetsdriftsättningen](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47562986674)
- Ett riktigt, förberett Worker-bygge med samma innehåll laddades upp som `a5c99771-c6ff-4738-bbf6-a28d0cb542d8`. Återtaget och ett försenat aktiveringsförsök provades via samma Git-transaktioner som serverrutt och workflow använder. Försöket fick 409 före någon ny skrivning. Den uppladdade versionen förblev inaktiv, utan en publik förhandsvisningsadress. Cloudflare bekräftade oförändrad aktiv version.
- Den första riktiga innehållskörningen aktiverade rätt version och CMS frigjorde nästa publicering. Actions markerade ändå jobbet som misslyckat eftersom svaret från aktiveringsanropet inte uppfyllde den förväntade formen. Kod `dedb4b9` stämmer nu av ett tvetydigt svar genom att läsa Cloudflares aktiva driftsättning och matcha hela reservationen, utan en andra aktivering. Två regressioner provar ofullständigt respektive förlorat svar efter att rätt version blivit aktiv. [Första innehållskörningen](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47563471859)
- Nästa publicering lyckades på 68 sekunder från jobbstart. Actions bekräftade den aktiva driftsättningen via avstämningen. Worker-versionen `051307eb-2d9e-43c3-9b20-428c3f07e24b` och den privata Git-reservationen matchade innehållsrevision `3adca03` och betans ursprungliga fingeravtryck. Den dolda testflaskan var borta från arbetslistan, kundvyn hade fortsatt 150 whiskeyflaskor och CMS visade **Webbplatsen är uppdaterad**. [Avslutande körning](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47563917873)

**Kvarstående NO-GO.** Cloudflares dokumenterade aktiveringsanrop visar inget villkor mot föregående driftsättning som gör det säkert att frigöra en reservation när utfallet förblir okänt. För ett GO återstår bekräftad återhämtning utan en senare risk för att äldre innehåll tar över. [API-kontraktet för aktivering](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/create/)

## Väg till GO, fas A 2026-12-05

En oberoende granskning av `048d00f` bekräftade NO-GO. Inom de kontrollerade vägarna hittades ingen väg där äldre innehåll ersätter en nyare verifierad revision. Tre fynd kvarstår.

- **Den bekräftade aktiveringsgrenen har aldrig nåtts på betan.** Båda riktiga aktiveringarna gick till catch-blocket, och slutkörningen klarade sig bara genom avstämningen. Cloudflares dokumenterade svar har samma form som parsern kräver, så orsaken är okänd. Slutsteget loggar nu en sammanfattning av ett obekräftat svar: status, typer, nycklar, felkoder och om versionen matchar. Sammanfattningen innehåller inga nycklar eller innehållsvärden. Avstämningen läser nu den aktiva driftsättningen upp till sex gånger med fem sekunders mellanrum. Den skickar aldrig en andra aktivering. [Aktiveringsanrop](../scripts/beta-active-deployment.mjs) · [Avstämning](../scripts/beta-publication-claim.mjs)
- **Kontrollen kunde kringgås via innehållsrepots `main`.** Där ligger en äldre workflow med direkt `wrangler deploy`. GitHub kräver en kopia av workflowfilen på standardbranchen för att dispatch ska fungera, så filen kan inte tas bort. Mallen har nu ett första steg som stoppar alla brancher utom `dashboard-test` innan någon hemlighet används. Samma mall ska installeras på både `main` och `dashboard-test`. [Workflowmallen](../cloudflare/content-repository/publish-beta.yml)
- **Det oavgjorda läget saknar fortfarande en lösning som CMS kan avgöra.** Cloudflares API för att skapa en driftsättning har inget villkor mot föregående driftsättning. Den rekommenderade vägen är oföränderliga artefakter i R2 och en aktiv pekare som skrivs med S3 `PutObject` och `If-Match`. Pekaren har en unik generation och ett unikt `writeId`, och en avstämning skrivs som en villkorad spärr. Detta är fas B–E och har inte påbörjats.

**Resultat på betan.** Kod `4f8b75f` driftsattes med mallen installerad på båda brancherna. Grenspärren kördes som första steg. Cloudflares riktiga svar på aktiveringsanropet var HTTP 200 med `success: true` och ett resultat som bara innehöll ett UUID-id, utan `versions`. Det avviker från den dokumenterade svarsformen och förklarar varför den bekräftade grenen aldrig nåddes. Avstämningen bekräftade version `bf771f26-0b2c-46f6-9aa4-11efa24962ad`, och innehållsrevisionen `3adca03` behölls. [Koddriftsättningen](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47572002283)

Ett svar med bara id räknas nu som ett mottaget anrop men inte som en bekräftelse. Slutsteget bekräftar det genom att läsa den exakta betjänande versionen med samma läsbudget. Om versionen inte syns misslyckas jobbet, och spärren ligger kvar utan en andra aktivering. Ett avslag på 401 eller 403 har ännu inte observerats på riktigt.

Lokalt passerade 143 ordinarie tester, 23 återhämtningstester, byggintegrationen och Astro-bygget. Nya tester omfattar fördröjd synlighet efter förlorat svar, uttömd läsbudget med kvarstående spärr, svar som inte går att tolka, loggning utan känsliga värden och grenspärren i mallen. Fas A är klar när rättningen för svar med bara id har driftsatts och en körning har nått den bekräftade grenen.

## Prestanda

Varje rad har 20 syntetiska mätningar med 183 initiala flaskor och 20 ms simulerad GitHub-latens per anrop. Status mäts på samma Git-HEAD efter uppvärmning. Sparprovet skapar en egen flaska per mätning. GitHub-kolumnen visar p50/p95 för antal anrop.

| Flöde | HTTP | p50 | p95 | GitHub p50/p95 |
| --- | ---: | ---: | ---: | ---: |
| Äldre Worker, status under pågående jobb | 200 | 44,2 ms | 46,3 ms | 3/3 |
| Etapp 5, status under pågående jobb | 200 | 44,8 ms | 47,5 ms | 3/3 |
| Etapp 5, status när en driftsättning väntar på verifiering | 200 | 21,8 ms | 22,1 ms | 2/2 |
| Äldre Worker, sparförsök under pågående jobb | 423 | 110,0 ms | 115,8 ms | 6/6 |
| Etapp 5, genomförd sparning under pågående jobb | 200 | 157,5 ms | 164,3 ms | 8/8 |
| Etapp 5, genomförd sparning medan driftsättningen verifieras | 200 | 154,5 ms | 156,7 ms | 8/8 |

En avvisning och en genomförd sparning innehåller olika arbete. Responstiderna visar vad en tillåten skrivning kostar i fixturen. Den nya slutkontrollen lägger till två Cloudflare-läsningar och en atomisk Git-reservation. Den jämför bindningarna från föregående Worker och förhindrar att en osäker driftsättning ersätts. Ingen ändring av byggtid gjordes. Extern kötid, leverantörslatens och global statuspropagering är omätta. [Mätverktyg](../qa/cms-stage5-benchmark.mjs)

## Reproduktion

Kör från projektets rot i en isolerad kopia utan fjärranslutet innehåll eller hemligheter. Använd Node 24, installerade projektberoenden och vid browserprov Playwright med Chromium. `PLAYWRIGHT_MODULE` och `CHROME_PATH` kan användas för lokala installationer. För Workerd väljs den lokala Wrangler-installationens `package.json` med `WRANGLER_PACKAGE`.

```sh
export ASTRO_TELEMETRY_DISABLED=1
npm test
npm run build
node --test --test-concurrency=1 qa/cms-stage1.known.mjs qa/cms-stage1-build.integration.mjs qa/cms-stage5-build.integration.mjs
node qa/hosted-worker-runtime.mjs
QA_PINNED_PUBLICATION=1 node qa/hosted-worker-runtime.mjs
QA_OUT="$(mktemp -d)" node qa/local-cms-e2e.mjs
QA_OUT="$(mktemp -d)" node qa/editor-cms-e2e.mjs
QA_STAGE5=1 QA_SAMPLES=1 QA_SOURCE_REVISION=2acdaa9-stage5-local \
  QA_BASELINE_OUT=/tmp/august-stage5-browser.json node qa/cms-stage1-baseline.mjs
node qa/cms-stage5-benchmark.mjs
```

Byggproven körs sekventiellt i samma kopia eftersom Astro delar sin `.astro`-katalog. Baslinjeprov med `QA_SAMPLES=1` verifierar scenarier och ger inget underlag för p95. Mätverktyget ovan använder 20 mätningar per scenario. Tidigare jämförelsedata finns i [etapp 1](CMS_STAGE1_BASELINE.md), [etapp 3](CMS_STAGE3_REPORT.md) och [etapp 4](CMS_STAGE4_REPORT.md).

## Risker, aktivering och rollback

1. **P1 · Kontrollens täckning i verklig drift.** Garantin, som verifierats lokalt och provats för normal publicering på betan, gäller de två vägar som använder samma workflow, privata Git-branch och slutkontroll. En äldre workflow eller en direkt Wrangler-/dashboard-driftsättning har möjlighet att gå förbi kontrollen. Betans ordinarie vägar använde samma workflow och verifierade aktiv Cloudflare-version med rätt behörighet. Direkt drift via privilegierade konton kan förbigå den. Båda konkurrensordningarna och osäkra slutbesked verifierades med kontrollerade fel lokalt. Ett avsiktligt leverantörsavbrott kördes inte på betan.
2. **P1 · Lås efter oavgjord driftsättning.** När en reservation finns och Cloudflare aldrig ger ett säkert slutläge kvarstår publiceringsspärren. Operatören kan återta obekräftade begäranden före reservation och bekräfta en positiv matchning efteråt. En negativ avstämning efter en redan registrerad reservation kräver ett verifierbart leverantörsbesked och en provad operativ procedur. En manuell radering av spärren kan annars göra det möjligt för äldre innehåll att ersätta en nyare publicering.
3. **P2 · Utrullning och versioner under propagation.** En senare aktivering kräver samordning med mallen i det privata innehållsrepot. Avsluta eller stäm av äldre begäranden och körningar först. Verifiera sedan den uppdaterade mallen med körningens kortlivade `GITHUB_TOKEN` och `contents: write` i det privata innehållsrepot. Workflowet skickar token till kontrollerna och till den atomiska reservationen före Wrangler. Cloudflare-token behöver rätt att läsa aktiva versioner och driftsätta betan. Aktiveringen ska först gå via den skyddade kodvägen med den redan betjänade innehållsrevisionen. Verifiera att den nya Workern och den installerade mallen är i synk innan publicering öppnas för redaktörer.
4. **Rollback.** Pausa publiceringsstarter och avsluta eller stäm av pågående reservationer. Återställ kod och UI genom ett nytt, skyddat kodjobb som fortsätter använda betjänad innehållsrevision och `pinned-v1`-kontrollen. Bevara Git-HEAD, revisionshistorik, kvitton och all publiceringsmetadata. En full avveckling av protokollet och den skyddade mallen kräver en separat, koordinerad övergång med verifierat slutläge och stoppade äldre jobb. Skulle Cloudflare fortfarande vara osäkert gäller driftinstruktionens punkt 3.

**Grind för etapp 6.** Visa att den operativa återhämtningen fungerar även vid ett oavgjort utfall efter reservation, samtidigt som äldre jobb fortsatt är spärrade. Etapp 6 har inte påbörjats.
