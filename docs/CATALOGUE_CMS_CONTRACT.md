# Katalog och befintligt CMS – databasfri målbild

## Fastställt

Whiskey- och romkatalogen är produktens högst prioriterade funktion. August Bistro Static ska inte använda en databas, inte heller som övergångslösning. ”Befintligt CMS” betyder återanvändning av gränssnitt, fält och personalens arbetsflöde; den gamla backendlagringen ska ersättas.

## Genomfört i fas 3B

- `/dryck` byggs enbart från `astro/data/catalogue.json`; alla flaskor och publika detaljer finns i HTML. Sökning/filtrering körs lokalt. Produktdetaljer går att öppna utan JavaScript.
- `src/utils/bottleData.js` innehåller oförändrad fältmappning och gruppering som delas av den befintliga CMS-koden och den statiska katalogen. Flask-ID, namn, pris, ålder, procent, fat, rökighet, destilleri, serie, flaska, land, region, stil, importör, buteljering och fritext behålls. Administrativa revisioner/lagerantal finns kvar i CMS-mappningen men publiceras inte.
- Den första importen hämtades read-only från den publika källan. 160 whiskey och 22 rom importerades; en ginpost exkluderades precis som i nuvarande `/dryck`. Ingen gammal backend eller databas behövs för att bygga eller visa nya katalogen.
- `npm run import:catalogue -- --input /sökväg/till/lokal-export.json` är ett separat engångsverktyg för lokalt importerade data. Verktyget har ingen nätverksfunktion och körs inte automatiskt vid build. Använd därefter `npm run build:astro`.
- Importen behåller ID:n, tar endast med tillåtna publika fält och avvisar tomma listor, dubbletter och ogiltiga priser. Storleksändring över 20 procent kräver manuell granskning och flaggan `--allow-count-change`. Misslyckad import ersätter inte den senaste giltiga lokala JSON-filen.

## Lokalt CMS och återstående extern koppling

Befintlig flaskredigering är nu kopplad till Astro via en lokal JSON-/Git-tjänst: riktiga filskrivningar, lokala commits, historik, återställning och lokal Astro-publicering. Se [lokalt CMS](LOCAL_CMS.md). Extern autentisering, fjärr-Git och extern publicering är inte inkopplade.

Följande kontrakt används lokalt och ska behållas när tjänsten senare flyttas till autentiserade serverless-funktioner:

1. Läs privata JSON-filer till samma UI-format som `getBottles({ activeOnly: false, admin: true })` ger idag.
2. Spara en flaska per stabilt ID och bevara `saveBottle(item, category)` samt returformatet `{ id, revision }`. Revisionen ska bli en Git-baserad versionsidentifierare. Tillåt inte en gammal version att skriva över en ny.
3. Behåll skapande, redigering, synlighet och radering med kontroll av behörighet och validering server-side. En ändring får bara påverka vald flaska.
4. Generera en validerad publik projektion och bygg statisk HTML från filerna. Visa sparstatus separat från publiceringsstatus; misslyckad build ska behålla senaste fungerande version.
5. Testa redigera → Git-spara → bygga → synlig publik ändring helt isolerat, utan produktion, databas eller riktiga bokningsutskick.

GitHub-hemligheter ska ligga server-side. Kodrepot är publikt: dolda flaskor, lagerantal och administrativa uppgifter får därför inte läggas där. Användaren har uttryckligen skjutit upp valet av privat GitHub-utrymme tills produkten är färdig. Under tiden används endast ignorerad lokal Git-lagring utan remote; inga privata GitHub-repon skapas. Den publika snapshoten kan inte ersätta en fullständig säker import av privat CMS-innehåll.
