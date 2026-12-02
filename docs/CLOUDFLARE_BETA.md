# Cloudflare beta – etablering

## Driftsatt och grundflöde verifierat 2026-12-02

Hemsidan och CMS:et kör nu bakom Cloudflare Access: `https://august-bistro-beta.antwreger.workers.dev` respektive `/ab-admin-portal/`. Detta ersätter historiska uppgifter nedan om att endast kontrollsidan är driftsatt.

- Slutlig [Actions-publicering 46934746265](https://github.com/antwreger/august_bistro_beta_content/actions/runs/46934746265) är godkänd. Cloudflare-version: `f98d0956-6d22-4fbf-b83b-82b0cf17566f`.
- Låst byggkod: `7b534338f8932d2b4f48a25dd1d5cec8b1158f20`. Publicerat innehåll: `c3ad91a6ad2329bc402a7108a3923d4860765976`; fingerprint `9f32767a98d6fa9315e5a0be78a6043929a703b03a1b825650c04ad82d2baf79`.
- Verkligt CMS-test: befintlig testflaska fick tillfällig fritext, sparades i privat Git, publicerades via CMS-knappen ([46934522539](https://github.com/antwreger/august_bistro_beta_content/actions/runs/46934522539)) och texten visades i katalogen. Historiken återställde originalet, som publicerades igen. Alla flask- och innehållsblobs matchar före testet; lagerantal/ID och övriga 182 flaskor är bevarade. Endast testets Git-historik/publiceringsmetadata tillkommer. Inget testinnehåll från denna kontroll finns kvar publikt.
- CMS visar nu ”Alla sparade ändringar är publicerade” och inaktiv Publicera-knapp. Sessionen fungerar efter omladdning/navigering. Verifierade 161 whiskey + 22 rom, katalogsökning/detaljer, startsidans utseende, öppna/stäng bokningsdialog, språk/title/description/canonical/Open Graph/Restaurant/noindex. Inga konsolfel i kontrollerade vyer. Oinloggad åtkomst omdirigeras till Access.
- Ett verkligt statusfel rättades: GitHubs eventfiltrerade körningslista missade nya dispatch-jobb. Status matchar nu begärans unika titel i workflowets körningslista utan eventfilter. Alla nio relevanta CMS-tester passerar, med regression för pågående/lyckat/misslyckat jobb. Rättningen är pushad och ingår i slutpubliceringen.
- Första deployment [46932718780](https://github.com/antwreger/august_bistro_beta_content/actions/runs/46932718780) samt båda CMS-publiceringar är gröna. Byggkontroller för låst innehåll och aktuell begäran passerar. 183 flaskor, 16 rätter, fem nyheter och två provningar byggs. Projektets dokumentation är inte build-output.

Avgränsning: ingen ny fullständig visuell mobil-/no-JavaScript-kontroll, separat anonym assetkontroll, ny bilduppladdning, redaktionell sparning/radering/återställning eller avsiktligt misslyckad distansbuild har körts i denna livekontroll. Dessa har tidigare isolerade lokala tester; fria Workers-gränser vid större uppladdning, oberoende backup och verkliga enheter återstår. Open Graph-bildens produktionsadress behöver verifieras inför lansering. Lokal Cloudflare-session gav 401 vid separat efterkontroll; den separata Actions-nyckeln fungerar för publicering.

Nästa rekommenderade steg: användartest av testmiljön och en avgränsad kompletterande livekontroll av bilder/redaktionellt CMS. Produktion, DNS, originalrepo och databas är orörda. Inga riktiga bokningsutskick aktiveras. Ingen UX-overhaul eller ny migrationsfas har påbörjats.

## Verifierat 2026-12-01

- Team: `https://august-bistro.cloudflareaccess.com`. Publika signeringsnycklar svarar HTTP 200.
- Worker: `august-bistro-beta`, version `81b7dde8-56c1-4f9b-b4c0-9991ec6a703e`.
- Endast `cloudflare/bootstrap.mjs` är uppladdad. Ingen Astro-output eller CMS-data är driftsatt. `ACCESS_AUD` och `BETA_ADMIN_EMAIL` är konfigurerade som server-side-secrets.
- Testadress: `https://august-bistro-beta.antwreger.workers.dev`. Preview-adresser förblir avstängda. Produktionens domän/DNS är orörda.
- Bootstrap nekar åtkomst utan både rätt Access-audience och tillåten administratör. Förfalskade identitetsheaders räcker inte. Tre enhetstester passerar.
- Befintlig Wrangler-inloggning får hantera Workers men får inte läsa/skriva Access-inställningar (HTTP 403). Inga extra behörigheter har begärts.

## Access-status och nästa steg

- Användarens skärmbild visar **All traffic** och **Cloudflare account members → Allow**.
- Användaren har lämnat applikationens AUD; det matchar `kid` i den observerade Access-inloggningsadressen.
- Webbläsartest utan inloggning omdirigeras till rätt teamdomän och visar **Log in to august-bistro-beta - Cloudflare Workers**, med Cloudflare som inloggningsmetod.
- Automatiska Python-anrop fick Cloudflare 1010/403 före applikationen; dessa verifierar inte bootstrap-svaret. Webbläsarkontrollen verifierar inloggningsgränsen.
- Användaren har därefter verifierat inloggningen i Safari och återgett kontrolltexten ”Access fungerar”. Inloggad åtkomst är därmed användarverifierad. Avvisad annan verklig användare är inte distanstestad; bootstrapens identitets-/audience-kontroller är enhetstestade.
- Hela hemsidan/CMS:et är ännu inte driftsatt.

## Implementerat CMS (verifierat lokalt, ännu inte driftsatt)

`cloudflare/worker.mjs` samlar statiska filer och CMS under samma skyddade adress. `run_worker_first` och validering av Access-JWT via **jose 6.2.19** krävs för samtliga anrop, även till statiska filer. Publika sidor gör inga GitHub-anrop. CMS:et använder dessutom signerad HttpOnly/Secure/SameSite-session, exakt origin-kontroll, CSRF-token och storleksgränser. Sessionsnyckeln är slumpmässigt skapad direkt i Cloudflare; inga nyckelvärden har skrivits till kodrepot.

`cloudflare/github-content.mjs` använder GitHubs REST API utan Node-filsystem. Varje transaktion kontrollerar att målrepot är privat. Endast innehållssökvägar tillåts; originalrepo och kodrepo nekas som mål. Ändringar skapar en patch mot befintligt Git-träd och flyttar `main` utan force. Föråldrad filrevision stoppas med 409. Vid konkurrerande orelaterade ändringar läses senaste trädet om. Redirects följs inte. `content-store.mjs` hanterar flaskor, separata innehållsdokument, historik, återställning och hashnamngivna rasterbilder. Riktext saneras med native HTMLRewriter vid sparning och befintlig DOMPurify vid build. Bildformat/signatur och högst 1 MB kontrolleras. Historikvyn visar de senaste 20 filversionerna; äldre versioner finns kvar i Git.

Det privata katalogindexet är uppgraderat till schema 2 med filrevisioner, via commit **ab8876154d699ac3c73fedc7e0ac79d81b45182a**. Verklig API-transaktion och efterföljande listning av 183 flaskor passerar. Flask- och dokumentblobs är identiska före/efter. Manuella Git-ändringar som gör indexet osynkroniserat stoppas; indexreparation är en uttrycklig administrativ operation, inte en tyst överskrivning.

Verifiering: **57 enhetstester passerar**, inklusive riktiga signerade JWT, konflikter, samtidiga flaskändringar, indexmigration, återställning, media och separerad publicering. Cloudflares workerd/Miniflare verifierar själva produktionskoden med simulerat GitHub: Access-signatur, origin/CSRF, native HTMLRewriter, bildlagring och workflow-dispatch. Chrome på desktop/mobil verifierar befintligt formulär, sparning/reload, riktext/bilduppladdning, kontakt och publiceringsstatus. Katalogens 183 poster och metadata fungerar utan JavaScript. Inga oväntade externa anrop, konsol-/hydrationsfel eller JavaScript-fel upptäcktes. Tester ändrar inte användarens innehåll. Artefakter finns i `../hosted-cms-checks/`.

Astro-build mot privat innehåll passerar (183 flaskor, 16 rätter, fem nyheter, två provningar). Vite-build passerar och `docs/` är oförändrad byte-för-byte efter båda. Wrangler dry-run paketerar Worker/87 statiska filer. Hela distansflödet, verklig Actions-körning och fria Workers-gränser vid större uppladdningar återstår att verifiera efter credentials/driftsättning. Befintliga beroendeadvisories och andra tidigare risker i projektstatus är inte bortgranskade av denna etapp.

## Separat publiceringsjobb

Mallen `cloudflare/content-repository/publish-beta.yml` ska installeras som `.github/workflows/publish-beta.yml` i det privata innehållsrepot. Den körs endast via `workflow_dispatch`, inte vid varje sparning. Kodversionen låses till en fullständig SHA i repo-variabeln `BETA_CODE_COMMIT`. CMS:et sparar en publiceringsbegäran med exakt innehållscommit/fingerprint och startar jobbet. En kö serialiserar jobben. Före build och deployment kontrolleras att begäran fortfarande är den senaste.

Workflowet är installerat genom privat commit `8703ecbf2068b69c87b667ff7274650f14a22fc9` och passerar actionlint 1.7.12. `BETA_CODE_COMMIT=52c92dacab2ff0c21ca1104eda1d727be188134f`. [GitHub-build 46734530140](https://github.com/antwreger/august_bistro_beta_content/actions/runs/46734530140) passerar med `validate_only=true`: verklig Linux/Node 24-installation och Astro-build, medan deployment uttryckligen hoppas över. CMS skickar inte detta val och använder normalt publiceringsläge. Ett contextfel vid första registreringen rättades innan denna gröna kontroll. Senare dokumentationscommits behöver inte ändra den låsta byggkoden.

`scripts/build-beta.mjs` validerar innehåll, stoppar oväntad krympning mot senast driftsatta antal, filtrerar privata fält, kopierar bara refererade bilder och bygger i en ny separat katalog. Fingerprint, HTML-antal, artikelfiler och kontaktmetadata verifieras. Worker och statiska assets deployas tillsammans först efter lyckat bygge. Ett byggfel startar ingen deployment. Sparade ändringar efter byggningens innehållscommit visas fortsatt som opublicerade. CMS pollar endast medan en publicering pågår.

Normal deployment ska alltid använda den genererade `wrangler.json`, eftersom den innehåller rätt publicerad commit/fingerprint/antal. Använd inte bootstrap-konfigurationen efter full driftsättning annat än som en avsiktlig låst reservsida.

## Kvarvarande aktivering

1. **Genomfört efter uttryckligt godkännande:** kodpush, workflow-installation, låst kodreferens och grön GitHub-build enligt ovan. Ingen deployment har gjorts; kontrollsidan kör vidare.
2. **Registrerad i Cloudflare:** användaren har sparat **GITHUB_CONTENT_TOKEN**, vars typ **secret_text** verifierats via Wrangler. Värdet har inte hämtats. Avsedd behörighet är fine-grained **Contents: read/write** och **Actions: read/write**, endast för privata innehållsrepot; verklig CMS-åtkomst behöver fortfarande funktionstestas. Den befintliga bredare lokala gh-inloggningen har inte kopierats till Worker.
3. Skapa en separat **account API token** i Cloudflare med rollen **Workers Editor**, avgränsad till den befintliga Workern **august-bistro-beta**, utan DNS-/Access-/billing-behörigheter. [Cloudflares aktuella roller](https://developers.cloudflare.com/workers/authorization/workers/) stöder per-Worker-scope och anger Editor som miniminivå för deployment av en befintlig Worker. Den äldre behörigheten Workers Scripts Edit gäller alla kontots Workers och ska inte väljas som standard när per-Worker-scope finns. Lägg nyckeln som Actions-secret **CLOUDFLARE_BETA_DEPLOY_TOKEN** i privata repot. Verifiera med första riktiga jobbet innan extra behörigheter övervägs.
4. Worker-secrets **ACCESS_AUD**, **BETA_ADMIN_EMAIL**, **CMS_SESSION_SECRET** och **GITHUB_CONTENT_TOKEN** finns registrerade. Lägg aldrig credentials i chatten, i workflows, statiska filer eller Git. Lokala `.dev.vars*` ignoreras och blockeras av utvecklingsservrarna.
5. Driftsätt första verifierade beta-builden, kontrollera Access även på assets och CMS, och genomför en avgränsad verklig spara → Actions-build → publicera → återställ-kontroll med testinnehåll. Produktions-API och riktiga bokningsutskick förblir blockerade.

## Etablerat separat innehållsrepo

- Repo: [antwreger/august_bistro_beta_content](https://github.com/antwreger/august_bistro_beta_content), **private**, separat från det publika kodrepot. Skapat och verifierat efter användarens ”ja skapa”.
- Förberedd lokal kopia: `../../work/cloudflare-beta-content-seed` räknat från kodrepot. `SEED_MANIFEST.json` anger innehållscommit `1de40f8a3090ffb471d37fac19e7b906e9ed77bd` och 183 flaskor, fem innehållsdokument samt noll privata mediafiler.
- Kopian kommer från nuvarande lokala CMS, inklusive lokalt sparade ändringar. Lagerfält finns i en post och stannar i det privata repot. Inga dolda poster finns i just denna kopia. Publika data ska fortsätta filtreras av befintligt publiceringskontrakt.
- Filer: `bottles/<id>.json`, `content/{menu,hours,contact,news,tastings}.json`, privat `catalogue.json`, tom `deleted.json`, README och seed-manifest. Inga credentials, `.env`, lokal `.git`, databas eller bokningar kopieras. Separat betahistorik startas; originalets lokala Git-historik bevaras på datorn.
- Initial `main`-commit: `ec6f1dc7ad013457be61d21e8beb58142c954ee0`. 192 filer pushade. Remote-commit och Git-träd matchar den lokala kopian exakt; privat synlighet/default branch verifierade via GitHub API. Lokal beta-kopia är ren och följer `origin/main`.
- Ursprunglig lokal CMS-commit är fortfarande `1de40f8a3090ffb471d37fac19e7b906e9ed77bd` och dess Git har fortfarande ingen remote. Ingen befintlig innehållshistorik har skrivits om. Kodleveransen är separat committad/pushad enligt verifieringen ovan.
- Den breda lokala GitHub-inloggningen används endast lokalt mot GitHub. Användaren har separat lagt CMS-nyckeln direkt i Cloudflares secret storage; inga tokenvärden finns i kod eller dokumentation.
- Privata repon ingår i [GitHub Free](https://docs.github.com/en/get-started/learning-about-github/githubs-plans). Ett betalt abonnemang behöver inte aktiveras för att skapa repot. Bygganvändning i Actions har separata kvoter som behöver kontrolleras innan publiceringsflödet aktiveras.

Implementeringen och byggmallen är klara för aktivering, men punkterna ovan återstår. Tills dess förblir endast kontrollsidan driftad.

## Driftsättningens gräns

Bootstrap är endast en låst kontrollpunkt för Access, inte en fungerande hemsida eller ett driftat CMS. Den använder `ctx.access` utan Static Assets. När statiska filer ansluts måste Access-JWT valideras separat: Static Assets interna router vidarebefordrar inte `ctx.access` till applikations-Workern. Se [Cloudflares dokumentation](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).

Anpassningen till privat Git-lagring och separat Astro-byggprocess är implementerad och lokalt testad. Den sista deploy-nyckeln samt första driftsättningen och fullständiga distansverifieringen återstår. Ingen databas införs. Sparning och publicering förblir separata, och ett misslyckat bygge får inte ersätta fungerande publicering.

Kod och workflow är committade/pushade efter användarens uttryckliga godkännande. Produktion och originalrepo är orörda. Hela applikationen har ännu inte driftsatts.

## Kommandon

```sh
node --test qa/cloudflare-bootstrap.test.mjs
node --test qa/*.test.mjs
node scripts/build-beta.mjs /absolut/privat-checkout /absolut/ny-buildkatalog
pnpm dlx wrangler@4.169.1 deploy --config /absolut/ny-buildkatalog/wrangler.json
```

Lokalt runtime-/browsertest: `node qa/hosted-worker-runtime.mjs`, med `WRANGLER_PACKAGE` till en installerad Wranglers `package.json`. Valfria `QA_SITE_DIR`, `PLAYWRIGHT_MODULE`, `CHROME_PATH` och `QA_OUT` aktiverar browserkontroller mot byggd beta. Miniflare/esbuild används från Wrangler; bara jose tillkommer i projektets beroenden.
