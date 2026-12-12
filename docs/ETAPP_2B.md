# August Bistro · Etapp 2B · Lokal datamigrering

**12 december 2026. GO för etapp 3 i isolerad utveckling.** Endast lokal testmigrering efter godkänd [kvalitetsgrind 2A](ETAPP_2A.md). Ingen driftväxling. Källan är en offlineåterläsning av PostgreSQL 16-exporten i PostgreSQL 17. Ingen API- eller SSH-anslutning till produktion i 2B. Ingen betadata används som importkälla.

## Datamappning och utfallet av fältkontrollerna

| Källa | Mål och verifiering |
|---|---|
| tenants | En aktiv verksamhet kontrolleras. id, slug, name, created_at och active bevaras i privata august.import_origin. Ingen ny flerföretagsmodell. |
| categories | Tre oförändrade id, slug, name och sort_order i august.categories. tenant_id, created_at och updated_at bevaras i ursprungsinformationen per ID. Kategori-ID på varje flaska kontrolleras mot FK. |
| items | Exakt ett utkast med kind=bottle per id. category_id, name, description, price_text, sort_order, is_active och hela metadata-objektet bevaras inklusive null, tom sträng och saknade fält. tenant_id, created_at och updated_at lagras privat per ID. Alla rader rekonstrueras och jämförs fältvis. |
| items.metadata | namn, destilleri, pris, procent, alder, fat, land, region, stil, rokighet, fritext, importor och buteljerare finns på 186 rader. serie, flaska, buteljerad och lagerantal finns på 185. Ingen komplettering eller enhetskonvertering. Lagerantal utelämnas explicit från publik kopia. |
| tenant_content | Fyra nycklar kontrolleras exakt. Ursprungligt tenant_id och tidsstämplar för varje key sparas privat. value rekonstrueras för jämförelse. Inga separata opublicerade versioner identifierades i dessa dokument. Första importen ger revision 1 och samma arbets- och publiceringsnummer. |
| menu | 4 sektioner och 16 rätter, 5/4/4/3. title, items, name, price och ingredients oförändrade. Ett befintligt addons-fält med ett tillägg bevaras som lista. Ordning bibehålls. Saknade ID tilldelas UUIDv5 med verksamhetens ID som namnrymd och ursprunglig sektions- och rättposition som nyckel. Den permanenta kartan finns i import_origin.menu_map. Använd aldrig nya positioner som identitet vid synk. |
| hours | 9 rader inklusive 6 avvikelser i ursprunglig ordning. Kontroll att line1–line3 och extraLines bildar exakt lines. Redigera lines och lagra ursprungliga alias privat. |
| news och tastings | 0 nyheter, 2 provningar. Källans numeriska ID återges som samma siffror i URL och textnyckel. Ursprunglig typ och plats lagras privat. sort_order visar ursprunglig listposition. date, time, price, spots, title, excerpt, details och eventuell content bevaras. Befintliga understrykningar och strikt begränsad mailto-länk godtas. Inga länkar skrivs om i riktexten. Tom nyhetslista motsvarar noll nyhetsrader. |
| thumbnail | Båda originalen laddas upp privat under SHA-256.webp. Ursprunglig URL bevaras per post i ursprungsinformationen. Samma byte verifieras som administratör och anonym besökare när publicerade. Åtkomst styrs av referens i publicerad nyhet eller provning. Framtida HTML ska bygga bildadressen från objektnamnet. |
| Kontakt | Ingen kontaktpost i databasens fyra dokument. street, postalCode, city, telephone, phoneDisplay och email kontrollerades i driftsatt frontend. Sparas i contact. Sidfotens e-postadress skiljer sig från betan och en mailto-länk i en provning. Båda produktionsvärden bevaras. Bekräfta önskad adress innan extern lansering. |
| Äldre och utanför webbplatsen | Äldre bottles med 3 poster samt tomma hours, menu_sections, menu_items, news och tastings ingår i backupen. Ingen sammanfogning. admin_auth, admins, platform_chat_channels, platform_chat_messages, platform_chat_attachments och privata filer är undantagna i sin helhet. Inga befintliga konton, autentiseringsuppgifter eller meddelanden förs över. Designresurser behålls i koden, publika källfiler finns i backupen. |

