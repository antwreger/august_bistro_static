# August Bistro · Styrdokument för migreringen till Supabase

**15 december 2026 · Revision 2.8 · Demon i drift bakom Access, startsidan omarbetad.** Publika sidor och CMS kör mot Supabase. Produktägaren har sparat en ändring som syntes direkt på den publika sidan. NO-GO för driftsättning och produktionsbyte. Demonstrationsspåret ändrar tillfälligt arbetsordningen. Alla produktionskrav och tidigare beslut om innehåll, skydd, backup och återställning kvarstår. Beslutet om separat sparning nedan ersätter äldre förslag om en gemensam publiceringsåtgärd.

### Demonstrationsroadmap

Målet är en fungerande Supabase-demo på en separat webbadress. Behåll design och komponenter i både CMS och publik webb. Endast funktionellt nödvändiga anpassningar får göras. Inga ändringar i produktion, befintlig beta, Neat eller DNS. Inga nya betaltjänster, ingen koppling till Augusts domän och ingen merge till main.

| Steg | Status och uppgift |
|---|---|
| D1 · Nuläge | Klart. Vid 79dbc52 var datamodell, lokal import och återläsning verifierade. CMS använde fortfarande Git. |
| D2 · CMS | Klart lokalt med syntetiska data i 68d7d15. Se prov nedan. |
| D3 · Publik webb | Klart lokalt i Astros utvecklingsserver med syntetiska data. Workerd och driftbygge återstår före D5. Se D3-utfallet nedan. |
| D4 · Lokal kedja | Verifiera ändra, spara, läsa publikt, jämföra och återställa utan ombyggnad. Prova konflikter, dolda poster, bilder och bortfall. |
| D5 · Isolerad demo | Driftsatt 14 december före D4, på produktägarens uppdrag. Sparning i demon verifierad av produktägaren. Bilduppladdning återstår. |
| D6 · Liveprov | Funktionstesta CMS och publik läsning på demoadressen. Dokumentera avvikelser och återgå till återstående produktionskrav. |

**Redaktionellt beslut.** Allt sparas separat. Ingen global sparknapp och ingen publiceringsknapp. Spara, ta bort och återställ gäller direkt för vald åtgärd. Versionskontroll, historik, publik projektion och kvitto ingår i samma transaktion. Privata fält förblir privata. Ett öppet formulär är ett lokalt utkast som kan ligga kvar vid vybyte och konflikt. Det följer aldrig med en annan sparning. Menyn versionshanteras som ett dokument med en åtgärd per sparning. Öppettider och kontakt är separata formulär. Nyheter och provningar ändras och återställs per ID.

**Lokalt prov 14 december.** Befintliga sex CMS-vyer via /_cms med Supabase Auth, TOTP och aktiv redaktör. Den äldre tvåstegsfunktionen är spärrad för klienter. Sortimentsskyddet räknar skilda flask-ID:n under 24 timmar över redaktörsgränser, inklusive kategoribyten. Trösklarna från 2B kräver extra bekräftelse bunden till operation och aktuell version. Sista synliga flaskan kan inte tas bort. Oberoende övervakning och larm kvarstår som produktionskrav.

- 143/143 befintliga tester, 32/32 lokala kontroller mot Supabase och 9/9 kontroller i webbläsarprovet inklusive miljövillkor. Båda Astro-byggena godkända. Verifierat bland annat enskild direktpublicering, isolerat utkast, jämförelse och återställning, versionskonflikt, återställning av transaktionen vid fel, privat lager och bildåtkomst. [Köranvisning](../supabase/README.md).
- Provet använde endast syntetiska data. Ingen ny import eller kontroll mot produktion. D2 verifierar databasens publika rader. Publik webb och fullständig kedja återstår. Lokal HTTP på loopback och kortlivad lokal bildbehörighet måste ersättas inför extern drift. Utkast finns i öppna formulär och överlever inte utloggning. Ingen ny kostnad. Backupsektionen är fortsatt planerad, utan implementation.

### Överlämning till Claude · 14 december 2026

**Exakt arbetskatalog** är `/Users/anton/Developer/august-bistro/site`. Öppna den katalogen i Claude. Sedan 15 december är `migration/supabase` sammanslagen och uppladdad som `main` på GitHub. Arbeta på `main`. Beskrivningen nedan av läget 14 december är historik. Före denna dokumentationscommit var arbetskopian ren vid `4e4fad2`, fem commits före lokal `main` (`341abdb`). Med överlämningen är grenen sex commits före main. Den 15 december tillkom `caa17d5` (publik läsning och demon), `6b8723c` (startsidan) och dokumentationen av dessa. Kontrollera aktuell HEAD med `git log -1 --oneline` och arbetskopian med `git status -sb`. Ingen push eller merge.

**Gällande beslut.** Betan styr kod, design och användarupplevelse. Verifierad aktiv produktionsdatabas styr innehåll vid migrering. Bevara 186 flaskor med ID och metadata, varav 185 publika i 2B och gin privat. Ingen namnmatchning. Äldre public.bottles ingår i backup och utreds separat. För lokal utveckling används syntetiska data. Ingen administrativ produktionsanslutning. Se ovan för sparflödet, nedan för backupbeslut och avsnitt 8–10 för kvarstående produktionskrav. Kontaktmejl inför lansering är fortfarande öppet.

### Lokal start på denna Mac

Miljön är avstängd och D2:s tillfälliga testvolymer är borttagna. Node 24, npm-beroenden, Supabase CLI och den isolerade Colima-profilen finns lokalt. Kör följande i **båda terminalerna**. Läs in env.sh från work eftersom sökvägarna beror på aktuell katalog. Åsidosätt dess utgångna temporära COLIMA_HOME för att använda befintlig profil i ~/.colima.

```sh
cd /Users/anton/Developer/august-bistro
source ./env.sh
unset COLIMA_HOME
cd site
git status -sb
```

**Terminal 1** startar den lokala virtuella maskinen och håller tunneln öppen. SSH här går enbart till den lokala Colima-maskinen.

```sh
colima start --activate=false --ssh-config=false --port-forwarder none
ssh -o ExitOnForwardFailure=yes -S none -F "$HOME/.colima/_lima/colima/ssh.config" \
  -L 127.0.0.1:58421:127.0.0.1:58421 -L 127.0.0.1:58422:127.0.0.1:58422 -N lima-colima
```

**Terminal 2** startar det olänkade projektet august-bistro-stage1 och CMS. Kontrollera att båda portarna enbart lyssnar på 127.0.0.1. Dela aldrig CLI-utskrifter med nycklar.

```sh
lsof -nP -iTCP:58421 -iTCP:58422 -sTCP:LISTEN
supabase start -x realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >/dev/null
npm run cms:supabase
```

Öppna http://127.0.0.1:58430/ab-admin-portal/. En tom instans saknar redaktör och innehåll. Manuell inloggning kräver aktiv lokal redaktör med verifierad TOTP. För syntetiskt innehåll och automatiserad inloggning finns [D2-proven](../supabase/README.md) för en tom engångsinstans. De skapar inga bestående inloggningsuppgifter för manuell användning. Bildbehörigheten gäller en timme per CMS-start. För dagens statiska referens kör `npm run dev` i separat terminal från projektroten och använd adressen Astro visar. Den publika Supabase-kopplingen saknas ännu. Avsluta med Ctrl+C i CMS, `supabase stop --project-id august-bistro-stage1`, Ctrl+C i tunneln och `colima stop`.

### D3 · Arbetsomfång och acceptanskriterier

Börja i `astro/pages/dryck.astro` och `astro/pages/index.astro`. Anslut sedan meny, aktuellt, provningar, detaljsidor och gemensam sidfot. Återanvänd komponenter och befintlig mappning. Läs vid sidbegäran med anonym behörighet från `public.august_published` och använd endast publikt tillåtna bildreferenser. Håll demoläget separat från betans byggflöde. Ändra inte CMS-flödet. D4 omfattar hela redigeringskedjan.

D3 kan godkännas lokalt när följande är uppfyllt.

- En ny begäran visar ändrat publicerat innehåll utan ombyggnad. Katalog och meny finns i HTML utan JavaScript. Samtliga sex innehållstyper visas i rätt vy, inklusive öppettider och kontakt i sidfoten.
- Befintliga URL:er, stabila ID:n, sortering, filtrering, tillval, bilder och bokningslänkar fungerar med oförändrad design. Inga riktiga bokningar eller utskick. Okänt artikel-ID ger 404.
- Dolda flaskor, gin, lagerantal, historik, privata bilder, utkast och nycklar saknas i publika svar och hydreringsdata. Databasfel får aldrig visas som tomt sortiment med HTTP 200. Utan giltig cache ska sidan ge 503 enligt avsnitt 3.
- Återanvänd `npm test`, `npm run build` och riktade lokala sidkontroller med syntetiska data. Dokumentera startkommando för den nya publika vyn, resultat och kvarstående hinder inför D4. Ingen driftsättning.

