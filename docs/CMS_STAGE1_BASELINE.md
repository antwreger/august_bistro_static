# Etapp 1 för statiska CMS:et

## Verifierad driftrevision

Kontrollen gjordes 2026-12-03. Cloudflare visade version `f18d6986-5798-4eea-95e6-c008693e66a7` med 100 % av trafiken. Ett autentiserat GET till `/_cms/publication` svarade med publicerad innehållsrevision `ca0b0f554de2658199b498d7dc4626343b65f080`, sparad revision `e96c46618b2dfd0b5a4a81b174a456b8a0ea291e` och `pending: false`. Driftloggen knyter Worker-versionen till byggkoden `b2d98ce751749c0bc5f34b75b0f6de26fd95f5bb`. Webbläsarprovets kod och statiska bygg togs från ett arkiv av den commiten, med QA-filerna tillagda. [Cloudflares driftpanel](https://dash.cloudflare.com/ff2059543dc99f502013308f85bf1e21/workers/services/view/august-bistro-beta/production/deployments) · [Actions-körningen](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47194532815)

## Testmiljö och skydd

- **Snabbt.** Projektets `node:test` kör enhets- och integrationstester. Det nya lagret anropar produktionsroutern i Node med verklig verifiering av lokalt signerade JWT, sessionscookie och CSRF. GitHubs API och Actions svarar från en tillståndsbevarande fixtur i minnet. Inget konto eller drift-token krävs.
- **Worker.** Befintliga `hosted-worker-runtime.mjs` kör bundlad Worker i workerd via Miniflare med signerad Access, äkta HTMLRewriter, sessionsskydd och mediaanrop. Utgående anrop tillåts endast av fixturen. Den nya Node-fixturen använder en genomsläppande HTML-funktion för syntetiskt innehåll.
- **Webbläsare och statiskt bygge.** Playwright kör Chrome mot en tillfällig port på loopback. Chromes DNS-regel tillåter loopback och blockerar extern namnuppslagning. Externa typsnittsreferenser kan finnas i HTML. Innehållet består av 183 syntetiska flaskor med stabila ID:n, kategorier, dolda poster och lagersaldo samt fem syntetiska redaktionella dokument. Byggsteget återskapar låsta Git-blobs i en temporär checkout utan remotes, verifierar fingeravtrycket och kör `buildBeta` med Astro och validering. Slutsteget växlar den lokala serverns genererade filer och publicerade metadata.
- **Befintliga integritetsgarantier.** JWT prövar utfärdare, målgrupp, utgångstid och e-post. CMS-sessionen binds till identitet och branch. Osäkra HTTP-metoder kräver korrekt origin och CSRF. Privat och aktivt repo samt komplett filträd kontrolleras. Flaskradering kräver `If-Match` och Git-skrivning kräver `expectedHeadOid`. Flaskfil, katalogindex och återställningspost skrivs i en enda Git-operation. Redaktionella dokument har varsin revision. Publiceringen låser innehållscommit och fingeravtryck, validerar output och kontrollerar att begäran ännu är aktuell. Lokala testdata och loggar innehåller inga driftbehörigheter.
- **Mätpunkter.** QA-proxyn sätter korrelations-ID per HTTP-svar. Råfilen kopplar Chrome-timing till Workerns exekveringstid och enskilda mockade GitHub-anrop. Browseroperationen grupperar följdanrop. Publiceringens befintliga begärans-ID kopplas till dispatch, körning och lokal bekräftelse. Ingen spårningskod körs i drift. GitHub-spannen inkluderar den valda simulerade väntan och är inga nätverksmätningar mot GitHub.

## Mätprotokoll

Mätningen använder 20 ms fast väntan per GitHub-anrop. Kall start har ny webbläsarkontext utan CMS-cookie eller resurscache och omfattar ett automatiserat klick på **Öppna redigering**. Varm start laddar om i samma kontext. Sektionerna öppnas i fast ordning med varm session. `firstMs` är tiden till första observerade återkoppling via en Playwright-locator. `observedBlockedMs` mäter från observerad arbetsyta eller väntetillstånd till observerad upplåsning. `committedMs` för mutationer slutar vid synlig bekräftelse. Totalen inkluderar efterföljande statuskontroll där sådan görs. Lokala väntetider omfattar Chrome och Playwrights observeringsintervall. Uppgifterna är inte ett mått på bildskärmens paint eller produktionens nätverk. Percentiler beräknas med nearest rank och p95 utelämnas vid färre än 20 observationer.

### Lokal baslinje

Chrome 158.0.8127.108, Node v24.22.3, Apple M1, ARM64. Tiderna i tabellen anges i millisekunder. Streck betyder att måttet inte observerades eller att provantalet var för litet för en percentil. Vid ett prov visas observationen i p50-kolumnen.

| Operation | n | Första feedback p50 | Blockering p50 | Totalt p50 / p95 | CMS-/GitHub-anrop p50 |
|---|---:|---:|---:|---:|---:|
| Start, kall | 20 | 66 | 24 | 283 / 300 | 4 / 9 |
| Start, varm | 20 | 37 | 78 | 149 / 165 | 3 / 9 |
| Navigering till Matmeny | 20 | 59 | 78 | 144 / 159 | 3 / 9 |
| Navigering till Öppettider | 20 | 46 | 76 | 136 / 156 | 3 / 9 |
| Navigering till Kontaktuppgifter | 20 | 41 | 76 | 127 / 141 | 3 / 9 |
| Navigering till Aktuellt | 20 | 49 | 77 | 200 / 208 | 3 / 9 |
| Navigering till Provningar | 20 | 58 | 78 | 202 / 228 | 3 / 9 |
| Navigering till Flaskor | 20 | 55 | 76 | 164 / 185 | 3 / 9 |
| Kategorifilter | 20 | 38 | – | 38 / 45 | 0 / 0 |
| Flasksökning | 20 | 10 | – | 10 / 10 | 0 / 0 |
| Skapa flaska | 20 | 22 | 181 | 415 / 449 | 2 / 11 |
| Redigera flaska | 20 | 30 | 181 | 419 / 422 | 2 / 11 |
| Radera flaska | 20 | 78 | 132 | 460 / 483 | 2 / 11 |
| Återställa flaska | 20 | 138 | 245 | 643 / 648 | 3 / 22 |
| Hämta publiceringsstatus | 20 | – | – | 64 / 67 | 1 / 4 |
| Starta publicering | 1 | 46 | – | 124 / – | 1 / 6 |

Den fulla lokala publiceringskedjan tog **5,74 s** i ett prov. Efter klicket bekräftades den lokala växlingen vid **3,37 s**, med **2,93 s** för det giltiga bygget inklusive materialisering av Git-blobs. CMS bekräftade därefter status efter **2,38 s**. Växlingsprovet inkluderar även en avvisad jämförelse före bygget. Efter dispatch krävde bekräftelsefasen **1 CMS-anrop** och **5 GitHub-anrop**. Den lokala växlingen ersätter runnerkö, installation, uppladdning och Cloudflares globala utrullning.

[Resultatfilen](CMS_STAGE1_RESULTS.json) innehåller också per-ruttstatistik för webbläsarnätverk, Worker-tid och enskilda mockade GitHub-anrop. Den fullständiga råfilen med korrelations-ID:n kan återskapas med kommandona nedan. Mätningen av pending-status gäller flaskändringar mot en varm jämförelsesnapshot. Mätningen av dokumentmutationer täcks av regressionstesterna utan separat webbläsarpercentil.

### Historisk drift

Revisionens autentiserade Safari-mätningar omfattade tre omladdningar. HTML tog 26,5–30,4 ms, session 28,3–31,0 ms, publiceringsstatus 1,38–1,55 s och flasklista 1,47–1,57 s. Navigering till Matmeny i ett prov tog 256 ms för dokumentet, 1,51 s för status och 1,41 s för menydokumentet. Läsvärdena är från drift, utan genererade skrivningar.

Tio lyckade historiska Actions-körningar tog 41–84 s från skapad till avslutad körning, median 51,5 s. Runnerjobbens intervall var 36–79 s. Installation tog 12–57 s, byggsteget 3–6 s och Cloudflare-steget 6–10 s. Den verifierade körningen tog 43 s och Cloudflare bekräftade versionen cirka 42 s efter registrerad begäran. Workers Observability var avstängt. Historiska anropstider för riktiga skrivningar och faktisk fördröjning från driftsättning till synlig CMS-status är ej verifierade. [Driftsättningslogg](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47194532815) · [Worker-loggpanelen](https://dash.cloudflare.com/ff2059543dc99f502013308f85bf1e21/workers/services/view/august-bistro-beta/production/observability/events)

## Testmatris

| Scenario | Utfall | Verifiering |
|---|---|---|
| CRUD för flaskor och redaktionella poster | Godkänt | Node-integration för alla sektioner, plus Chrome för flaskor. Öppettider och kontakt är enskilda dokument. De testas genom läsning, uppdatering, återställning och konflikt, med extra öppettidsrad som skapande och borttagning. |
| Isolerade mutationer, atomisk commit, katalogindex och återställningsposter | Godkänt | Samma stabila ID:n, kontroll av Git-HEAD, revisionshashar, listans postantal, bevarade orelaterade blobs och överensstämmelse mellan index, flaskfiler och återställningsposter. |
| `If-Match`, `expectedHeadOid`, två samtidiga sessioner | Godkänt | Fel eller saknad revision stoppar radering. Olika poster sparas från två sessioner. För samma post bevaras exakt en vinnande ändring. |
| Rätt publicerad revision, senare ändringar som ligger kvar, historik och återställning | Godkänt | Node-fixtur och faktiskt Astro-bygge från låst fingeravtryck. Det finns också befintliga tester för status före respektive efter att ny Worker är synlig. |
| Autentisering, behörighet, CSRF, origin och HTML-validering | Godkänt | Ordinarie tests inloggnings- och behörighetsfall samt workerd-körningen med signerad Access. |
| Tio duplicerade API-anrop för spara, radera och publicera | Godkänt | Kontrollerar exakt ett sparat objekt med rätt ID, en återställningspost efter radering och en dispatch med rätt begärans-ID och fingeravtryck. |
| Klickstress i Chrome | Godkänt för sluttillstånd | Tio klick vid sparning skickade en skrivning per flaska. Nio försök att återanvända den borttagna radens knapp efter första raderingsklicket gav inga extra raderingar. En syntetisk publiceringsburst inom en JavaScript-tur kunde skicka tio POST, medan servern endast dispatchade ett jobb. |
| Snabb navigering, omladdning och stängning under sparning | Godkänt | Chrome avbryter efter att Git har accepterat skrivningen medan svaret hålls tillbaka. Ny läsning verifierar exakt en sparad flaska och samma ID/revision. |
| Fördröjt GitHub, simulerad timeout och lyckad sparning med förlorat svar | Godkänt | Fast nätfördröjning samt styrd timeout före commit och svarsfel efter commit. Omförsök av sparning bevarar redan accepterad commit. |
| Avvisad dispatch lämnar en aktiv begäran | **Underkänt** | Röd regression. Innehållet och tidigare publicerad revision är intakta. Status visar ändå pågående publicering efter att dispatch har avvisats. |
| Förlorat svar efter lyckad radering | **Underkänt** | Röd regression. Flaskfilen är borta, indexet innehåller en post mindre och återställningsposten har rätt ID. Identiskt omförsök ger `404` i stället för en bekräftelse. |
| Felande statusanrop | Delvis verifierat | Integrationen injicerar `503` från Actions-listan och verifierar oförändrad publicerad revision. Återhämtning från ett statusfel medan helskärmslåset visas behöver ett separat browserfall. |
| Misslyckat bygge eller deployment | Godkänt lokalt | Felaktigt fingeravtryck avvisas innan bygge. En injicerad driftsättningsvägran efter giltigt bygge verifierar att tidigare HTML och revision fortfarande serveras och att kandidaten förblir opublicerad. |
| CRUD genom varje redaktionell webbläsarvy, verkligt leverantörsfel och verklig tid från deployment till CMS-status | Ej verifierat i denna etapp | Redaktionell CRUD täcks via HTTP. Actions och Cloudflare simuleras i lokala felprov, och driftens skrivvägar provades enbart genom historiska loggar. |

## Risker och beslut inför etapp 2

1. **Hög. Felaktigt publiceringslås efter avvisad dispatch.** Begäran sparas före dispatch. Om GitHub avvisar anropet kan skrivspärren leva kvar under startens respit på upp till 120 s. Kräv återställningsbart jobb-ID och verifierad statusövergång innan skrivningar frikopplas från låset.
2. **Hög. Otydligt slutläge efter lyckad radering.** Ett brustet svar kan ge lokal återställning av en redan borttagen rad. Kräv avstämning mot faktiskt serverläge innan den optimistiska uppdateringen återställs. Behåll prövning av revision och atomisk indexuppdatering.
3. **Medel. Duplicerad belastning vid publiceringsklick.** Servern behåller korrekt slutläge, men flera POST leder till extra GitHub-läsningar och statusanrop. Jämför antalet POST före och efter en framtida klientändring.
4. **Medel. Produktionslik prestanda och statusåterhämtning.** Labbmätningen fångar klient, routing och kritisk väg utan leverantörsvarians. Innan driftsättning behöver verklig kö, GitHub-svar, utrullning och statusfel under helskärmslås verifieras i avskild miljö.

Underlaget räcker för att börja etapp 2 lokalt mot den låsta baslinjen. De två röda fallen blockerar godkännande av det nya publicerings- och raderingsflödet, och en driftsättning kräver verifierad statusåterhämtning. Ingen del av etapp 2 är påbörjad.

## Testfiler

- [HTTP- och samtidighetsregressioner](../qa/cms-stage1.test.mjs)
- [Två reproducerade kända fel](../qa/cms-stage1.known.mjs)
- [Bygg- och driftsättningsfel i lokal integration](../qa/cms-stage1-build.integration.mjs)
- [Playwright-baslinje och avbrottsprov](../qa/cms-stage1-baseline.mjs) och [sammanställning av råspår](../qa/cms-stage1-summary.mjs)
- [Worker-fixtur och korrelationsspår](../qa/helpers/cms-stage1.mjs), [temporärt Git-bygge](../qa/helpers/cms-stage1-build.mjs) och [kompletterad GitHub-fixtur](../qa/helpers/github-fixture.mjs)

`npm test` gav 80 godkända tester. Den separata workerd-körningen, byggintegrationen och Playwright-baslinjen gav godkända utfall. Den kända felfilen gav två underkända tester med avsett felutfall. Det vanliga Astro-bygget verifierades också.

## Reproduktion

Kör från projektroten med ordinarie Node.js 24. Installera projektets låsta beroenden med `npm ci`. Den separata webbläsar- och Worker-körningen använder egna verktyg utanför projektet.

```sh
npm test
node --test qa/cms-stage1-build.integration.mjs
node --test qa/cms-stage1.known.mjs

qa_tools="$(mktemp -d)"
npm install --prefix "$qa_tools" --no-audit --no-fund playwright@1.58.2 wrangler@4.169.1
WRANGLER_PACKAGE="$qa_tools/node_modules/wrangler/package.json" node qa/hosted-worker-runtime.mjs
"$qa_tools/node_modules/.bin/playwright" install chromium
```

Den kända felfilen ska ge exitkod 1 så länge regressionerna finns. Kör den separat. För en ny jämförbar baslinje vid exakt driftrevision, skapa en temporär arkivkopia. För mätning av en framtida lokal implementation, kör samma benchmark från den implementationens projektrot och lämna `QA_SOURCE_REVISION` tom.

```sh
qa_revision=b2d98ce751749c0bc5f34b75b0f6de26fd95f5bb
qa_source="$(mktemp -d)"
qa_raw="$(mktemp)"
git archive "$qa_revision" | tar -x -C "$qa_source"
cp qa/cms-stage1*.mjs "$qa_source/qa/"
cp qa/helpers/cms-stage1*.mjs qa/helpers/github-fixture.mjs "$qa_source/qa/helpers/"
ln -s "$PWD/node_modules" "$qa_source/node_modules"
(
  cd "$qa_source" || exit
  QA_SOURCE_REVISION="$qa_revision" QA_SAMPLES=20 QA_GITHUB_MS=20 \
    QA_BASELINE_OUT="$qa_raw" PLAYWRIGHT_MODULE="$qa_tools/node_modules/playwright/index.mjs" \
    node qa/cms-stage1-baseline.mjs
)
node qa/cms-stage1-summary.mjs "$qa_raw"
```

Sätt vid behov `CHROME_PATH` till en installerad Chrome med dokumenterad version. Öka `QA_GITHUB_MS` för en separat känslighetsmätning. Alla tillfälliga innehålls- och byggfiler skapas på nytt vid varje körning. Detaljer om historiska steg kan hämtas läsande via `gh api`. Samtliga tio körningar i urvalet listas nedan.

```sh
for run in 47194532815 47191756628 47191181443 47189594154 47188989958 47187338223 47185602915 47182872495 47182426026 47181844994; do
  gh api "repos/antwreger/august_bistro_beta_content/actions/runs/$run" \
    --jq '[.id,.created_at,.updated_at,.conclusion]'
  gh api "repos/antwreger/august_bistro_beta_content/actions/runs/$run/jobs" \
    --jq '.jobs[] | {started_at,completed_at,steps:[.steps[]|{name,started_at,completed_at}]}'
done
```

## Föreslagna acceptanskriterier för etapp 2

1. Hela sviten och de två röda fallen ska passera med samma krav på sparad revision, ID, postantal och orelaterade blobs.
2. En väntande, aktiv eller obekräftad publicering ska inte göra arbetsytan inaktiv. En verifierad, senare sparning ligger kvar som opublicerad tills en ny publicering godkänns. Den levererade versionen ska motsvara det låsta fingeravtrycket.
3. Vid osäker skrivrespons ska klienten kontrollera serverns slutläge innan den återställer raden. Två samtidiga redaktörer får varken tappa sparade ändringar eller publicera fel revision.
4. Kör samma 20-provsprofil före och efter ändring. Sikta på noll global blockering vid statusanrop, oförändrad eller lägre p95 för sparning och radering, samt ingen ökning av GitHub-anrop per operation. Kontrollera statusfel och rätt åtkomstskydd även i workerd.
5. Om acceptans kräver riktiga kö-, nätverks- och driftsättningstider, mät i en separat driftlik Worker och ett separat testrepo med syntetisk data. Det lokala resultatet och historiska Actions-loggar räcker för jämförelsen av befintligt CMS-flöde.