**Resultat.** 186/186 unika flask-ID matchade med fullständiga fält och metadata. 183 unika namn varav tre namn förekom två gånger. 163 whisky, 22 rom och 1 gin bevarades aktiva. Den publika projektionen följer webbplatsens avsedda avgränsning med 185 synliga flaskor. Gin är fortsatt aktiv privat. Detta skiljer sig avsiktligt från det äldre API:et, som även lämnade ut gin, interna fält och lagerfält. Sammanlagt 191 arbetsrader med 191 första revisioner och 190 publika rader. Inga oförklarade avvikelser eller konstaterade informationsförluster i migrerat innehåll.

## Säkerhetsmodell och minskningsskydd

Importören är ett separat lokalt underhållsverktyg utan CMS-endpoint. Den använder lokal databasadministration, gör ingen ändring av roller eller RLS och skapar inga användare. Ett reserverat UUID i historiken identifierar importen. Privata källfält och ID-kartor har RLS utan policy för redaktörer och besökare. Samma innehållsvalidering och projektionsfunktion används av import och publicering. Inga produktionsdata ligger i testkoden.

1. Vid varje publicering krävs exakt granskad arbetsrevision och sorterade ID för alla flaskor som försvinner från publik vy. En vanlig enskild redigering utan bortfall behöver ingen extra bekräftelse.
2. Jämför varje tidigare publicerad flaskas ID och kategori med arbetsversionen. Nya flaskor kan inte dölja förluster. Kategoribyten räknas som bortfall från ursprunglig kategori.
3. Extra bekräftelse krävs för minst sex bortfall totalt, minst tre och samtidigt minst 20 procent av en kategori, eller en helt försvunnen kategori. Sex följer det tidigare övervakningsskriptets gräns. Procentregeln är ett föreslaget skydd för mindre kategorier. Ompröva efter redaktionella tester. Reglerna avser en publicering i taget.
4. Vid HTTP 409 review_category_losses hämtar CMS august_loss_review. Visa tidigare antal och berörda flaskor per kategori. Först efter mänsklig granskning skickas confirmation som p_confirm med samma underlag. Bekräfta aldrig automatiskt. Vid ändrat underlag krävs ny granskning. En helt tömd tidigare aktiv katalog förblir spärrad.
5. Detta är skydd mot misstag. En behörig redaktör kan bekräfta ett legitimt stort bortfall. Flera små publiceringar kan tillsammans passera tröskeln. Oberoende övervakning över tid och återställning behöver finnas kvar.

## Reproduktion utan produktionsåtkomst

Använd endast ägarens skyddade arkiv i dess ursprungliga lokala katalog med migration.sha256. Jämför hash med ett separat betrott manifest före körning. Verktyget för återläsning använder SQL från en verifierad backup. Använd aldrig ett okänt arkiv. Förutsättningar är Python 3.9 eller senare, Node 24, Supabase CLI 3.6, lokal Unix-socket för Docker och redan hämtade postgres:16-bookworm och postgres:17-bookworm. Återläsningarna använder isolerade containrar utan nät och med temporära datadiskar. Kör i ren olänkad projektkopia. Ingen åtkomst till organisatoriska Supabase-projekt behövs.

1. Kör syntetiska tester enligt [Supabase-instruktionen](../supabase/README.md) i en separat tom lokal instans. Kassera endast dess testvolymer efter kontroll. För importprovet krävs en ny tom lokal instans med båda SQL-migreringarna. Begränsa API och databas till loopback innan data hanteras. Kontrollera portbindningar. Låt inte CLI-nycklar hamna i loggar eller terminalutskrifter som delas.
2. Ange lokalt ARKIV som absolut sökväg till migration.tar och HASH som separat verifierad SHA-256 enligt 2A. Från reporoten körs följande. För det normala flödet kan test-interrupt utelämnas.

~~~sh
python3 scripts/august_restore.py "$ARKIV" --major 16 --sha256 "$HASH"
python3 scripts/august_restore.py "$ARKIV" --major 17 --sha256 "$HASH"
python3 scripts/august_import.py "$ARKIV" --mode dry-run
python3 scripts/august_import.py "$ARKIV" --mode test-interrupt
python3 scripts/august_import.py "$ARKIV" --mode apply
python3 scripts/august_import.py "$ARKIV" --mode apply
python3 scripts/august_import.py "$ARKIV" --mode verify
node supabase/tests/migrated.mjs "$ARKIV"
~~~