#### D3 · Utfall 14 december

**Start.** Starta den lokala Supabase-miljön enligt ovan och kör `npm run dev:public`. Adressen är http://127.0.0.1:58440. Skriptet godtar bara det lokala olänkade projektet och ger webbservern endast den anonyma nyckeln. Stoppa med `npx astro dev stop` om Astro startar i bakgrunden.

**Upplägg.** `astro.live.config.mjs` och `astro/live/` gäller bara den publika Supabase-vyn. `astro.config.mjs`, det statiska bygget och betans flöde använder samma data som förut. Sidorna hämtar innehåll genom `astro/data/publicContent.mjs`. Alla publicerade rader läses i ett anrop per sidbegäran, utan cache. Vid databasfel, avkortat svar, saknad meny, kontakt, öppettider eller sortiment ges 503 med Retry-After. Publicerade CMS-bilder hämtas via `/images/cms/<namn>` med anonym behörighet.

**Verifierat.** 149 npm-tester, statiskt bygge med 21 sidor. Mot lokal Supabase med innehåll från D2-provet (32/32): /, /dryck, /meny, /aktuellt, /dryckesprovningar, provnings- och artikelsida gav 200. Okända ID, sidnummer och adresser gav 404. En ändrad rad syntes på nästa begäran utan ombyggnad. Stoppad REST-tjänst gav 503 på samtliga provade sidor, liksom borttagen kontaktrad. Publicerad inbäddad bild gav 200, okänt bildnamn 404. Lager, nycklar och aktivstatus saknades i svaren. Startsidan och /dryck kontrollerades visuellt i webbläsare, och sökningen fungerade.

**Inte verifierat.** Paginering med mer än en sida, miniatyrbilder, rom med innehåll, bokningslänkar och filterpanelens val, mobilbredd. Kontakt i sidfoten lästes ur HTML men inte visuellt.

**Hinder före D5.** Ingen driftadapter är installerad, så den publika vyn kan bara köras med utvecklingsservern. Inför D4 krävs inget mer. Före D5 ska `@astrojs/cloudflare` och Wrangler provas, särskilt textsaneringen (`isomorphic-dompurify` bygger på jsdom och kan sakna stöd i Workerd). Astro varnar för att `getStaticPaths` ignoreras i serverläget, vilket är avsett.

#### D5 · Läge 14 december

**Miljö.** Eget Supabase-projekt `august-bistro-demo` (`rufidueifigbjgqwladh`, Stockholm, gratisnivå) med de tre migreringarna. Självregistrering avstängd. Innehållet är repots exempeldata, 192 rader och tre bilder, inlagt med `scripts/cms/demo-seed.mjs`. Ingen produktionsdata. Worker `august-bistro-demo` på https://august-bistro-demo.antwreger.workers.dev. Beta, produktion och DNS är orörda. Ingen push.

**Bygge och driftsättning.** `npx astro build --config astro.demo.config.mjs` följt av `npx wrangler deploy -c dist-demo/server/wrangler.json`. Workern kontrollerar Access-token själv och svarar 403 utan `ACCESS_AUD` och `BETA_ADMIN_EMAIL`. Demobygget använder `astro/live/sanitizeHtml.worker.mjs` eftersom DOMPurify kräver ett DOM. Betan och det statiska bygget använder samma sanering som förut.

**Access.** Påslaget för all trafik på workers.dev-adressen. Workerns hemligheter är satta. Anonyma besökare skickas till inloggningen.

**CMS.** Logiken i `scripts/cms/supabase-api.mjs` delas av den lokala Node-servern och `cloudflare/demo/cms.mjs`. Redaktörens inloggning med lösenord och engångskod, ursprungskontroll och CSRF är desamma. Kakan är även Secure. Bilduppladdning är avstängd i demon: den kräver projektets signeringsnyckel och bildbearbetning som Workern saknar.

**Redaktörskonto.** Skapa användaren i Supabase (Authentication → Users), kör `node scripts/cms/demo-editor.mjs` för autentiseringsappen och lägg sedan kontot i `august.editors`.

**Verifierat.** Lokalt: 32 D2-kontroller mot den omgjorda Node-servern, inloggning till ändrad publik sida i Workerbygget, 151 tester, lint och statiskt bygge. I demon, inloggad: publika sidor och bilder svarar 200, okänd adress 404, administrationen visar inloggningen.

**Redaktör.** Ett konto med verifierad autentiseringsapp och aktiv rad i `august.editors`. Produktägaren har loggat in och sparat en ändring som syntes direkt på den publika sidan.

**Inte verifierat.** Bilduppladdning (avstängd), CMS i mobil bredd, alla redigeringstyper i demon.

**Betalplan.** Produktägaren beställde Cloudflare Workers Paid (5 USD/månad plus användning över gränserna) den 14 december. Planen gäller hela Cloudflare-kontot. `/dryck` använde cirka 65 ms CPU per anrop, över gratisnivåns 10 ms. Gratisprojektet i Supabase pausas fortfarande efter en veckas inaktivitet.

#### Startsidan · Produktägarens designbeslut 14–15 december

Produktägaren beslutade dessa avsteg från principen att behålla designen. De gäller startsidan i demon och har inte prövats mot betans godkända visuella referenser i `qa/design/`.

- **Hero.** Två lika breda knappar med guldkant: Kommande provningar, som hoppar till `#provningar`, och Bistromeny. De står sida vid sida från 721 px och staplade på mobil. Ett prov med nästa provning som kort och som piller i heron avvisades som för plottrigt.
- **Ordning.** Hero, Välkommen, Kommande provningar, Aktuellt hos oss och Hitta oss. Att lägga provningarna före Välkommen prövades och avvisades.
- **Guld betyder boka bord.** Fylld guldknapp används bara för Boka bord: i sidhuvudet, i Välkommen och i en fast knapp på mobil, som visas mellan heron och sidfoten. Whisky & Rom i Välkommen och i sidhuvudet leder till `/dryck?category=whiskey#catalogue`.
- **Karuseller.** Kommande provningar (upp till sex, med datumetikett och pris) och Aktuellt hos oss (sex, lättare kort, bild valfri) använder `astro/components/HomeCarousel.jsx`. Pilar och prickar visas bara när korten inte ryms.
- **Öppettider.** Rader med `": "` delas i dag och tid i ett gemensamt rutnät för ordinarie och avvikande tider. CMS-formatet är oförändrat.
- **Text.** Om oss och Hitta oss med liten begynnelsebokstav i andra ordet.

Kontrollerat 15 december: 151 tester, lint, statiskt bygge och demobygge. Knapparnas mått och textcentrering har mätts i 375, 768 och 1280 px på startsidan och i 1280 px på provningslistan, en provningssida och menysidan. Fullbokad provning syns bara i titeln. Ett eget fält vore en förutsättning för att hoppa över fullbokade provningar.

**Nästa spår.** En engelsk version utvecklas i grenen `feature/engelska` från detta läge: fast text, språkväxlare och engelska sidor under `/en/`, med svensk text som reserv för CMS-innehåll. Engelska fält i CMS är ett senare steg.

### Etapp 2 · Senaste verifierade läge

- [Backupmanifest och kvalitetsgrind 2A](ETAPP_2A.md) · 12 december 2026 kl. 12.14.25 svensk tid. Konsistent PostgreSQL-export, 37 filposter och separat SHA-256. Fullständiga offlineåterläsningar i 16.16 och 17.12. Alla 15 tabeller, 223 rader, 123 kolumner och 38 constraints inklusive 16 främmande nycklar matchade. Två refererade provningsbilder och två privata bilagor verifierades. Äldre public.bottles ingår enbart i backup. Grinden dokumenterades i 77c7b2b före arbetet med 2B.
- [Datamappning, reproduktion och testprotokoll 2B](ETAPP_2B.md) · 186 aktiva flaskor med ursprungliga ID och metadata, 183 skilda namn. 163 whisky och 22 rom är publika. 1 gin bevarad enligt tidigare visningsregel. 4 menysektioner, 16 rätter med tillägg, 9 öppettidsrader, kontakt, 2 provningar, 2 bilder och 0 nyheter matchade. Kontaktadressen i driftsatt sidfot skiljer sig från betan och en provningslänk. Värdena bevarades var för sig. Inga oförklarade avvikelser i relevant innehåll. Privata konton och chattdata är avsiktligt exkluderade.
- Importen använder ett tomt lokalt mål, separat privat ursprungsregister, befintlig validering och gemensam publiceringsprojektion. Avbrott provat före commit. Kontrollsummor, omkörning, nyare redigeringar och fältvis återjämförelse godkända. 45/45 syntetiska, 16/16 migrerade och 143/143 befintliga kontroller godkända. Testmiljöerna är avstängda. Skyddad ID-karta och migreringsarkiv finns lokalt utanför Git. Första gallringsprövning senast 11 januari 2027, utan automatisk radering.
- Etapp 3 ska bevara äldre UX, utkast vid 409, individuell återställning, tillägg, exakta artikel-ID:n och kundens bekräftelse före större minskningar. Minst sex förlorade ID, tre eller fler som motsvarar minst en femtedel av kategorin, eller en försvunnen kategori kräver extra granskning. Kategoribyten räknas. Gränserna kan omprövas efter användarprov. En annan kontroll behöver fortsatt övervaka ackumulerat bortfall. Verifiera vilket kontaktmejl som ska gälla innan lansering.

