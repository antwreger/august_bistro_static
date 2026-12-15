# Projektstatus – August Bistro Static

## En enda version · 15 december 2026

Supabase-versionen är nu den enda versionen av August Bistro. Grenen `migration/supabase` är sammanslagen med betans ändringar från 15 december (mjukare fade i hero på mobil och provningsbilder) och är `main` på GitHub. Det automatiska arbetsflödet som skickade varje push till `main` vidare till betan (`deploy-cloudflare.yml`) är borttaget, så en push driftsätter ingenting. Demon körs på august-bistro-demo.antwreger.workers.dev. Betan på august-bistro-beta.antwreger.workers.dev och dess innehållsrepo `august_bistro_beta_content` används inte längre. augustbistro.se kör fortfarande den äldre Vite-sajten (repot `August-2.0`) tills bytet görs. Gamla lokala kopior är flyttade till `~/Documents/_arkiv/august-bistro-2026-12-15`.

## Supabase-demo · 14 december 2026

D1 och D2 verifierade lokalt på migration/supabase i 68d7d15. Varje sparning gäller direkt för vald åtgärd. Nästa steg är D3, publik läsning från Supabase. Se [styrdokumentet](SUPABASE_MIGRATION.md). Ingen driftsättning.

## Provningssidan med bakgrundsbild och provningsbilder på betan 2026-12-15

