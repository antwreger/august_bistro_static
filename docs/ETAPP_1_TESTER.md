# August Bistro · Testprotokoll 12 december 2026

### Etapp 1 · Genomförande och kritisk granskning

**Lokalt godkänd 12 december 2026. NO-GO för etapp 2 tills fullständig migreringsbackup är verifierad.** Inget arbete i befintlig beta, produktion eller Neat. Ingen produktionsinloggning i etapp 1. Inga ändrade abonnemang. Koden ligger i den isolerade kopian av 341abdb och i leveranspaketet. Ingen commit eller push.

**Vad som kördes.** Supabase CLI 3.6.0, PostgreSQL 17.12, Auth v2.199.0, PostgREST v16.7, Storage v1.106.5 och Node 24.24.0. Docker saknades. Lokala verktyg för Colima, Lima och Docker hämtades och verifierades mot Homebrews SHA-256. En separat lokal VM skapades med endast supabase-katalogen monterad. Vid första start band automatisk portvidarebefordran på alla gränssnitt. Den instansen stoppades och kasserades före kontoskapande och testdata. Slutproven använde endast 127.0.0.1 på portarna 58421 och 58422. Testvolymer kasserade, VM stoppad och portarna stängda efteråt. VM-konfiguration och lokala verktyg finns kvar för fortsatt arbete.

**Leverans.** supabase/config.jsonc, supabase/migrations/20261212000100_august.sql, supabase/tests/stage1.mjs, supabase/README.md och docs/ETAPP_1_TESTER.md. Inga produktionsdata ingår. Alla tre Auth-konton och alla 186 flaskor genererades lokalt per körning. De syntetiska kategorierna fördelades 163/22/1. Första publicering gav 185 synliga flaskor. Gin behölls i arbetsdata. Resultatet visar beteendet med testdata och säger inget om en faktiskt genomförd import.

| Provområde | Verifierat resultat |
|---|---|
| Upprepbarhet | Två nystarter från tomma volymer gav vardera 39/39 kontroller. Identiska provutfall. Separat stopp vid oväntad databasvariabel och redan använd testdatabas. Projektets npm test gav 143/143 utan överhopp. |
| Auth och behörigheter | Riktig lösenordsinloggning och TOTP. Anonym, enbart lösenord, ogiltig token, obehörig användare med egen redaktörsflagga, spärrad redaktör och utloggad session nekades. Självregistrering spärrad. |
| Databas | RLS verifierad på sju tabeller samt storage.objects. Privata tabeller i eget schema utan klientgrants. Publik läsning gäller endast den filtrerade kopian. Skrivning via fyra avgränsade RPC-ingångar varav endast august_change ändrar data. |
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

### Obligatorisk kontroll före etapp 2

- [ ] Planera en separat, avgränsad backupinsats. Fastställ behörig operatör, skyddad lagringsplats, återläsningsmiljö och åtkomst till filoriginal. Ingen administrativ produktionsanslutning i testkoden.
- [ ] Säkerställ konsistent, fullständig backup av Augusts schema, data och beroenden, inklusive public.bottles, originalfiler och bilder. Dokumentera tidpunkt, avgränsning, roller och SHA-256-manifest. Skydda hemligheter och eventuella andra verksamheters data.
- [ ] Återläs i isolerad miljö. Kontrollera ID, alla metadatafält, aktiva och dolda, kategorier, relationer, dokument, mediereferenser och filhashar. Stäm av mot de 186 verifierade ID:na och redovisa alla senare förändringar. Utred de tre äldre raderna separat.
- [ ] Dokumentera återläsningstid, avvikelser och godkännande. Bevara befintlig timbackup, övervakning och återställning tills ersättning testats. Först därefter nytt GO/NO-GO.

## Körningslogg

Båda slutkörningarna gav identiska resultatrader. Nedan återges dem en gång.

~~~text
PASS 1 local Unix socket and unlinked project only
PASS 2 local API, database port, container label and migration
PASS 3 empty disposable test database
PASS 4 self-registration disabled
PASS 5 real password login and TOTP for two editors
PASS 6 anonymous cannot view drafts, mutate, publish, inspect receipts or history
PASS 7 AAL1 cannot view drafts, mutate, publish, inspect receipts or history
PASS 8 non-editor with editor metadata cannot view drafts, mutate, publish, inspect receipts or history
PASS 9 invalid token denied
PASS 10 RLS on six private tables, projection and storage, restricted RPC owner
PASS 11 anon has no private SQL privileges or writer role
PASS 12 authenticated has no private SQL privileges or writer role
PASS 13 private schema unavailable and direct projection writes denied via HTTP
PASS 14 private Storage blocks direct downloads and uploads including editors
PASS 15 186 synthetic bottles saved without public exposure
PASS 16 17 invalid changes rejected without revision changes
PASS 17 atomic public projection excludes gin, stock, internal fields
PASS 18 all five editorial content types round-trip
PASS 19 lost response safe, receipt bound to user and exact payload
PASS 20 edit affects one draft only and leaves public HTML input unchanged
PASS 21 individual soft delete leaves all other rows intact
PASS 22 restore to original content creates new revision and rejects ABA
PASS 23 append-only revisions include removal and restoration
PASS 24 same revision race has one winner
PASS 25 concurrent edits of distinct IDs both succeed
PASS 26 stale publication rejected
PASS 27 publication requires exact IDs for removed bottles
PASS 28 duplicate publication returns one receipt and hides inactive bottle
PASS 29 failure on second write rolls back public rows, receipts and dirty flags
PASS 30 concurrent reader sees only old version until commit
PASS 31 same operation can retry after rollback
PASS 32 racing save is never accidentally published
PASS 33 disabled editor blocked with existing signed token
PASS 34 guard blocks an empty catalogue after 186 individual deactivations, even with exact confirmation
PASS 35 logout prevents refresh
PASS 36 logged-out access token cannot read or write
PASS 37 pg_dump to isolated database restores row counts and SHA-256 for all seven app tables
PASS 38 synthetic private object matches original bytes
PASS 39 file restored in separate private bucket
TOTAL 39
~~~

## Befintlig testsamling

~~~text
ℹ tests 143
ℹ suites 0
ℹ pass 143
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5076.33575
~~~

## SHA-256 för testad kod och konfiguration

- `supabase/config.jsonc` · `8cadc613ed78be871bc8ee370e5996b5205fa4b9ddb5ede5a6cc04ab841aabea`
- `supabase/migrations/20261212000100_august.sql` · `875bca08f1a89c2e581e124412158018127383946aabe2ac8b6ae229b240b74b`
- `supabase/tests/stage1.mjs` · `62bc3554a3d5760c422c640ea502951526a8a58dcac554011cf0d5a4b44c2f68`
