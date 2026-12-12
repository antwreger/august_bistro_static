# August Bistro · Lokal provmiljö för etapp 1 och 2

Den här katalogen tillhör kodbasen august_bistro_static vid 341abdb. Inga produktionsdata, hemligheter eller driftsättningssteg ingår. Kör endast i en isolerad, olänkad projektkopia med en egen lokal Docker-motor och tomma volymer. Använd inga fjärranslutningar, befintliga projekt eller miljövariabler för databasåtkomst. Reservera portarna 58421 och 58422 för localhost. Kontrollera brandvägg och portbindningar innan några testidentiteter skapas.

## Reproduktion

Testat på macOS arm64 med Supabase CLI 3.6.0, Docker, Node 24.24.0 och inbyggda Node-moduler. Inga npm-paket behövs för databasproven. Kör från roten ovanför supabase. CLI skapar lokala nycklar vid uppstart. Dela inte CLI-utskrifter.

```sh
supabase start -x realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
node supabase/tests/stage1.mjs
supabase stop --project-id august-bistro-stage1
```

Testet kräver en ny tom lokal instans per körning och avbryter på återanvänd testdata. För ett andra prov, använd en ny isolerad Docker-miljö eller kassera enbart detta projekts verifierat syntetiska testvolymer. Stoppkommandot ovan behåller volymerna. Starta aldrig skriptet mot en delad databas. Det skapar tillfälliga testvillkor och en egen databas med slumpnamn för återläsning. Den tillfälliga databasen tas bort efter provet. Testet hanterar enbart lokala nycklar från CLI i minnet.

## Modell och anrop

- Lokal Auth med stängd registrering, TOTP och aktiva redaktörer i august.editors. Redaktörsbehörighet kommer aldrig från användarens egen profil. Testet skapar tre syntetiska identiteter och ett privat bildobjekt med lokal testadministration.
- august.categories definieras administrativt. august.drafts har ett stabilt ID per flaska, artikel eller provning och en dokumentrad per meny, kontakt och öppettider. Kategori-FK och validering kontrolleras av databasen. Revision är per objekt. En kort transaktion låser august.state under sparning eller publicering.
- august_review ger hela redigeringsunderlaget inklusive ändringsnummer, markerade ändringar och kategorier. august_history tar p_kind och p_id. august_receipt tar p_op och avgränsas till aktuell användare. Dessa RPC-anrop kräver aktiv redaktör och AAL2.
- august_change tar unikt p_op, p_action och p_expected. För save sätt p_kind, p_id och hela p_body för ett enda objekt. Ange version 0 för en ny rad. delete markerar borttagning. restore tar även p_restore, numret på en tidigare version av samma objekt. En återställning skapar alltid ett nytt utkast.
- publish tar den granskade globala draft-versionen som p_expected. Om flaskor försvinner krävs p_removed med exakt deras sorterade ID. En tom tidigare aktiv lista avvisas. Den publika läsytan är public.august_published. Raderna innehåller endast kind, id och godkända publika fält i body. Gin bevaras privat.
- Vid HTTP 409 måste redaktören läsa om och jämföra. Vid tappat svar kan kvittot läsas eller samma begäran upprepas med identiskt operations-ID. Webbgränssnittet är ännu inte kopplat till dessa anrop.
- Endast de uttryckliga typkontrakten i SQL och testerna stöds. Granska okända importfält utan att kasta dem. Bilder hålls privata tills publicerad referens finns. Inga direktuppladdningar för redaktörer. Riktiga bildflöden, riktextkonvertering, Auth-inbjudningar och cache hör till senare steg.

## Kontroll av återläsning

Testet dumpar de åtta applikationstabellerna och återläser dem i en separat tom databas med endast syntetiska ID som referenser för auth.users. Radantal och SHA-256 jämförs över samtliga kolumner. Ett syntetiskt bildobjekt återläses till en separat privat bucket och kontrolleras byte för byte. Detta är inte en återläsning av Auth, samtliga databastjänster eller produktionsmaterial. Se [protokoll 2B](../docs/ETAPP_2B.md) för import i separat tom instans och anrop till august_loss_review vid större bortfall.
