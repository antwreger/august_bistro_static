# Etapp 2A · Beslut vid kvalitetsgrinden den 12 december 2026

**GO för lokal testmigrering.** Verifierad konsistent databasexport och två separata återläsningar. Inga oförklarade avvikelser i den avgränsade migreringsbackupen. Ingen ändring av källsystem, behörigheter, driftsättning eller tidigare backuper.

## Manifest utan produktionsinnehåll

- Ögonblicksbild kl. 12.14.25 svensk tid. PostgreSQL 16.16, UTF-8. En skrivskyddad REPEATABLE READ-transaktion exporterade ögonblicksbilden. Källkontroller och pg_dump -Fc med samma snapshot, kort låsväntan och låg komprimering. En databas, en verksamhet, inga främmande tabeller eller stora PostgreSQL-objekt. Låg observerad belastning, ingen väntan på lås vid start.
- Ett lokalt arkiv migration.tar på 4 894 720 byte med 37 manifestposter och manifestet. SHA-256 `9c188839545d0a291a05107eb4ed45036c14f2e2892f1c68d82d13b74810b3a0`. Kontrollera med shasum -a 256 -c migration.sha256 i backupkatalogen. Fullständiga sökvägar, tabellhashar och innehåll hålls utanför Git.
- Databasschema, innehåll, rättigheter, rollbeskrivningar utan rollösenord, verifieringsfrågor, kontaktuppgifter från driftsatt frontend, 28 publika filer inklusive de två refererade provningsbilderna, två privata bilagor och ett arkiv med 25 backendfiler inklusive beroendelås. Webbfiler omfattar den driftsatta sidans egna referenser. Externa typsnittstjänster, övergivna filer utan referens hos webbhotellet, driftsecrets och en kopia av operativsystemet ingår inte. Detta är en migreringsbackup, inte en serveravbildning.
- Filer kan inte ingå i samma PostgreSQL-transaktion. Kontrollera mot ögonblicksbildens referenser. Båda redaktionella originalen hämtades två gånger med identiska byte. Startsida och JS verifierades på nytt. Privata bilagor jämfördes med serverns SHA-256 och databasens storlekar. Bilder avkodades för dimensionskontroll. Arkivet packades upp separat och alla 37 filstorlekar och SHA-256 verifierades. Databasdumpen i arkivet är byteidentisk med den återlästa.

## Återläsning

Två rena lokala PostgreSQL-instanser med nätverk avstängt, temporära datavolymer och inga produktionsanslutningar. Använd motsvarande roller utan inloggning i isolerat kluster, skapa databas via pg_restore -C --exit-on-error mot underhållsdatabasen. Återanvänd aldrig produktionslösenord. Verifieringsfrågorna i checks.sql.json körs med UTC och jämförs med expected.json. Återanvänd inte dumpens konton eller privata uppgifter i applikationsmålet.

| Kontroll | Källa | PG 16.16 | PG 17.12 |
|---|---:|---:|---:|
| Tabeller / rader | 15 / 223 | 15 / 223 | 15 / 223 |
| Kolumner, typ, nullbarhet och position | 123 | 123 | 123 |
| Constraints / giltiga främmande nycklar | 38 / 16 | 38 / 16 | 38 / 16 |
| Rader med svenska tecken | 127 | 127 | 127 |
| Tabeller med avvikande innehållshash | 0 | 0 | 0 |

Samtliga rader jämfördes i kanonisk JSONB-ordning med UTF-8 och SHA-256 per tabell inklusive specialtecken och ID. Produktionen hade 186 aktiva, 0 inaktiva, 163 whisky, 22 rom och 1 gin. ID-mängden överensstämde med tidigare kontroll. Tre kategorier, fyra redaktionella dokument. Kontaktmejlen i driftsatt sidfot skiljer sig från betan. Bevara den driftsatta uppgiften.

**Äldre public.bottles** har tre rader skapade och senast ändrade den 27 februari 2026. Inget ID och endast ett namn matchar den aktiva katalogen. Inga refererande FK eller vyer. Kodens 006-migrering anger utfasning. Driftsatta backendkällor använder items och tenant_content, ingen direkt läsning från äldre flasktabell hittades. Exakt historiskt ursprung och varför tabellen blev kvar kan inte utläsas. Den finns i båda återläsningarna och undantas från aktiv import. Namn används aldrig för koppling.

## Förvaring och gallring

På ägarens Mac under lokal Library/Application Support/AugustBistro, separat unik migration-2A-katalog utanför repo och synkmappar. FileVault på. Mappar 0700, filer 0600. Endast ägaren ska ha åtkomst. Arkivet är inte separat lösenordskrypterat. Full dump innehåller privat administrativ information. Kopiera aldrig arkiv eller loggar till Git, chatt, publika artefakter eller testpaket. För eventuell överföring krävs separat krypterad lagring och nyckelhantering. Skydda arkivet även vid framtida datorbyte.

Behåll detta provunderlag tills ny verifierad kopia ersatt det och återgångsbehovet upphört. Gör första gallringsprövning inom 30 dagar. Ta då bort onödiga arbetskopior och därefter endast bekräftat överflödiga arkiv enligt ägarens beslut. Inventera även lokala snapshots. Rör aldrig ordinarie backupkedjor som del av gallringen. Ny export och slutdiff krävs inför skarp övergång.