3. Dry run kontrollerar arkiv, källhashar, schema, datatyper, mål och redaktionella fält utan beständiga ändringar. Bilder verifieras lokalt. Under apply laddas bilder upp före SQL-transaktionen och verifieras på nytt. Endast innehållsadresserade, verifierade objekt återanvänds. Avbrott kan lämna privata objekt som inte är publicerade. test-interrupt gör avsiktlig rollback före commit. Vid oväntat avbrott, kör verifiering och samma import mot samma underlag. Importen ersätter aldrig en annan version eller redigerad databas.
4. Kontrollera alla MATCH-resultat. NO-OP betyder att målet var identiskt. STOP innebär avbryt och utred lokalt. Radera inte målposter för att komma förbi en kontroll. migrated.mjs skapar endast syntetiska testkonton i en verifierad lokal kopia, ändrar testkopian, återställer innehållet och behåller den nya historiken. Efter detta förväntas verktyget neka ny initialimport.
5. Stoppa och kassera endast dedikerade lokala provcontainrar och deras data efter verifieringen. Bevara originalarkiv, manifest, kontrollprotokoll och den permanenta mappningen. Kontaktunderlaget och ursprungliga menypositioner hör till just denna snapshot. En senare slutexport behöver ny fältkontroll och separat avstämning av ändringar, inte omkörning över nyare innehåll.

## Testprotokoll och avgränsning

45/45 syntetiska kontroller inklusive de tidigare 39, 16/16 kontroller mot lokalt migrerade data och 143/143 befintliga npm-tester godkända. Astro byggde 21 sidor från kodrepots exempeldata. Både syntetiska och migrerade prov kördes på nytt från tomma instanser.

Kontrollerat avbrott före commit lämnade tomma applikationstabeller och privata bilder. Omtag lyckades. Upprepad identisk import gav NO-OP. Redigerat utkast och senare återställd rad med ny historik skyddades mot överskrivning. I ett annat prov nekades import till ett redan använt mål. Ett framtvingat fel mitt i publicering av flaska och öppettider lämnade föregående publika version hel. Omtag och återställning återskapade ursprungligt innehåll med ny historik.

Databasens privata ursprungsrad jämfördes med källan. ID-kartan id-map.json med 20 menyidentiteter och två provningar med bildreferenser sparades med separat kontrollsumma bredvid originalarkivet. Testvolymerna har kasserats. Verktyget hanterar en verifierad initialimport. En slutlig förändringssynk är ett separat framtida arbete.

Privata bilder, publicerade bilder och återkallad referens testades med Storage API. CMS, Worker, webbläsarcache och signerade URL:er behöver egna tester. Mer varierad riktext, andra bildformat och eventuella nya källfält måste granskas före senare import. Produktionsnyheter saknades och testades syntetiskt. Bekräftelsedialog för stora minskningar återstår för CMS-etappen.

### Slutliga körningar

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
PASS 10 RLS on seven private tables, projection and storage, restricted RPC owner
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
PASS 34 six losses require exact extra confirmation
PASS 35 legitimate confirmed reduction succeeds
PASS 36 category move over 20 percent detected with unchanged total
PASS 37 stale loss review rejected after correction
PASS 38 published image readable with anonymous token
PASS 39 withdrawn image no longer accessible via storage
PASS 40 guard blocks an empty catalogue after 186 individual deactivations, even with exact confirmation
PASS 41 logout prevents refresh
PASS 42 logged-out access token cannot read or write
PASS 43 pg_dump to isolated database restores row counts and SHA-256 for all eight app tables
PASS 44 synthetic private object matches original bytes
PASS 45 file restored in separate private bucket
TOTAL 45
PASS 1 local Unix socket and unlinked project only
PASS 2 local API, database port, container label and migration
PASS 3 verified local import required before testing
PASS 4 no production identities or operations imported
PASS 5 anonymous, non-editor or low assurance access denied
PASS 6 anonymous, non-editor or low assurance access denied
PASS 7 anonymous, non-editor or low assurance access denied
PASS 8 no client read/write access to import provenance
PASS 9 edit leaves all unrelated records and entire public projection intact
PASS 10 repeat import refuses newer draft and preserves every row
PASS 11 optimistic conflict after migrated edit
PASS 12 atomic rollback on second object with migrated data
PASS 13 successful atomic retry without private data
PASS 14 exact restoration of all original bodies and public rows
PASS 15 three immutable revisions from import to restore
PASS 16 import cannot erase newer history after content returns to original
TOTAL 16
~~~