### Beslutat utvecklingsområde · Säkerhetskopiering och återställning i CMS

**Beslut 12 december 2026.** Planering ingår i etapp 3. Funktionen ska vara verifierad före produktionssättning enligt avsnitt 8. Detta beslut ändrar inte pågående etapp. Ingen implementation eller beställning ingår i dokumentationsändringen.

#### Redaktörens och administratörens arbetsflöde

CMS får en egen sektion **Säkerhetskopiering och återställning**. Visa tid och utfall för senaste automatiska försök, senaste verifierade kopia och nästa planerade timbackup. Markera försenade, misslyckade och ofullständiga körningar. Visa när statusen senast uppdaterades så att gamla uppgifter inte ser aktuella ut.

- **Säkerhetskopiera nu** startar en manuell kopia utan att flytta nästa schemalagda körning. Visa förlopp och verifierat slutresultat.
- **Historik** visar tid, typ, omfattning, verifieringsstatus och planerad gallring. Skilj godkända kontrollsummor från genomfört återställningsprov.
- **Förhandsgranska** jämför vald kopia med nuläget utan att skriva till den aktiva miljön. Visa tillkommande, ändrade och försvinnande poster, antal per kategori, dolda flaskor, menyer, utkast, publicerat innehåll och saknade eller ändrade bilder.

**Endast administratörer får återställa från backup.** Kräv förnyad autentisering med MFA, granskad jämförelse och uttrycklig bekräftelse av kopia och mål. Om nuläget ändras ska jämförelsen göras om. Före ersättning ska systemet automatiskt skapa och verifiera en separat backup av nuläget. Vid fel ska ersättningen stoppas. Återläs först i isolerad miljö, kontrollera resultatet och dokumentera utfallet. Redaktörens befintliga möjlighet att återställa en enskild innehållsrevision till utkast kvarstår.

#### Drift oberoende av CMS

- Kör automatiska timbackuper även när CMS är stängt eller otillgängligt. Säkerhetskopiera databasschema, data, policyer, funktioner, nödvändiga beroenden och originalbilder. Knyt rätt bildversion till varje återställningspunkt via ett manifest. Dokumentera separat hur Auth och nycklar återställs. Inga hemligheter i Git.
- Använd extern, privat, krypterad lagring med separata behörigheter. Cloudflare R2 är förstahandsvalet. Den framtida lösningen ska fungera utan DigitalOcean, även för schemaläggning, larm och återställning. Dokumentera och öva en separat administrativ återställningsväg med tillgång till instruktioner, nycklar och kopior även när CMS ligger nere.
- Hämta tillbaka lagrade kopior och verifiera SHA-256 mot manifestet innan de markeras som lyckade. Föreslagen provfrekvens är månatlig och före större ändringar. Kontrollera data, relationer, bilder, Auth och RLS. Mät faktisk återställningstid och möjlig dataförlust. Föreslaget mål är högst en timmes dataförlust.
- Övervaka sortimentet vid publicering och oberoende av CMS minst lika ofta som dagens kontroll. Följ ID, aktiva poster och kategoriförändringar samt ackumulerat bortfall över ett rullande dygn. Larma automatiskt även vid utebliven backup, kontrollsummefel, saknade bilder eller misslyckat återställningsprov. Larm ska nå ansvarig utanför CMS.

#### Retention · Preliminärt förslag

| Kopior | Befintlig driftguide 31 oktober | Förslag |
|---|---|---|
| Timvisa | 7 dagar | 7 dagar |
| Dagliga | 90 dagar | 30 dagar |
| Veckovisa | Ingen separat serie dokumenterad | 12 veckor |
| Månatliga | 12 månader | 12 månader |

**Slutligt beslut återstår.** Efter dag 30 ger förslaget färre valbara återställningsdagar. Tolv veckor motsvarar 84 dagar och veckokopiorna ersätter inte möjligheten att välja en viss dag under dag 31–90. Kontrollera faktiskt bevarade kopior, kostnad inklusive bilder och vilka återställningspunkter som behövs. Jämför även ett alternativ med 90 dagars dagskopior. Behåll nuvarande skydd tills en likvärdig eller bättre ersättning har verifierats i parallell drift. Ingen ny gallringsregel är godkänd.

### Produktägarens beslut 12 december 2026

- Aktiv produktionsdatabas är auktoritativ för innehållet. Skydda samtliga 186 aktiva flaskor med ursprungliga ID och metadata inklusive gin. Bevara senare legitima ändringar genom avstämning före övergång. Ingen automatisk sammanslagning på namn. Betan styr kod, design och UX.
- Ta med äldre public.bottles i backup och utred den separat. Ingen automatisk import av dessa rader till aktiv katalog.
- Återfunnen anslutningsväg är den separat auktoriserade administrativa SSH-identiteten på Macen, därefter runuser som lokal PostgreSQL-administratör och psql mot platform utan startfiler. Sätt default_transaction_read_only vid anslutning, använd uttrycklig skrivskyddad transaktion med tidsgräns, kontrollera transaction_read_only och avsluta med ROLLBACK. Detta är ett försiktighetsskydd. Kontot har fortfarande administrativ behörighet. Endast särskilt motiverad driftkontroll. Använd aldrig denna väg för rutinutveckling, CMS, CI eller automatiserade tester.
- Behåll eller förbättra timbackup, sortimentsövervakning och återställning. Avveckla ingenting förrän en minst likvärdig ersättning verifierats. Inför etapp 2 krävs komplett migreringsbackup, inklusive relevanta filer, bilder och äldre flasktabell, återläst och verifierad i isolerad miljö. Syntetiskt återläsningsprov räcker inte.

### Etapp 1 · Genomförande och kritisk granskning

**Historisk etapp 1, godkänd av produktägaren. Backupkravet uppfyllt i etapp 2A.** Inget arbete i befintlig beta, produktion eller Neat. Ingen produktionsinloggning i etapp 1. Inga ändrade abonnemang. Koden ligger i den isolerade kopian av 341abdb och i leveranspaketet. Ingen commit eller push.

**Vad som kördes.** Supabase CLI 3.6.0, PostgreSQL 17.12, Auth v2.199.0, PostgREST v16.7, Storage v1.106.5 och Node 24.24.0. Docker saknades. Lokala verktyg för Colima, Lima och Docker hämtades och verifierades mot Homebrews SHA-256. En separat lokal VM skapades med endast supabase-katalogen monterad. Vid första start band automatisk portvidarebefordran på alla gränssnitt. Den instansen stoppades och kasserades före kontoskapande och testdata. Slutproven använde endast 127.0.0.1 på portarna 58421 och 58422. Testvolymer kasserade, VM stoppad och portarna stängda efteråt. VM-konfiguration och lokala verktyg finns kvar för fortsatt arbete.

**Leverans.** supabase/config.jsonc, supabase/migrations/20261212000100_august.sql, supabase/tests/stage1.mjs, supabase/README.md och docs/ETAPP_1_TESTER.md. Inga produktionsdata ingår. Alla tre Auth-konton och alla 186 flaskor genererades lokalt per körning. De syntetiska kategorierna fördelades 163/22/1. Första publicering gav 185 synliga flaskor. Gin behölls i arbetsdata. Resultatet visar beteendet med testdata och säger inget om en faktiskt genomförd import.

