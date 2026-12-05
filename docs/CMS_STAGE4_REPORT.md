# Etapp 4 · Navigering och läsprestanda

Genomförd 2026-12-05 i det statiska Astro-CMS:et. Jämförelsen utgår från [etapp 1](CMS_STAGE1_BASELINE.md), [etapp 2](CMS_STAGE2_REPORT.md) och [etapp 3](CMS_STAGE3_REPORT.md). Kodbasen är `b2d98ce751749c0bc5f34b75b0f6de26fd95f5bb` med de tidigare lokala CMS-etapperna. All verifiering använde isolerat testinnehåll. Produktion, konfiguration och driftsättning är orörda.

## Ändringar

| Område | Genomförd förändring |
|---|---|
| Navigering | Sektionslänkar använder History API i den befintliga Astro-komponenten. Direktlänkar och modifierade klick fungerar som förut. Besökta sektioner behåller formulär, sökning, lokala lås och scrollposition. En första sektionsläsning påbörjas separat. |
| Innehåll | Sessionen och publiceringsstatusen används vidare mellan sektionsbyten. Verktyget läser de aktuella filrevisionerna från statusen. En ändrad revision laddar om berörd ren vy. En pågående redigering gör att läsningen väntar eller avbryts. Ett dokument vars revision har ändrats under ett öppet utkast behåller utkastet och spärrar sparning. |
| Redaktionella listor | Aktuellt och Provningar renderar listorna direkt från den monterade arbetsytan. Quill laddas först när det behövs i formuläret. Bildväljare, inklistring och släpp kopplas när redigeraren är monterad. |
| GitHub | Läsningar återanvänder verifierade, färdiglästa Git-träd per commit och små JSON-filer per blobhash. Varje läsanrop verifierar ännu aktuell gren, repots åtkomst och session. Två helt kalla parallella anrop kan hämta samma objekt var för sig. |
| Publicering | En lätt status beskriver sparad revision, serverns skrivspärr och om publicering pågår. En separat begäran beräknar antalet opublicerade ändringar för exakt paret sparad och betjänad revision. Väntan på räknaren kan inte spärra en oberoende skrivning. |

[Arbetsyta och navigering](../astro/islands/LocalCms.jsx) · [Avbrytbar sektionsläsning](../src/hooks/useCmsSectionRead.js) · [Riktexteditorn](../src/components/admin/CmsRichText.jsx) · [Worker-rutter](../cloudflare/worker.mjs) · [GitHub-klienten](../cloudflare/github-content.mjs) · [Publiceringsstatus](../cloudflare/publication.mjs)

## Säkerhetsgränser och invalidering