Provningssidan har åter den tidigare bakgrundsbilden (`bust.webp`, tonad 65 %) med innehållet på ett gemensamt svart kort som whiskylistan; på mobil har kortet en smal kant så att bilden syns. Provningslistan på provningssidan och startsidan visar artikelns omslagsbild i 4:3 med datumet på bilden, i full bredd 16:9 på mobil. Provningar utan bild får en datumruta på bred skärm och en datumrad på mobil. Testkopian `dashboard-test` har i dag inga provningar med bild. Kod `630c8bc` driftsattes på betan. Verifierat med `npm test` (143), `npm run build` och webbläsarkontroller i 320–1920 px. `qa/ui-ux-approved.mjs` fastnar redan på `main` i steget som klickar Whisky & Rom från menysidan; övriga kontroller passerar. [Publiceringskörning 49588483684](https://github.com/antwreger/august_bistro_beta_content/actions/runs/49588483684).

## Mjukare fade i hero på mobilen 2026-12-15

Logga och knappar i hero bleknar nu med en scrollstyrd CSS-animation i stället för ett skript, så fadet följer scrollningen utan hack och utan ryck när mobilens adressfält ändras. Skriptet finns kvar som reserv i äldre webbläsare och vid minskad rörelse. Hero-knapparnas osynliga bakgrundsoskärpa är borttagen. Kod `a374125` driftsattes på betan. Första aktiveringen stoppades före driftsättning när Cloudflare inte kunde läsa den nyss uppladdade versionen; omkörningen lyckades. Verifierat med `npm test` (143), `npm run build` och webbläsarkontroller i mobil- och desktopläge. [Publiceringskörning 49577287693](https://github.com/antwreger/august_bistro_beta_content/actions/runs/49577287693).

## Stavningen whisky på betan 2026-12-06

All synlig text på sajten och i CMS skriver nu "Whisky". URL:er och datanycklar (`?category=whiskey`) och egennamn som W.D. O'Connell Whiskey Merchants är oförändrade. Kod `5fa1e94` driftsattes på betan. [Publiceringskörning 47582750339](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47582750339).

## Designrevisionens åtgärder på betan 2026-12-06

Alla P1-, P2- och P3-åtgärder från den oberoende designrevisionen samt brödsmulan i CMS (C-12) är genomförda: rubrik- och avståndssystem, kontrollhöjder, hörnradier, datumformat och sammanslagna CMS-tokens. Filterknappen är oförändrad. Kod `3ada7ae` driftsattes på betan med befintligt innehåll från `dashboard-test`. Kodrepots bevakningssteg fick 404 direkt efter start, men själva publiceringen lyckades. Verifierat med `npm test` (143), `npm run build` och webbläsarkontroller i 320–1280 px. augustbistro.se är orörd. [Publiceringskörning 47581326499](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47581326499).

## Designrevision på betan 2026-12-05

Den publika sidan och dashboarden har fått den nya designen. Startsidan visar kommande provningar och de senaste inläggen. Provningssidan delar upp kommande och tidigare provningar. Sidhuvudet bokar bord och saknar egen menypost för Aktuellt. Provningssidan har ingen egen bokningsknapp. Dashboarden har grupperad sidomeny och publiceringsrad överst, som flyttas längst ned på mobil. Verifierat lokalt med `npm test` och `npm run build`, CMS-flödet från början till slut, bläddringstester samt kontroller i 375 och 1440 px. Endast betan driftsätts. augustbistro.se och den äldre Vite-sajten är orörda. `bottle-ui-regression` och tre kontroller i `spacing-dashboard` föll redan före ändringen.

## Fas A mot GO för etapp 6 2026-12-05

Granskningen av `048d00f` bekräftade NO-GO för etapp 6. Lokalt loggar aktiveringen nu formen på obekräftade Cloudflare-svar, och avstämningen läser upprepade gånger utan ny aktivering. Workflowmallen stoppar andra brancher än `dashboard-test` före hemligheterna. Mallen är installerad på båda brancherna. Cloudflares riktiga aktiveringssvar innehåller bara ett id. Kod `4fc001c` bekräftar det genom att läsa den exakta betjänande versionen och nådde den bekräftade grenen på betan. Etapp 6 har fortsatt NO-GO tills R2-pekaren är verifierad. [Fas A](CMS_STAGE5_REPORT.md#väg-till-go-fas-a-2026-12-05).

## Återhämtningsfix driftsatt på den statiska betan 2026-12-05

Betan verifierade att en uppladdad version kan återtas före aktivering och att ett försenat jobb därefter stoppas. Den vanliga publiceringen bekräftar ett tvetydigt svar mot exakt aktiv Worker-version. Kod `dedb4b9` återställde betans ursprungliga innehållsfingeravtryck efter provet. Etapp 6 har fortsatt NO-GO vid ett permanent oavgjort utfall. [Återhämtningsrapport](CMS_STAGE5_REPORT.md#uppföljning-av-återhämtning-2026-12-05) · [Avslutande verifiering](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47563917873).

## CMS-etapp 5 driftsatt på den statiska betan 2026-12-05

Kod `018f01f` och publiceringsflödet med låst innehållsrevision är verifierade med GitHub Actions och Cloudflare. En dold testflaska raderades under publicering. Betan publicerade därefter den återställda arbetsrevisionen med ursprungligt innehållsfingeravtryck. Etapp 6 har fortsatt NO-GO tills återhämtningen vid ett oavgjort driftsättningsutfall har verifierats. [Slutrapport](CMS_STAGE5_REPORT.md) · [Avslutande körning](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47553653646).

## Kodleverans för CMS-etapp 1–4 till Cloudflare-betan 2026-12-05

Kodleveransen omfattar prestandabaslinjen, säkrare publicerings- och sparflöden samt snabbare navigering och läsningar. Betans kodworkflow bygger vidare med den redan publicerade innehållsrevisionen. [Cloudflare-workflowets körningar](https://github.com/antwreger/august_bistro_static/actions/workflows/deploy-cloudflare.yml).

## CMS-etapp 4 genomförd lokalt 2026-12-05

Sektionsbyten behåller arbetsytan och besökta vyer. Workern återanvänder verifierade Git-objekt och beräknar opublicerade ändringar separat från publiceringsstatus. Isolerade prov stödjer start av etapp 5 lokalt. Ingen driftsättning har gjorts. [Slutrapport](CMS_STAGE4_REPORT.md).

## CMS-etapp 3 genomförd lokalt 2026-12-05

Flaskåtgärder har egna lås, dokument behåller sin skrivgräns och Workern använder atomiska Git-kvitton för säkra omförsök och obekräftade svar. Samtliga tre återstående granskningsfynd är korrigerade på Worker-vägen. Isolerade regressioner stödjer start av etapp 4 lokalt. Ingen driftsättning har gjorts. [Slutrapport](CMS_STAGE3_REPORT.md).

## CMS-revisionens P1-fynd åtgärdade lokalt 2026-12-05

Två blockerande samtidighetsfel efter etapp 2 är åtgärdade lokalt. En osäker publicering behåller skrivspärren och den ursprungliga begäran tills jobbutfallet kan verifieras. Återställning av en flaska kontrollerar samma borttagningspost vid varje Git-omförsök. [Resultat och lokalt startbeslut](CMS_STAGE2_REPORT.md#p1-uppföljning-2026-12-05).

## Koddriftsättning till befintlig Cloudflare-adress 2026-12-03

Pushar till kodrepots `main` startar Cloudflare-driftsättningen med redan publicerat CMS-innehåll. Hela kedjan verifierades via manuell start av samma GitHub-arbetsflöde. Kod `b2d98ce` driftsattes med innehåll `f5dd7703`, och alla 70 tester passerade. CMS-publicering startas fortfarande i CMS. GitHub-nyckeln som används av `CLOUDFLARE_WORKFLOW_TOKEN` löper ut 2 januari 2027. [Verifierad körning](https://github.com/antwreger/august_bistro_static/actions/runs/47193627392).

## Snabbare CMS-skrivningar driftsatta på Cloudflare 2026-12-03

Kod `9b1890b` och den uppdaterade publiceringsworkflowen driftsattes från `dashboard-test` med tidigare publicerat innehåll `8dc22b7f`. Flaskor verifierades i CMS. Första Actions-körningen tog 79 sekunder efter jobbstart, inklusive 57 sekunder för installation med ny cachenyckel. Wrangler installerades på 11 sekunder och Actions sparade cachen. Skrivtiderna verifierades med isolerade testdata före driftsättning. [Publiceringskörning 47188989958](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47188989958).

## Publiceringsräknaren räknar enskilda CMS-poster 2026-12-03

Kod `3611ea5` driftsattes med den tidigare publicerade innehållsversionen `2836d02d`. Publiceringsstatusen räknar tillagda, ändrade och borttagna poster i Aktuellt, Provningar och Matmenyn mot den publicerade versionen. Räknaren verifierades via betans CMS-API samt med isolerade tester lokalt. [Publiceringskörning 47185602915](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47185602915).

## Glipan på dryckessidan borttagen på Cloudflare 2026-12-03

Kod `19e36e6` driftsattes med publicerat innehåll `f59b7e6` från `dashboard-test`. Dryckesinnehållet börjar direkt under menyn på mobil. Chromium- och WebKit-prov före driftsättning verifierade att `#catalogue` fortfarande landar vid knapparna och sökfältet. [Publiceringskörning 47181175809](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47181175809).

## Herons originalformat återställt på Cloudflare 2026-12-03

Kod `87dbe24` driftsattes med publicerat innehåll `f59b7e6` från `dashboard-test`. Herons komponenter och stil matchar versionen före mobiljusteringen `65a1286`. Den driftsatta startsidan kontrollerades i stående och liggande mobilvy i Safari. [Publiceringskörning 47179965805](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47179965805).

## Bokningsmodalens iOS-fält rättade på Cloudflare 2026-12-03

Kod `8a078f0` driftsattes med publicerat innehåll `f59b7e6` från `dashboard-test`. Datum- och tidsfälten följer modalens breddregler även när Safari annars använder egen storlek. Bokningsflödet passerade i Chromium och WebKit. Beta-URL:en kontrollerades i Safaris mobilvy. Verifiering på fysisk iPhone återstår. [Publiceringskörning 47179240182](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47179240182).

## Mobilanpassning driftsatt på Cloudflare 2026-12-03

Kod `65a1286` från `main` driftsattes med samma CMS-version från `dashboard-test` (`f59b7e6`). Herons höjd och bokningsfältens bredd kontrollerades på beta-URL:en i Safaris mobilvy vid 390 × 844. [Publiceringskörning 47177958059](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47177958059).

## Mobilmenyns placering vid återgång från redigerare 2026-12-03

Fokus återställs utan att webbläsaren rullar hela dokumentet. Endast CMS-arbetsytan rullas för att visa listans öppningsknapp eller redigerarens sidhuvud. Dokumentet hålls stilla medan dashboarden är öppen, så att mobilmenyns safe-area-utrymme inte rullas bort. Astro-bygget och 67 tester passerar, inklusive regression för återställt fokus och begränsning till arbetsytans scroll. Mobilens befintliga flödestest har även fått kontroll av oförändrad menyplacering. Webbläsartest och verifiering på verklig iPhone återstår eftersom den lokala miljön blockerar server och webbläsarstart.

## Kod samlad på main 2026-12-03

`main` är nu enda kodbranch och avsedd källa för Cloudflare-betan. De tidigare kodbrancherna `empty-dashboard-beta`, `phase-1-beta-release` och `backup/initial-main` har tagits bort. Dashboardens senaste förbättringar från testbranchens kod bevaras på `main`, inklusive gemensamma sektionskontroller, kompakt matmeny, mobilmeny och redigerarens tillbaka-knapp. Ifyllda menyval och fokusmarkering i befintliga fältramar ingår. Det privata innehållsrepots aktiva `dashboard-test` är en separat datakälla och ändras inte vid kodstädningen.

## Testbeta och publiceringspanel 2026-12-03

Den skyddade betan använder `dashboard-test`. Det tomma startläget driftsattes och verifierades i [körning 47127692296](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47127692296). Publiceringspanelen ligger längst ned i samtliga sektioner och följer den aktiva versionen. Publiceringskontrollen tillåter en beställning åt gången och spärrar innehållets `main` från betadriftsättning. Ordinarie innehåll har återlästs ur en oberoende lokal Git-kopia och byggts med 182 flaskor, 15 rätter, noll nyheter och två provningar.

## Gemensamma arbetsvyer i CMS genomförda lokalt 2026-12-03

Matmeny, Öppettider, Kontaktuppgifter, Aktuellt och Provningar följer nu Dryckeslistans sidhuvud och åtgärdshierarki. Matmenyn har sektionsskapande i dialog. Aktuellt och Provningar har kompakta listor, egna redigeringsvyer och tillgänglig svensk riktextkontroll. Öppettider och redaktörsvyer visar förhandsvisningsknappen ovanför formuläret på smal skärm. Historiken visar aktuell version och en jämförelse före återställning. Publicering sker fortfarande separat. Verifierat med isolerade data i Chrome och WebKit samt lokala och driftade CMS-fixturer, utan driftsättning.

## Referensvy för CMS genomförd lokalt 2026-12-03

Dryckeslistan har en responsiv tabell med pris, kategorival, sökning, träffantal och samlade radåtgärder. Bara dolda flaskor märks i listan. Nya flaskor är synliga som standard och kan döljas i redigeraren. Skapa och redigera flaska använder en egen arbetsvy med grupperade fält. Publiceringsstatus ligger i en kompakt gemensam yta. Alla sex redigerare varnar före förlust av osparat arbete, och sparfältet ligger i dokumentflödet. Isolerade Chrome- och WebKit-prov, 22 CMS-tester, lokala flödestester för katalog och redaktionellt innehåll samt Astro- och Vite-byggen passerade.

## Fokusmarkering för dryckessökning justerad lokalt 2026-12-03

Sökfälten i Astro-CMS och den publika dryckeskatalogen använder kopparfärg på den befintliga ramen vid fokus. I högkontrastläge används systemets fokusfärg. Tryck, tangentbord och rensning verifierades i Chrome på 320, 390 och 1440 px samt WebKit på 390 px. Astro-bygget passerade.

## Sektionsflytt i Matmenyn genomförd lokalt 2026-12-03

**Flytta sektion** visar aktuell placering och alternativen **Flytta upp** och **Flytta ned** i sektionsrubriken. En sparad flytt bekräftar den nya placeringen och återför fokus till den flyttade sektionen. Vid sparfel visas felet i sektionen och alternativen ligger kvar. Chrome på 320, 390 och 1440 px, WebKit på 390 px, sex CMS-tester samt Astro- och Vite-byggen passerade med isolerat innehåll.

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

## Fas 1 förberedd lokalt

Astro är standard för utveckling och bygge. Lokala CMS-publiceringar skriver till innehållskatalogens förhandsvisning. Kodrepot har en PR-kontroll, och workflowmallen för beta läser den driftsatta jämförelsebasen även vid validering. Ändringarna är verifierade lokalt. Det installerade betaworkflowet uppdateras separat vid godkänd driftsättning.

## Historiska migrationsanteckningar

Nedanstående beskriver tidigare etapper. Aktuella startkommandon och dataflöden beskrivs i [README](../README.md) och [driftguiden](CLOUDFLARE_BETA.md).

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

10. Aktuellt och provningar anslutna till lokalt CMS med återanvända riktextredigerare. Listorna lagras separat med stabila ID:n, revisionskontroll och historik som även återställer borttagna poster. Lokal bildoptimering/uppladdning ger autentiserad utkastvisning; privata hashnamngivna bildfiler bevaras i Git. Publiceringen bygger inlägg och kopierar bara refererade bilder till statisk output. JSON, HTML och publik bildkatalog rullas tillbaka vid hanterat publiceringsfel. Extern Git-lagring och tjänster är fortsatt uppskjutna; inga nya beroenden.

## Struktur och gränser

`astro/pages`, `astro/layouts/PublicLayout.astro`, `astro/islands` och `astro/data` utgör nya sidan. `src/components` och `src/utils/bottleData.js` delas med Vite/CMS. `scripts/cms` är den lokala JSON-/Git-tjänsten. Gammal Vite-app och `platform-api` finns kvar som referens men används inte som backend för Astro-CMS:et.

Befintlig CSS-importordning, bilder och fonter återanvänds. Statisk SEO finns i layouten; samtliga Astro-lägen har noindex. Full sitemap/omdirigeringar återstår. Båda byggverktygen skyddar `docs/`; output är `dist-astro/`, `dist-vite/` och `dist-pages/`.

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

- Aktuellt/bilder/provningar: 6 nya tester (35 totalt) täcker bevarat befintligt privat innehåll, bildsignatur/storlek, deduplicering, ID:n, konflikter, radering/återställning och gemensam rollback av bilder/JSON/HTML. Isolerat Chrome-test verifierar skapa → ladda upp bild → sparfel och retry → publicera → radera → återställa för Aktuellt samt mobil skapa/redigera/radera/återställ för provningar. Statiska artiklar, bilder, metadata och fallback-alt fungerar utan JavaScript/CMS. Externa och privata bildreferenser förekommer inte i publicerad HTML. Alla tester arbetar på kopior, inte användarens data.

## Kvar före produktionssättning

- Publikt produktionsläge och separata produktionsbehörigheter.
- Bokningar hela vägen till restaurangens inkorg.
- Godkänd innehållsmigrering, oberoende backup och övad återställning.
- Kundtest av Access/CMS, verifiering av media och en kort kontroll av verkliga mobiler och SEO.