| Provområde | Verifierat resultat |
|---|---|
| Upprepbarhet | Två nystarter från tomma volymer gav vardera 39/39 kontroller. Identiska provutfall. Separat stopp vid oväntad databasvariabel och redan använd testdatabas. Projektets npm test gav 143/143 utan överhopp. |
| Auth och behörigheter | Riktig lösenordsinloggning och TOTP. Anonym, enbart lösenord, ogiltig token, obehörig användare med egen redaktörsflagga, spärrad redaktör och utloggad session nekades. Självregistrering spärrad. |
| Databas | RLS verifierad på sju tabeller samt storage.objects. Privata tabeller i eget schema utan klientgrants. Publik läsning gäller endast den filtrerade kopian. Fyra avgränsade RPC-ingångar finns. Endast august_change ändrar data. |
| Förlustskydd | Individuell ändring, mjuk radering och återställning kontrollerades mot samtliga övriga rader. Aktiv versionskontroll även efter A→B→A. Samma begäran ger samma kvitto. Annan nyttolast under samma ID nekas. 17 felaktiga ändringar avvisades. |
| Publicering | Samma objekt gav en vinnare och en 409-konflikt. Skilda objekt sparades båda. Gammalt underlag stoppades. Tvingat fel på andra raden rullade tillbaka allt, inklusive kvitto. En oberoende läsare såg den gamla versionen tills transaktionen var klar. Nyare sparning följde aldrig med oavsiktligt. |
| Sortiment | Dolda flaskor och lager saknas i publika svar. Bortfall kräver exakta ID. Efter 186 individuella inaktiveringar stoppades publicering av tomt sortiment även med komplett bekräftelselista. |
| Återläsning | pg_dump av sju syntetiska applikationstabeller återlästes i separat tom databas med syntetiska användar-ID som FK-underlag. Radantal och SHA-256 för samtliga kolumner matchade. Ett privat PNG-objekt återlästes i en annan privat bucket och jämfördes byte för byte. |