- Sessions- och Access-verifiering sker före privata läsningar. Webbläsarens arbetsyta och tokenreferenser nollställs när sessionen upphör eller byts. Fördröjda svar från föregående session avvisas även om en ny session har öppnats. Sparåtgärder sparas i samma flik under en pseudonym för verifierad identitet och innehållskälla så att samma ägare kan återuppta dem efter omladdning.
- Git-cachen innehåller bara färdigvaliderade data och är avgränsad till aktuell konfiguration för repo, gren och GitHub-behörighet. Upp till åtta snapshots på högst 4 096 filer vardera och 24 JSON-texter på upp till 262 144 UTF-16-kodenheter lagras per instans. En ny aktuell commit väljer rätt snapshot. En ny filhash väljer rätt innehåll, medan samma blob kan återanvändas över flera commits. I/O-objekt och pågående GitHub-anrop delas inte mellan Workerns begäranden. [Cloudflare Workers om I/O mellan begäranden](https://developers.cloudflare.com/workers/observability/errors/#cannot-perform-io-on-behalf-of-a-different-request)
- En lokal mutation utlöser statuskontroll och aviserar andra flikar utan att dela innehåll. Den aktiva vyn stäms av när blobhashen ändrats. En inaktiv vy stäms av vid återbesök. Återanslutning, återgång till fliken och statuspollning fångar även ändringar som gjorts i annan webbläsarkontext. I väntan på en ny kontroll kan vyn visa den senast verifierade kopian. Servern avgör alltid om dess ursprungliga revision fortfarande är giltig.
- Skrivningar går vidare genom den färska kontrollen av repo, gren, publiceringsstatus och revisionsvillkor i varje Git-försök. Flaskan sparas med sin ursprungliga objektrevision även om katalogen förändrats runt den. Atomiska Git-kvitton, återställningsposter, CAS och tidigare P1-skydd är verifierade.
- Räknaren använder såväl sparad som betjänad commit. Inaktuella eller avbrutna räknarsvar appliceras aldrig på nyare status. Ett räknarfel ger generell information om opublicerade ändringar. En förlorad auktoritativ publiceringsstatus behåller den etablerade skrivspärren, medan sektioner och utkast är tillgängliga.

[Transport och sessionsgräns](../src/utils/localCmsData.js) · [Operationsregister](../src/utils/cmsOperations.js) · [Access](../cloudflare/access.mjs)

## Mätning

20 prov per operation med Chrome 158, Node 24, 183 publika flaskor och 20 ms simulerad latens per GitHub-anrop. Tider i millisekunder. Den kalla webbläsaren öppnade en ny kontext; den varma gjorde en dokumentomladdning med befintlig session. Båda använder samma Worker-fixtur över hela mätserien. Sektionsprovets första varv mäter första visning av respektive vy i den sessionen, med Flaskor redan laddad vid starten. [Fullständiga värden och ruttider](CMS_STAGE4_RESULTS.json)

| Operation | Etapp 1 p50 / p95 | Etapp 2 p50 / p95 | Etapp 3 p50 / p95 | Etapp 4 p50 / p95 | GitHub-anrop etapp 3 → 4, p50 / p95 |
|---|---:|---:|---:|---:|---:|
| Start, kall webbläsare | 283 / 300 | 307 / 331 | 298 / 316 | 239 / 257 | 9 / 9 → 4 / 4 |
| Start, varm webbläsare | 149 / 165 | 231 / 243 | 226 / 243 | 93 / 104 | 9 / 9 → 4 / 4 |
| Matmeny | 144 / 159 | 149 / 166 | 137 / 152 | 65 / 78 | 9 / 9 → 2 / 2 |
| Öppettider | 136 / 156 | 145 / 166 | 137 / 165 | 69 / 80 | 9 / 9 → 2 / 2 |
| Kontaktuppgifter | 127 / 141 | 125 / 141 | 127 / 157 | 58 / 86 | 9 / 9 → 2 / 2 |
| Aktuellt | 200 / 208 | 204 / 216 | 203 / 234 | 66 / 70 | 9 / 9 → 2 / 2 |
| Provningar | 202 / 228 | 214 / 238 | 203 / 221 | 66 / 81 | 9 / 9 → 2 / 2 |
| Flaskor | 164 / 185 | 185 / 198 | 175 / 191 | 58 / 63 | 9 / 9 → 0 / 0 |
| Publiceringsstatus med väntande ändringar | 64 / 67 | 66 / 67 | 66 / 67 | 22 / 24 | 4 / 4 → 2 / 2 |

Vid återbesök i samma monterade arbetsyta uppmättes **0 CMS-anrop och 0 GitHub-anrop**. Medianen låg på 33–49 ms och p95 på 38–63 ms beroende på sektion. I första varvet gick antal CMS-anrop från tre till ett per ny sektion. Flaskor hade redan laddats vid starten och krävde noll anrop vid återgång.

Den lätta statusen med väntande ändringar tog 22/24 ms. Den separata räknaren tog 22/65 ms på Workersidan över 79 uppmätta anrop i browserprovet och kunde köras medan andra vyer var tillgängliga. De flesta av dessa räkningar gällde flaskändringar. Felinjektionsprovet för redaktionellt innehåll pausade en GitHub-blobläsning och verifierade att status och andra vyer fortfarande fungerade.

Det första försöket med en lazy-import för hela Aktuellt och Provningar uppmätte 381 respektive 378 ms i median vid första sektionsbytet, trots cirka 23 ms Worker-tid per innehållsanrop. När enbart själva riktexteditorn lades i den uppskjutna importen sjönk sektorernas median till 66 ms. Den simulerade publiceringskedjan tog 5,68 s i ett prov, inklusive ungefär 2,37 s från simulerad driftsättning till bekräftad status. Tid för verklig publicering kan inte skattas från ett enstaka lokalt prov.

## Testresultat

| Kontroll | Utfall |
|---|---|
| Ordinarie tester | 104 godkända. Fyra nya tester täcker kontoseparering, varmt giltigt cacheutfall, ny revision, avvisad repoåtkomst, fördröjd läsning, separat räknare och fortsatt definitiv skrivspärr. |
| Separata regressioner och byggintegration | Tre godkända. Publiceringsavvisning, förlorat raderingssvar och en kandidat som inte gick att driftsätta behöll förväntat Git- och publiceringsslutläge. |
| Astro-byggen och Workerd | Publikt bygge och hosted-fixtur passerade. Workerd verifierade autentiserad varm återanvändning med parallella förfrågningar, Access, CSRF, mediehantering och separat publiceringsdispatch. Fyra Chrome-scenarier kördes över den bundlade Workern. |
| Lokala Chrome-sviter | Elva katalog-/CMS-scenarier och sju redaktionella scenarier godkända. |
| Etapp 4 i Chrome | Snabba sektionsbyten, bakåt/framåt, fördröjd läsning, utkast, mutation under navigering, parallell session, gammal räknare och utloggning under väntande lässvar godkända. Tidigare onlinestatus-, historik- och publiceringsregressioner kördes i samma mätkörning. |

Det tidigare testet som förväntade en ny Git-läsning av en redan verifierad publicerad commit kräver nu noll sådana läsningar. Assertions för sparat innehåll och publiceringsstatus är kvar. [API-prov](../qa/cms-stage4.test.mjs) · [Sessionsprov](../qa/cms-stage4-client.test.mjs) · [Chrome-stress](../qa/helpers/cms-stage4-browser.mjs) · [Workerd](../qa/hosted-worker-runtime.mjs)

## Reproduktion

Använd isoleringsförutsättningarna från [etapp 1](CMS_STAGE1_BASELINE.md#reproduktion) och [etapp 3](CMS_STAGE3_REPORT.md#reproduktion). Node 24, separat installerade Playwright och Wrangler samt Chrome kan användas. `CHROME_PATH` kan ange systemets Chrome.

```sh
export ASTRO_TELEMETRY_DISABLED=1
export PLAYWRIGHT_MODULE="$qa_tools/node_modules/playwright/index.mjs"
export WRANGLER_PACKAGE="$qa_tools/node_modules/wrangler/package.json"

npm test
node --test qa/cms-stage1.known.mjs qa/cms-stage1-build.integration.mjs
npm run build
node qa/hosted-worker-runtime.mjs
QA_OUT="$(mktemp -d)" node qa/local-cms-e2e.mjs
QA_OUT="$(mktemp -d)" node qa/editor-cms-e2e.mjs

qa_raw="$(mktemp)"
QA_STAGE4=1 QA_SAMPLES=20 QA_GITHUB_MS=20 QA_SOURCE_REVISION=b2d98ce-stage4-local QA_BASELINE_OUT="$qa_raw" \
  node qa/cms-stage1-baseline.mjs
node qa/cms-stage1-summary.mjs "$qa_raw"
```

Arbetsytan kan provas i den bundlade Workern med samma `QA_SITE_DIR`-kommando som i etapp 3. Mätverktygets `QA_STAGE4=1` kör tidigare stressprov plus etapp 4:s nya Chrome-prov. `QA_SAMPLES=1` räcker för scenarioverifiering.

## Risker och rollback

1. **Fördröjd uppdatering i annan webbläsarkontext.** En synlig inaktiv publiceringsvy kontrolleras normalt efter ungefär 30 sekunder. En pågående eller osäker publicering pollas efter 5 sekunder. Flikar som delar kanal aviserar ändringar direkt vid bekräftelse. Tidsgränserna gäller klientens synlighet och ändrar inte Workerns revisions- eller skrivspärrar.
2. **Instansvärme påverkar vinstens storlek.** En ny Worker-instans eller ett stort Git-träd kan ge fler GitHub-anrop. Under mätningen var den kalla webbläsaren ny, medan samma simulerade Worker betjänade upprepade prov. Verklig instansfördelning, GitHub-latens och kvittotillväxt från etapp 3 återstår att verifiera i en isolerad extern miljö före driftsättning.
3. **Utkast och obekräftade åtgärder.** Utkast är kvar över sektioner inom samma verifierade session. Vid utloggning eller autentiseringsbyte rensas det privata arbetsyteläget. Flikens operations-ID bevaras för samma verifierade identitet och innehållskälla. Den äldre, obundna sessionslagringsnyckeln importeras inte i etapp 4.
4. **Lokal utvecklingsserver.** `dev:cms` använder samma navigering men har sin tidigare läsmodell för publiceringsstatus. Cache- och revisionsproven gäller den bundlade Workern med syntetiskt innehåll.

Återställ frontend och Worker samordnat efter avstämning av eventuella pågående publiceringar och obekräftade sparåtgärder. Lämna det privata innehållsrepots HEAD, operationers Git-kvitton och historik kvar. Etapp 3 kan fortfarande läsa lagrat innehåll och `GET /publication` har kvar det äldre standardsvaret. Minnescachen är förbrukningsbar. Flikens nyckel för sparåtgärder är sessionsavgränsad i etapp 4, så identifiera och stäm av eventuella öppna kvitton före återgång till äldre gränssnitt.

## Beslut

**GO för lokal implementation av etapp 5.** Sektionsbyten återanvänder verifierat tillstånd, mätningarna visar färre GitHub-anrop och proven bekräftar att färska revisionsvillkor och publiceringsspärren består. Extern verifiering av instansfördelning och kvittotillväxt återstår före eventuell driftsättning. Etapp 5 är ostartad.