**Fel som korrigerades under prov.** Första rollen saknade åtkomst till Auth-schemat. Användaridentitet läses nu från PostgREST:s verifierade JWT-uppgifter. Supabases skydd mot UPDATE utan villkor stoppade en ändring av statusraden. Uppdateringen är nu explicit avgränsad. Slutligen kunde en utloggad token fortfarande läsa utkast. En privat funktion kontrollerar därför att [sessionen fortfarande finns](https://supabase.com/docs/guides/auth/sessions) och hör till användaren. Det återtestades med samma token för läsning och skrivning.

**Förenklingar och kvarstående risker**

1. En fast uppsättning typer delar en tabell för arbetsrader med typkontrollerade JSON-värden. Flaskor har egen nyckel och kategori-FK. Separata dokument används för meny, kontakt och öppettider. En kort gemensam statuslåsning serialiserar skrivningar. Förväntad belastning är låg, men ingen lastmätning har genomförts. Omfattande historik och kvitton saknar ännu gallringsbeslut.
2. Databasfunktionen kontrollerar sessionen med högre behörighet genom en statisk, privat läsfråga med låst sökväg. Granska den på nytt vid Auth-uppgradering. RLS för privat data bygger på att den avgränsade funktionsrollen saknar inloggning. Kontrollera medlemskap och grants igen på staging.
3. Innehållskontraktet är avsiktligt strikt. Exempelvis godtas endast begränsad riktext utan attribut, lokala bildreferenser och kända metadatafält. Äldre länkar, tillägg på menyrätter, bildreferenser och andra avvikelser måste kartläggas utan förlust före import. Inga fält får tyst rensas bort. Provningars pris- och tidsformat ska jämföras med exporten.
4. Redaktörer har ingen direkt uppladdningsrätt. Signaturkontroll, bildhantering, CMS-sessionens cookies, CSRF, återställningsmejl, utkast i webbläsaren och fullständig UI-regression kräver senare integration. Detsamma gäller cache och tidsmålet på 60 s. Inget konsumtionsflöde i befintligt CMS ändrades.
5. Ingen fullständig Auth- eller produktionsåterläsning genomfördes. Källan använder PostgreSQL 16 och det lokala målet 17. Gör återläsningsprovet av källan separat från import till målmodellen. Beräkna också kostnaden för timbackup, larm och lagring innan ett driftbeslut. Tidigare budget är preliminär.

## 1. Vad som är verifierat i etapp 0

| Underlag | Resultat och användning |
|---|---|
| [Kod på main](https://github.com/antwreger/august_bistro_static/tree/341abdbb8d21c90e4c5ab76bf69bee5421722efa) | Enda fjärrgrenen vid kontroll. 341abdbb8d21c90e4c5ab76bf69bee5421722efa är den senaste reproducerade basen. 3ada7ae har dokumenterade designkontroller, 5fa1e94 ändrade synlig stavning till whisky, 341abdb dokumenterade detta. Behåll nyckeln whiskey. Äldre lokal kopia på 00016c4 har egna ändringar och lämnades orörd. |
| [Privat publiceringskörning](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47703047715) | 6 december, 76 s, godkänd. Loggen visar 341abdb och innehåll 93dc2d3557adc4f61f52b6627f3feb09e08bb211. release.json pekar på Worker 6e795c5d-17be-4b89-8f49-e098aa74d5bf. dashboard-test på 298d6df har samma flaskor, dokument och media som byggrevisionen. Privat main på fbc7e66 har 182 katalogposter. |
| Reproduktion | Privat revision byggd lokalt via scripts/build-beta.mjs med låst SHA och kontrollerat SHA-256 0d87857a394aa598881557111205105988f2125a74ca5803b01d90f7b6673c38. Separat exempelbygge passerade, 21 sidor. 143/143 npm-tester godkända på Node 24.24.0. Inga nya visuella godkännanden. Anonym betaförfrågan gav 302. Aktiv trafikfördelning i Cloudflare och autentiserad drift har inte inspekterats. |
| Faktisk produktion | [augustbistro.se](https://augustbistro.se/) ger ett Vite-skal. Koden i src/main.jsx och platform-api beskriver React, Express, PostgreSQL, DirectAdmin-bilder och Resend. Exakt driftsatt backendversion är okänd. Offentliga svar verifierades läsande, utan adminåtkomst. |
| Tidigare granskningar | AGENTS.md, README, docs/PROJECT_STATUS, CLOUDFLARE_BETA, CATALOGUE_CMS_CONTRACT, STATIC_NEWS, STATIC_TASTINGS, CMS_STAGE1–5, qa/QA_REPORT, dashboardrevisionen och Astro-experimentet 3 december. Äldre krav på databasfri drift ersätts av detta uppdrag. Historisk NO-GO för statiska CMS:ets etapp 6 gäller osäker aktivering och en oprövad R2-pekare. Den behöver inte lösas för att pröva databaspublicering. |

Det separata experimentet august_dynamic visade lokal serverrendering med produktions-API och cache. Återanvänd lärdomar om fel och fältfiltrering. Dess äldre kodbas, externa API och separata CMS gör det olämpligt som startpunkt. Den historiska designrapporten noterar också befintliga fel i bottle-ui-regression och tre spacing-dashboard-kontroller. Kör om och klassificera dem innan jämförelse.

## 2. Innehåll och källor

Mätning 12 december. Produktionskolumnen bygger på publika GET-svar under [Augusts API](https://api.augustbistro.se/api/public/a3d_dev/content) för items, categories, content och hours. De är separata läsningar. De visar inte privata poster, alla filer eller en gemensam transaktion.

| Typ | Produktion, publikt | Låst beta | Auktoritet inför import |
|---|---|---|---|
| Sortiment | 186 unika ID, 163 whisky, 22 rom, 1 gin. Alla aktiva. Tre kategorier. | 168 aktiva, 145 whisky, 23 rom. 168 flaskfiler överensstämmer med index. 27 återställningsposter separat. | Kräv konsekvent export av Augusts tenant, categories och items inklusive dolda, lager, metadata och ordning. Aktiv tabell verifierad nedan. Utred separat äldre tabell före import. Behåll gin i underlaget, fortsatt utanför whisky/rom-vyn. |
| Mat | 4 sektioner med 5/4/4/3 rätter, totalt 16. Inga ID i svaret. | 4 sektioner med 3/4/4/3, totalt 14, stabila ID. | tenant_content.menu och godkänd meny. Tilldela saknade ID en gång i sparad mappning. |
| Öppettider | 3 grundrader och 6 extra | 3 grundrader | tenant_content.hours. Stäm av mot /hours. Bevara ordning, avvikelsedagar och fri text. |
| Kontakt | Ingen contact-nyckel i innehållslistan | Eget dokument med gatuadress, postnummer, ort, telefon, visningsnummer och e-post | Stäm av driftsatt sidfot, kartlänk och Restaurant-data med restaurangen. Betans värden är kandidater. |
| Aktuellt | 0 publika | 0 | Kontrollera privat news och arkiv. Fem lokala exempelartiklar och demobild ska inte bli produktionsdata. |
| Provningar | 2, bilder på nuvarande domän | 2, inga gemensamma ID med produktion | tenant_content.tastings, originalbilder och befintliga länkar. Spara ID, datum, tid, pris, platser, titel, ingress, detaljer och bild. |
| Bilder och övrigt | Externa bildreferenser även möjliga i riktext. Full mängd okänd. | 1 mediefil på 39 072 byte. Designbilder i kod. | Exportera original, referenser, filtyp, hash och eventuell alt-text. Inventera föräldralösa filer utan att radera. Logotyp, karusell, om-text, navigation och fasta SEO-texter stannar i kod. |
| Drift och privat historik | Adminidentiteter, eventuell privat historik och bokningsrutiner kräver separat kontroll | Git-historik, deleted.json, operations, publiceringsstatus | Arkivera privat enligt behov. Flytta varken testkonton, lösenord, sessioner, jobb eller Git-kvitton till nya driften. |

**Kritisk avvikelse.** Noll gemensamma flask-ID mellan produktion och dashboard-test, privat main respektive kodexempel. 163 gemensamma namn efter trimning och gemener, men bara 183 distinkta namn på 186 publika rader och 165 på 168 betarader. Differensen 18 är inget bevis för vilka produkter som saknas. Inte heller identiska namn bevisar samma buteljering. Inga automatiska sammanslagningar. Behåll produktions-ID och granska eventuella önskade betaändringar separat.

Publika items hade samma SHA-256 som exporten 10 december, fbb6dcac8d24745f598973ebf5fe2cff146ef73ae99e39e80d7d11ce925f2a67. Det bekräftar samma publika svar. Fältet lagerantal förekom i 185 poster utan observerade ifyllda värden. Även tenant-ID och interna tidsstämplar följer med. Prioritera en separat granskning av produktions-API:ets fälturval. Ingen sådan ändring har utförts.

### Åtkomst och direkt databasverifiering · 12 december 2026

**Slutsats.** En befintlig administrativ SSH-väg fungerar. Ingen särskild databasroll för skrivskyddad åtkomst har kunnat beläggas. Skrivskyddet i denna kontroll gäller sessionen och transaktionerna. Det är ingen permanent begränsning av administratörens behörigheter.

| Källa | Verifiering |
|---|---|
| Arkiverad Codex-session 31 oktober, 01a192bc | SSH-kontot august-audit fungerade men PostgreSQL nekade anslutningen eftersom rollen saknades. Publikt API användes för läsning. Administrativa instruktioner för runuser och senare backup- och återställningskontroller dokumenterades separat. |
| Arkiverad session 4 november, 01a1a67c | Lyckade administrativa körningar med separat SSH-identitet, runuser som postgres och psql. Både direkta SQL-frågor och publikt API förekom. Backup via pg_dump och återläsning i isolerat kluster är separata mekanismer. Ingen belagd sudo-rätt för august-audit. |
| Lokal anslutningskontroll | Separata SSH-identiteter. Ingen användarspecifik SSH-konfiguration, lokal standardprofil för PostgreSQL eller aktiv PG-miljövariabel påträffades. Den dokumenterade administrativa vägen återanvändes utan att ändra behörigheter. |
| PostgreSQL 16, platform | Rollen august-audit saknas. Inga inloggningsbara icke-superanvändare med SELECT men utan INSERT, UPDATE, DELETE och TRUNCATE på public.items påträffades. Detta utesluter inte speciallösningar via vyer eller funktioner. |

Kontrollen använde befintlig administrativ inloggning och psql utan startfiler, default_transaction_read_only redan vid anslutning, tidsgränser, explicit REPEATABLE READ READ ONLY och ROLLBACK. PostgreSQL bekräftade transaction_read_only=on. Endast läsfrågor för metadata, aggregat och kontrollsummor. Inga ändrade roller, inställningar på servern, data eller tjänster. Återanvänd aldrig den administrativa identiteten för CMS eller automatiserad import.

**Resultat för Augusts egen verksamhet**

- public.items har 186 rader, 186 unika ID, 0 inaktiva och 0 utan giltig kategori. Av tre kategorier har whisky 163, rom 22 och gin 1. Lagerfältet förekommer i 185 rader, inga ifyllda värden. Detta gäller nuvarande tabell vid kontrolltillfället.
- SHA-256 för sorterad ID-lista och hela sorterade API-projektionen av public.items med kategorifält matchade de tidigare hämtade publika svaren. Tidsstämplar normaliserades till UTC med millisekunder och JSON till PostgreSQL:s jsonb-textordning. Full projektion 713335917c4d36a56e8b5a064f0e88243a3656d690ce755ae55a857225b0c988. Denna hash är skild från råsvarets bytehash.
- public.tenant_content har exakt fyra nycklar för August. Kontrollsummor på samtliga värden för hours, menu, news och tastings matchade API-svaren. Ingen separat kontaktpost där. Äldre menu_sections, menu_items, news och tastings har noll rader för August.
- **Avvikelse från koden.** public.bottles finns kvar med tre rader, senast uppdaterade 27 februari 2026. Inget ID matchar public.items och endast en rad har en namnträff efter trimning och gemener. platform-api/migrations/006_drop_legacy_bottles.sql beskriver tabellen som utfasad. Kör inte den migreringen. Inkludera tabellen i säkrad backup, kontrollera ursprung och användning separat. Lägg inte till de tre i aktivt sortiment utan verksamhetsbeslut.
- Slutsatsen gäller nuvarande data. Jämförelsen bevisar varken historisk fullständighet före sortimentsförlusten eller att en backup kan återställas. Kontrollera återigen vid slutexport.

Backupens systemtimer var aktiv. Senaste observerade jobb avslutades 11.01.49 svensk tid med status success och kod 0. Sortimentsövervakningen var också aktiv och rapporterade lyckad körning 11.40. Samtliga 186 publika poster tillhör samma restaurang-ID som den lokala dokumenterade övervakningen. Den övervakningen räknar aktiva produkter. En lyckad körning verifierar inte hela databasen.

Enligt driftguiden från 31 oktober finns krypterad extern databasbackup varje timme med 7 dagars timkopior, 90 dagars dagskopior och 12 månaders månadskopior. Guiden beskriver ett då genomfört återläsningsprov. Senaste manifest och återläsningsresultat var inte tillgängliga för läskontot och granskades inte med administrativ behörighet. Nuvarande retention och faktisk återställbarhet har därför inte verifierats. Bilder och klusterroller ingår enligt guiden inte i dumpen.

**Reviderat krav** — använd befintlig timfrekvens som utgångspunkt vid jämförelse. Supabase Pro med enbart dygnskopior skulle försämra skyddet. Prissätt timvisa oberoende kopior, separat mediebackup och återläsningsprov innan val av driftalternativ.

## 3. Arkitekturbeslut som föreslås

**Behåll Astro 7 och React.** Kör Astro på en August-specifik Cloudflare Worker. Förgenerera CMS-skal, typsnitt, bilder, CSS och JS. Rendera alla redaktionella sidor som HTML vid behov. Även sidfoten använder öppettider och kontakt, startsidan dessutom nyheter och kommande provningar. Ett statiskt bygge av dessa sidor skulle återinföra synkroniseringsproblemet. Behåll lokal filtrering och expanderbara flaskor, HTML utan JavaScript och samma CSS. Byt byggtidens getStaticPaths mot parametriserade uppslag med verklig 404.

**Kompatibilitet måste provas.** Installerad Astro är 7.4.13. Enligt npm kräver @astrojs/cloudflare 15.0.0 Astro ^7.5.0. Pröva först 14.4.11 med ^7.4.0 och Wrangler ^4.125.0, kontrollera support vid genomförande. Separera eventuell uppgradering från databyten. Ersätt node:fs, snapshot-miljövariabler, modulglobala innehåll och byggspecifika importer i astro/data och dryck.astro. Prova sanering, bilder, React-hydrering och Workerd tidigt. [Astros adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/).

**Behåll det lilla gränssnittet /_cms.** LocalCms.jsx, src/utils/dataProvider.js och manager-komponenterna kan då fortsätta fungera med samma ursprung och restriktiv CSP. Workern hanterar cookies, origin, CSRF, storleksgränser, SSR, cache, säkra uppladdningar och eventuell bokningspost. Supabase hanterar Auth, PostgreSQL, rättigheter, transaktioner och filobjekt. Använd användarens JWT vid CMS-anrop. Inga GitHub-token eller generella adminnycklar i körvägen. Direkt klientåtkomst skulle kräva ändrad CSP, annan sessionsmodell och ändå säkra transaktioner. Inget separat Express-lager, Realtime eller kö behövs för detta.

**Spara och publicera.** Behåll översikt, förhandsvisning, historik, ångra, osparade formulär, fokus, mobilnavigation och konfliktbesked. Visa exakt vad den enskilda åtgärden påverkar. Spara per objekt med förväntat versionsnummer och unikt operations-ID. Samma ID med annan nyttolast avvisas. Vid förlorat svar läs kvitto. En gammal version ger konflikt även efter A→B→A. Utgå aldrig från att timeout betyder misslyckande.

Publicera den enskilda ändringen vid sparning i en kort databastransaktion. Kontrollera behörighet, version, relationer, tillåtna publika fält, bilder och oväntade bortfall. Kräv ny granskning vid ändrat underlag. För över bara det berörda objektet, öka publiceringsnumret och skriv kvitto i samma transaktion. Läs en konsekvent sidversion i ett SQL-anrop. Andra öppna formulär förblir utkast. Inga innehållsbyggen. Skilj på bekräftad publicering och att alla cachar hunnit uppdateras.

**Cachemål.** Börja utan HTML-cache för mätning. Vid behov högst 30 s per publik normaliserad sökväg i Worker Cache API, webbläsaren omvaliderar. Avgränsa per miljö och kodversion. Cachelagra endast anonym lyckad HTML, aldrig session, CMS, förhandsvisning, privata bilder, fel eller svar med cookie. Ignorera bara verifierat presentationsneutrala parametrar. Lägg inte till en andra TTL för data. Kapa vid midnatt i Stockholm för provningar. Kontrollera svarens ålder även vid långsam hämtning. [Cache API är lokalt per datacenter](https://developers.cloudflare.com/workers/runtime-apis/cache/). En lokal tömning räcker inte globalt.

Föreslaget krav i frisk drift är rätt innehåll på ny begäran inom **60 s från commit**. Prova minst 30 publiceringar, tre regioner, varm och kall cache, listor, detaljer, sidfot och sitemap. Logga commit, publik version och första nya svar. Ingen återgång till äldre version efter spridningsfristen. Om snabbare avpublicering behövs, undanta berörda sidor från cache.

Vid Supabase-fel får fortfarande giltig publik cache användas. Därefter 503 med Retry-After och statiska kontaktvägar, aldrig tomt sortiment med 200. Stoppa skrivningar utan att kasta utkast. Vid Cloudflare-avbrott hjälper inte lokal cache. Om längre läsbarhet vid databasavbrott är ett krav, pröva separat sista godkänd publik kopia med spärr för återkallat material. Den gamla statiska lösningens oberoende av databasen är en verklig fördel.

## 4. Preliminär modell och säkerhet

Förslag till prov, inget fastställt schema. Ett August-projekt per miljö, ingen generell tenantmodell. Privat arbetsdata och separata publicerade rader med uttryckligt fälturval. Publiceringskopian är härledd och får bara skrivas av publiceringsfunktionen.

| Objekt | Skrivgräns och validering |
|---|---|
| categories och bottles | Stabilt ID, kategori-FK, unik slug, ordning, namn, beskrivning, pristext, sortering, synlighet, privat lager, typkontrollerade metadata. Bevara namn, destilleri, ålder, procent, land, region, stil, fat, rökighet, importör, serie, flaska, buteljerad, buteljerare, pris och fritext. Hantera alias och skillnad mellan saknat, tomt och null. Avvisa oklara priser för granskning utan att tappa källvärdet. Endast ett flask-ID per åtgärd. Ingen kedjeradering från kategori. |
| menu | Ett versionsstyrt dokument med ordnade sektioner och rätter, stabila interna ID, titel, namn, pris som text och ingredienser. Validera unika ID och struktur. Flytt mellan sektioner atomisk. Kontrollera bortfallslista. Dela upp först vid påvisade redigeringskonflikter. |
| hours och contact | Varsitt validerat dokument. En ordnad lista öppettider, härled gamla alias. Validera kontaktformat. Spara och publicera varje formulär för sig i en enda åtgärd. |
| news och tastings | En rad per artikel respektive provning, stabilt URL-ID, datum, titel, ingress, sanerad riktext, bildreferens. För provning även lokal tid, pris och platser. Sekundär sortering på ID. Inget nytt reservationssystem. |
| media | Privat original med objekt-ID, hash, typ, storlek och referenser. Kontrollera filsignatur och dimensioner. Låt CMS ladda upp ändringsbara bilder till privat Supabase Storage. Servera via behörighetskontrollerad väg för publicerade referenser. Förhandsvisning privat. Behåll gamla filer så länge återställning kräver dem. |
| Historik och åtkomst | Aktiv redaktör kopplad till auth.users. Versionsnummer per objekt, ändrad av/när, mjuk radering, historik, operationskvitto samt arbets- och publiceringsnummer. Återställ vald version som en ny direkt publicerad revision. Ingen ny utkastsversion för privat lager om det kan sparas separat utan publik effekt. |

### Behörighetsgränser

Idag kontrollerar cloudflare/access.mjs Access-JWT, e-post, signerad sessionscookie bunden till identitet och branch, med HttpOnly, Secure och SameSite Strict. Worker kontrollerar origin, CSRF, storlek och revision. Privata läsningar har no-store. Bevara motsvarande skydd. Staging behåller Access runt hela miljön. För redaktörer rekommenderas inbjudan till Supabase Auth, stängd registrering, MFA och omedelbar kontroll av aktiv redaktör. Undvik krav på dubbla inloggningar i produktion. Verifiera förnyelse, spärr, utloggning och lösenordsåterställning. [Egen SMTP behövs för mottagare utanför projektteamet](https://supabase.com/docs/guides/auth/auth-smtp).

| Identitet | Tillåt | Måste nekas även via direkt API |
|---|---|---|
| Anonym | Godkänd publicerad projektion | Utkast, dolda, lager, historik, original, ändring och publicering |
| Inloggad utan aktiv roll | Ingen ytterligare åtkomst | Samtliga CMS-anrop och privata filer |
| Aktiv redaktör | Läs privat, spara ett objekt, återställ en enskild revision med omedelbar verkan | Återställning från backup, massersättning, godtycklig SQL, rollbyte, ändring av historik och direkt uppdatering av publika rader |
| Importör | Tidsbegränsad körning i isolerat mål | Webbsession, produktionsskrivning under utveckling, åtkomst till Neat |

RLS och minsta grants på alla exponerade tabeller inklusive storage.objects. Håll känsliga tabeller utanför exponerade scheman. Begränsa EXECUTE, använd i första hand anroparens rättigheter. Granska särskilt vyägare och eventuella privilegierade funktioner med låst search_path och smal ägarroll. [Supabase om RLS och nycklar](https://supabase.com/docs/guides/database/postgres/row-level-security). Testa mot databasen och HTTP, inklusive förfalskad roll, gammal JWT, fel origin, fel MIME, XSS, omspelning och privata värden i HTML, hydrering, loggar och cache. Se etapp 1 ovan för verifierad delmängd. Övriga tester kvarstår inför integrerad leverans.

**Neat.** Egen Supabase-organisation är säkrast som grundval. Samma organisation är möjlig med eget projekt om alla organisationsadministratörer är betrodda för båda, kostnadsgränser och behörigheter kan isoleras och gemensam kontorisk accepteras. [Projektbegränsad åtkomst listas för Team](https://supabase.com/pricing). Lägg inte till restaurangpersonal som plattformsmedlemmar. Samma Cloudflare-konto bara om deploymentnyckel, Worker, rutter, domän, cookies, miljövariabler, loggar och kvoter kan avgränsas. Annars eget konto. Testa mot en ofarlig kontrollresurs, aldrig mot Neat. Ingen delad användartabell, databas, lagring, CI-hemlighet eller synkronisering. Behåll nuvarande flaskformat för framtida export.

## 5. Mätprotokoll och kvalitetskrav

**Produktion.** Tre separata curl-GET per URL från samma maskin, utan inloggning. Median TTFB för /, /meny och /dryck blev 75, 70 och 74 ms. Alla gav 200 och identiskt HTML-skal på 2 194 byte med tom root och canonical till startsidan. Även en obefintlig URL gav samma 200. Detta mäter första dokumentet före rendering. Cache-Control var no-store på startsidan. robots.txt och sitemap.xml gav 200. Sitemap innehöll fem huvudsidor. Inventera externa djuplänkar och bevara policy för enskilda robotar.

**Statisk beta.** Lokalt serverad reproduktion på loopback via Python HTTP-server. Chrome 158, Apple M1, 390 × 844, ny kontext per navigation, fem körningar per sida utan strypning. LCP och summa av oväntade layoutskiften observerade till en sekund efter load. Medianer nedan. Ingen simulering av riktig mobiluppkoppling.

| Sida | HTML byte | TTFB ms | LCP ms | Layoutskift | fetch/XHR |
|---|---:|---:|---:|---:|---:|
| / | 13 479 | 1,8 | 136 | 0 | 0 |
| /meny | 14 441 | 1,4 | 148 | 0 | 0 |
| /dryck | 359 755 | 1,5 | 144 | 0 | 0 |
| /aktuellt | 11 331 | 1,7 | 128 | 0 | 0 |
| /dryckesprovningar | 11 553 | 1,8 | 112 | 0 | 0 |

Samtliga fem har en H1, canonical, Open Graph och noindex. Restaurant-JSON-LD på startsidan. Två detaljsidor för provning, ingen nyhetsdetalj i betans innehåll. Ingen sitemap i reproduktionen. Publikt statiskt innehåll kräver noll databasfrågor vid visning. Enskilda mätningar över medianen förekom. Lokala värden kan inte jämföras direkt med produktionens nätverkstider. Fältdata för LCP, INP och CLS, riktiga CDN-träffar och framtida SQL-tider saknas.

**CMS.** qa/cms-stage1-baseline.mjs med QA_STAGE5=1, QA_SAMPLES=5, 183 syntetiska flaskor, 20 ms simulerad GitHub-fördröjning. 16 stressfall genomförda inklusive tappat svar, pågående publicering och sessionsbyte. Google Fonts blockerades av testmiljön. Medianer i ms.

| Händelse | Totalt | Första respons | GitHub-anrop |
|---|---:|---:|---:|
| Kall start | 247 | 82 | 4 |
| Varm start | 109 | 57 | 4 |
| Skapa flaska | 422 | 31 | 11 |
| Redigera flaska | 381 | 39 | 14 |
| Radera | 428 | 28 | 11 |
| Återställ | 482 | 103 | 15 |

Lokal publicering med simulerad drift tog 5,36 s i ett försök. De fem senaste verkliga Actions-jobben tog 76, 76, 99, 92 och 93 s, median 92 s. Jobbtid är inte tid till synlighet. Mät båda vid jämförelse.

**Jämförelse inför GO.** Kör samma innehåll, maskin, version, region, nätprofil och minst 30 prov per väg på statisk referens och kandidat. Separera cacheträff/miss, första uppstart och varm Worker. Föreslagna budgetar att kalibrera på staging är högst 100 ms extra p75 TTFB vid träff och 300 ms vid miss, högst 10 procent sämre p75 LCP, noll SQL vid träff och högst ett siduppslag vid miss. Redovisa även interna SQL-frågor och svarsstorlek. CMS första återkoppling p75 under 100 ms och inga oförklarade försämringar i start eller sparning. Mät verkliga interaktioner. Följ p75 LCP ≤2,5 s, INP ≤200 ms och CLS ≤0,1 när fältunderlag finns.

Kontrollera hela URL-listan från src/main.jsx och Astro, /news/:id, /tasting/:id, /aktuellt/sida/N, provningspaginering, /404, /504, ankare och filter. Bevara produktions-ID eller verifiera 301-karta. Okända URL:er ska ge 404, driftfel 503. Prova navigering utan JS, rubriker, canonical utan filter, sidunika titlar, OG-bild, JSON-LD, sitemap och HTTP-huvuden. Skilj betans spärrar i PublicLayout, _headers, worker.mjs och robots.txt från produktion. CMS alltid noindex. Kontrollera tangentbord, fokus, dialoger, skärmläsare och visuell jämförelse 320–1440 px.

## 6. Kostnad och alternativ

USD per månad före skatt, kontrollerat 12 december. Scenarier, ingen avläst faktura. Antag 100 000 HTML-visningar/månad, 10 procent /dryck, 80 procent cacheträff, 150 kB per dataläsning och 1 GB bilder. Det ger cirka 20 000 sidläsningar från Supabase och 3 GB dataöverföring, 15 GB utan cache, plus bilder och CMS. Vid 10 ms CPU i snitt blir det 1 miljon CPU-ms för HTML. Uppskatta bildtrafik separat med verkliga loggar. Exempelvis 100 000 hämtningar à 200 kB ger 20 GB. Lagring, nät och CPU är olika kostnader.

| Post | Kalkyl och förbehåll |
|---|---|
| [Supabase](https://supabase.com/pricing) | Pro 25 inklusive 10 i beräkningskredit som täcker en Micro. Ytterligare Micro cirka 10. 8 GB disk per projekt, därefter 0,125/GB. 250 GB utgående trafik och 100 GB fillagring inom planens kvoter, därefter 0,09/GB vanlig egress och 0,0213/GB lagring. Kontrollera annan förbrukning vid delning. Free har 500 MB databas, 5 GB utgående och paus efter en veckas inaktivitet. Använd lokal utveckling. |
| [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) | Free 100 000 anrop/dag, 10 ms CPU per anrop. SSR för 360 kB katalog måste provas. Budgetera 5 för Paid, inklusive 10 miljoner anrop och 30 miljoner CPU-ms, sedan 0,30/miljon anrop och 0,02/miljon CPU-ms. Låt statiska resurser gå direkt när åtkomstskyddet medger det. |
| [Backup](https://supabase.com/docs/guides/platform/backups) | Pro inkluderar sju dagars dagliga databaskopior. Storage-objekt kräver egen kopia. Exempel med 5 GB krypterad extern backup inom ledig [R2 Standard-kvot](https://developers.cloudflare.com/r2/pricing/) på 10 GB-månad kan kosta 0 vid låg anropsvolym. Använd separat åtkomst och återläsningsprov. Utökad retention, extern körmiljö och tätare återställningspunkter är inte prissatta här. |
| [Resend](https://resend.com/pricing) | 0 vid högst 3 000 mejl/månad och 100/dag inom tillgänglig kvot. Pro från 20. Räkna även Auth-utskick och kontrollera domän. |

**Budgetförslag 30 USD/mån** för egen Pro och Workers Paid, 25 om Free klarar lasten. Tillfällig extra Micro för staging cirka 10 för hel månad. Delad redan betald Pro med förbrukad kredit ger cirka 10–15 i merkostnad med befintligt eller nytt Workers Paid. Lägg till 20 vid behov av betald e-post. Domän, befintlig hosting under parallell drift, Access, övervakning och eventuell moms tillkommer enligt avtal. Inga abonnemang har startats.

Att behålla statisk beta kan ge lägre löpande kostnad och bättre läsbarhet vid avbrott, men behåller Git, Actions, aktiveringsrisk och väntan. Befintlig drift har separat API, PostgreSQL, bildhosting och mejl. Fakturor och trafik saknas för båda. Ingen belagd besparing i dollar. Den huvudsakliga vinsten är färre publiceringssteg och säkrare avgränsade skrivningar. Räkna inte hem gemensam äldre infrastruktur förrän alla andra beroenden utretts.

## 7. Riskregister

| Prioritet | Risk | Åtgärd och stoppvillkor |
|---|---|---|
| Kritisk | Fel datakälla eller återupprepad sortimentsförlust | Dataansvarig bekräftar källor. Kräv återläst privat export, ID- och fältdiff, inga oförklarade bortfall. Ingen ersättning av hel katalog. |
| Kritisk | Lager, privata bilder eller utkast blir publika | Separata publika fält, RLS och negativa tester i alla åtkomstvägar. En enda läcka stoppar leverans. |
| Kritisk | Bokningar försvinner | HomeInteractions.jsx skickar previewOnly till BookingModal. Äldre POST /bookings använder Resend. Återanvänd validering och dialog. Verifiera leverans i testmottagare, dubbelsändning, felbesked, begränsning av missbruk och minimala personuppgifter. Inga riktiga utskick under utveckling. |
| Hög | Rättningar skrivs över eller publiceras av misstag | Objektversion, granskat ändringsunderlag, kvitto och atomisk transaktion. Prova två samtidiga sessioner, fördröjt svar och radering följd av återställning. |
| Hög | SEO-spärr kvar, gamla länkar eller bilder bryts | Testa både indexerbar produktionskonfiguration lokalt och spärrad staging. Full URL- och mediediff krävs. |
| Hög | Cloudflare-konto eller organisationsroll påverkar Neat | Separat åtkomst, negativa behörighetsprov och kvotkontroll innan delning. Vid osäkerhet välj separat konto. |
| Hög | DB-avbrott, gammal cache eller långsam katalog | Testa fel med kall och varm cache, simulera överbelastning och tidsskifte. Mät resursförbrukning, verifiera 60 s och besluta om reservkopia behövs. |
| Hög | Återgång tappar nya skrivningar | En enda skrivande källa åt gången, ändringsjournal från brytpunkten och repeterad återgång innan lansering. |

## 8. Roadmap och beslutspunkter

| Etapp | Leverans och villkor för GO vidare |
|---|---|
| 0 · Inventering | Genomförd med redovisade luckor. Förankra riktning, datakällor och tillgänglighetskrav. Säkra referensrevisioner. |
| 1 · Databas och säkerhet | Genomförd och verifierad lokalt. Se protokoll ovan. |
| 2 · Import och återställning | Lokalt verifierad. Se beslut och protokoll för 2A och 2B ovan. |
| 3 · CMS | Planera den nya backupsektionen, behörigheter, jämförelseflöde, larm, lagring, retention och återställning utan CMS. Ersätt lagringsdelen i dataProvider och /_cms. Alla sex sektioner, bildflöde, historik, förhandsvisning, konfliktbesked och samtidig redigering passerar. Ingen redaktionell GitHub-trafik eller statuspollning mot Actions. |
| 4 · Publik webb | Börja med /dryck och startsidan för att upptäcka CPU- och sidfotsproblem. Följ med övriga rutter, sitemap och separat säker bokningsväg. Verifiera HTML, cache, datumväxling och uteblivna innehållsbyggen. |
| 5 · Total QA | Testa backupflöden, skydd mot obehörig återställning och avbrott. Kör regressioner från qa, säkerhetsmatris, no-JS, visuella tester, SEO, prestanda, tappade svar och leverantörsavbrott. Redovisa tidigare fel separat. Inga öppna kritiska fel. |
| 6 · Staging | Genomför och protokollför den obligatoriska backupkontrollen nedan. Egen skyddad Worker och eget projekt med separata nycklar, inga riktiga bokningar. Restaurangen provar spara med direktpublicering, rätta, återställa och mobilflöden. Tre regioner, verifierad synlighet och övad rollback. |
| 7 · Produktion | NO-GO utan godkänd backupkontroll. Skriftlig övergångsplan, bemanning, godkänt avbrottsfönster, senaste diff, återställningsprov och uttryckligt GO från produktägaren innan någon produktionsändring. |
| 8 · Avveckling | Bevara befintlig backup, övervakning och återställning tills ersättningen visat minst likvärdigt skydd i parallell drift. Först efter accepterad stabil drift och avslutat rollbackbehov. Arkivera privat innehåll, verifiera återläsning, stäng överflödiga behörigheter och beroenden. Ingen borttagning av delade resurser utan ägarkontroll. |

### Obligatorisk backupkontroll före produktionssättning

**NO-GO för produktionssättning tills samtliga punkter är verifierade.** Dokumentera miljö, datum, ansvarig, resultat och avvikelser i stagingprotokollet. Det lokala återläsningsprovet i etapp 2A avser källsystemet och uppfyller inte denna kontroll.

- [ ] Verifiera CMS-status, nästa körning, manuell backup och historik mot faktiska jobb. Stäng CMS och visa att timbackup och övervakning fortsätter.
- [ ] Prova uteblivet jobb, skadad kopia, saknad bild och partiell sortimentsförlust. Bekräfta att ansvarig får larm utanför CMS.
- [ ] Visa att redaktör och administratör utan förnyad autentisering nekas återställning. Prova ändrat nuläge och misslyckad automatisk säkerhetskopia före återställning. Ingen aktiv data får skrivas över i dessa fall.
- [ ] Prova hela administratörsflödet med jämförelse och verifierad nulägeskopia. Återställ även utan CMS och utan DigitalOcean. Kontrollera databas, originalbilder, referenser, behörigheter och kontrollsummor mot manifestet.
- [ ] Jämför uppmätt återställningstid, möjlig dataförlust, retention och kostnad med befintligt skydd. Dokumentera beslutad retention och godkänt resultat från parallell drift.

### Etapp 1 · Utfall mot kriterierna

Se testmatris och avvikelser i början av dokumentet. Förlustskyddet jämförde övriga rader i sin helhet. Klientens bevarande av lokala formulär vid 409 återstår i etapp 3. Inga egna databasvyer tillkom. Autentiserad API-väg avser här direkt Supabase med användarens token. Återläsning avser endast syntetiska applikationsdata och en testfil.

### Vad som avvecklas när motsvarande skydd är verifierat

Ersätt cloudflare/github-content.mjs och Git-delarna i content-store.mjs, lokala Git-proxyn, flaskindex, deleted.json och separata Git-kvitton med databasens garantier. Ta bort publication.mjs, publication-release.mjs, dispatch, byggkö, claim/retire, statuspollning, lås vid oklart jobb, ombyggnad av innehåll, synkroniseringsskript och dubbla workflowmallar efter övergången. Behåll källkods-CI och separat koddeployment. Behåll Git-baserade tester som referens tills beteendet täcks av nya tester. Behåll Vite och platform-api under hela återgångsperioden.

## 9. Backup, import och återgång

1. Identifiera rätt privat produktionsdatabas och August-avgränsning. Dokumentera exporttid, schema, kodversion, teckenkodning, tidszon, nycklar och kända undantag. Kontrollera vilken historik som finns och om privata ändringar finns utanför databasen.
2. Ta konsistent skrivskyddad export inklusive inaktiva rader. Kopiera originalmedia separat. Försegla krypterad kopia i oberoende lagring med SHA-256-manifest och begränsad åtkomst. Återläs i tom isolerad miljö innan import. Den publika kontrollen och Git-kopian här är inga verifierade produktionsbackuper.
3. Prova import med käll-ID och fast ID-karta. Logga per objekt skapad, oförändrad, konflikt eller avvisad. Jämför kategorier, aktiva/dolda, metadata, priser, null/tomma värden, sektioner, positioner, datum, HTML, filer och länkar. Saknad rad får aldrig tolkas som raderingsorder. Ingen tyst standardisering mot Neat.
4. Efter framtida godkännande, pausa redaktionella skrivningar, gör slutexport och diff, verifiera kontakt och bokningsväg. Växla trafik först efter godkända läsprov. Behåll gamla miljön skrivskyddad och öppna nya CMS först efter kontroll.
5. Vid förlust, läcka, bokningsfel eller allvarligt driftfel, stoppa nya skrivningar, spara journal och ny snapshot, isolera berörd tjänst. Vid rent kodfel återställ kompatibel Worker. Vid innehållsfel återställ berörd revision som utkast och granska. Vid större fel växla till verifierad tidigare läsväg. Hantera eventuella nya bokningar utan dubbla utskick. Stäm av samtliga senare redigeringar innan någon gammal skrivväg öppnas. Återläs till separat mål, skriv aldrig över enda kopian.
6. Kör oberoende timbackup och ta en extra kopia före byte. Mät verklig tid till återställning och möjlig förlust i övning. Daglig backup ensam kan förlora upp till ett dygn. Besluta om tätare backup utifrån verksamhetens tolerans.

## 10. Beslutslogg och öppna frågor

- **Beslut 12 december 2026** – säkerhetskopiering och återställning i CMS ingår i roadmapen. Planering i etapp 3 och verifiering före produktionssättning är obligatoriska. R2 är förstahandsval. Slutligt lagringsval och retention återstår.
- **Nästa arbete** är D4, den lokala kedjan ändra, spara, läsa publikt, jämföra och återställa. Ingen driftsättning eller förändring av befintlig beta i detta beslut.
- **Före staging** besluta om kontoseparering och kostnadstak, redaktörer och publiceringsrätt, 60 sekunders synlighet, acceptabelt avbrott och tolererad dataförlust. Kontrollera faktisk trafik, kontokvoter, SMTP, domän och leveransmottagare.
- **Efter varje etapp** uppdatera detta dokument med datum, kod-SHA, dataversion utan hemligheter, miljö, testprotokoll, kostnadsutfall, kvarvarande risker, beslutsfattare och GO/NO-GO. Senaste beslut gäller tills ersatt. Produktion kräver eget uttryckligt godkännande.

### WRE-37 · 19 december 2026

Kod för granskning på `codex/wre-37-august-baseline` vid `328c632`, inklusive dokumentstädning `ebc6329`. GitHub main låg på `29e584c`. Inga ospårade filer. Lokalt med Node 24.24.0 passerade 151 tester, lint, statiskt bygge och Worker-bygget med astro.demo.config.mjs. Chrome på statiska exempeldata vid 390×844 och 1440×900 visade meny, kontakt och bokningsdialog utan horisontellt sidspill. Inga utskick eller driftändringar.

**NO-GO för produktion.** HomeInteractions använder previewOnly. Visa testläget före inmatning och gör svar synliga även på mobil (testbeskedet började vid y=901 på 844 px skärm). Verifiera riktig leverans separat före byte. Anton behöver bekräfta publik kontakt, mottagare för bordsbokning och om provningar ska använda kontaktadressen. Kontrollera även fullbokade provningar, där knappen nu styrs av datum och ord i rubriken. Nästa steg är drift- och backupinventering enligt WRE-38.
