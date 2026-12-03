# Lokalt CMS utan databas

CMS:et återanvänder flask-, matmeny- och öppettidsredigerarna och har ett kontaktformulär i samma stil. Lagring, historik och lokal publicering sker via JSON och lokal Git. Inga GitHub-konton, privata fjärrrepon eller betaltjänster behövs för att prova den.

## Starta

Från repositoryts rot, i två terminaler:

```sh
npm run dev:cms
npm run dev:astro
```

Öppna `http://127.0.0.1:4321/ab-admin-portal` och välj **Öppna lokal redigering**. CMS-API:et lyssnar endast på `127.0.0.1:8787`; Astro-utvecklingsservern skickar `/_cms` dit. Använd utvecklingsservern, inte en vanlig statisk filserver, när CMS testas. Om annan Astro-port används behöver motsvarande lokala origin anges med `CMS_ORIGIN` för CMS-servern.

## Arbetsflöde

- **Spara flaska:** sparar enbart `bottles/<uuid>.json` och skapar en commit i den separata lokala innehållshistoriken. Den publika katalogen ändras inte ännu.
- **Publicera lokalt:** tar en konsekvent version av de sparade filerna, filtrerar bort administrativa fält och dolda flaskor, validerar innehållet och kör en riktig Astro-build med separat cache/output. Först efter lyckad build ersätts den publika JSON-filen och `dist-astro/`. Ett misslyckande behåller den fungerande lokala versionen.
- **Historik:** historikknappen på en flaska visar aktuell och tidigare versioner. Välj **Jämför version** för att se vilka fält en återställning påverkar. Återställningen skapar en ny lokal commit och publiceras separat. Borttagningsversioner markeras och kan inte väljas som innehåll.
- **Borttagna flaskor:** öppna listan ovanför flaskhanteraren och välj **Återställ flaska**. Det senast sparade innehållet före borttagningen återkommer med samma ID, synlighet och lagerantal. En dold flaska förblir dold. Klicka därefter **Publicera lokalt** om ändringen ska publiceras. Om någon redan har återställt flaskan avvisas det gamla försöket utan att skriva över den.
- Skapande, redigering, synlighet och radering använder stabila ID:n. Versionsidentifieraren bygger på Git-innehållet. En gammal redigeringssession får inte skriva över en nyare version; formulärets data bevaras vid konflikt.

`Publicera lokalt` kan ändra `astro/data/catalogue.json` i kodrepots arbetskopia, men gör aldrig någon commit/push där. En senare kod-/innehållspush kräver separat instruktion. Ingen extern deployment görs.

## Matmeny, öppettider och kontakt

Välj **Matmeny**, **Öppettider** eller **Kontaktuppgifter** i sidomenyn. Befintliga sektioner/rätter, priser, tillval och ordning kan redigeras. Menyn sparas som ett versionskontrollerat dokument med stabila sektions-/rätt-ID:n; öppettider och kontakt sparas var för sig. Alla sparningar kräver den version som lästes in. En gammal flik avvisas vid konflikt och behåller formulärvärdena; ladda om först efter att osparad text har tagits om hand.

**Historik** återställer ett dokument som en ny lokal version. **Publicera lokalt** bygger hela sidan från samma Git-version: katalog, meny, öppettider och kontakt. Kontaktuppgifter uppdaterar även startsidans Restaurant-schema. Ett bygg-/valideringsfel eller ett hanterat fel vid filbytet återställer tidigare publika filer och HTML. Oväntad minskning med mer än 20 procent av antalet maträtter eller flaskor stoppar publicering. Rensa inte hela menyn; större planerade borttagningar kräver separat genomgång av skyddet.

Första starten av den uppdaterade servern lägger till `content/menu.json`, `content/hours.json` och `content/contact.json` i det befintliga privata innehållsrepot, utan att ersätta flaskorna. Kopiorna utgår från redan lokala publika uppgifter. Kontaktvärdena är samma som tidigare visades på sidan; detta är ingen ny kontroll mot livesidan. Aktuellt och provningar redigeras enligt avsnittet nedan.

En lokal publicering uppdaterar `astro/data/catalogue.json`, `menu.json`, `home.json`, `contact.json` och `dist-astro/`. Den committar/pushar aldrig kodrepot och gör ingen deployment. Vanlig `build:astro` bygger endast senast publicerade JSON-filer; opublicerade privata utkast läses inte.

## Aktuellt, provningar och lokala bilder

Välj **Aktuellt** eller **Provningar** i sidomenyn. Befintliga riktextredigerare, förhandsvisningar och formulär återanvänds. **Spara** och **Ta bort** skapar en ny lokal version av respektive innehållslista i `content/news.json` eller `content/tastings.json`. Befintliga URL-ID:n bevaras; nya poster får ett stabilt UUID som behålls vid försök efter ett sparfel. Samtidiga ändringar skyddas med dokumentets revision: en gammal flik måste laddas om efter att osparad text har tagits om hand. Formuläret behålls vid ett misslyckande.

**Historik** återställer hela listan, inklusive borttagna poster, till vald version som en ny commit. Detta kan återställa flera poster samtidigt; det är inte individuell sammanslagning av redigeringar. Publicera separat. Större oväntade listminskningar stoppas; en enstaka radering tillåts även i små listor. Tomma listor har ett förrenderat tomläge.

Aktuellt laddar upp infogade bilder via verktygsfältet, inklistring eller drag/släpp. Provningar har befintligt fält för omslagsbild. Webbläsarens befintliga bildoptimering återanvänds. API:et accepterar PNG/JPEG/WebP med matchande filsignatur och högst 1 MB, inte SVG/HTML. Ingen serveromkodning eller extern bildtjänst används. Bilder lagras med SHA-256-namn i privat `media/` och versionshanteras. Utkastbilder kräver lokal session och visas via `/_cms/media/`; externa/data-URL-bilder måste först laddas upp lokalt. Radering av en post raderar inte den privata bildhistoriken.

Vid **Publicera lokalt** valideras referenser och den nya webbversionen byggs med aktuella inlägg, provningar och endast deras refererade bilder. Publika adresser är `/images/cms/<hash>.<format>`. HTML, metadata och bilder fungerar sedan utan CMS/API/JavaScript. Föregående JSON, bildkatalog och HTML återställs vid hanterade publiceringsfel. Vanlig `build:astro` använder bara senast publicerade JSON/bilder. Säkerhetskopiera hela privata katalogen inklusive `media/` och `.git`. Utkastbilder som aldrig används kan ligga kvar privat; automatisk gallring har inte införts.

Bokningar är fortsatt testläge. Fullbokad-markeringar och passerade datum ändras inte automatiskt. De fem märkta lorem ipsum-artiklarna finns kvar tills de uttryckligen ersätts/raderas. Inga exempelposter från testsviten skrivs till riktiga innehållsfiler.

## Privata filer

Standardlagring är `.local-cms/`, som ignoreras av kodrepots Git och blockeras av utvecklingsservern. Den har ett eget lokalt Git-repo utan remote. Flytta eller säkerhetskopiera hela katalogen separat för att bevara dess innehåll och historik; den följer inte med en vanlig klon av kodrepot.

Vid första starten kopieras endast den redan publika katalogen. Verkliga lagerantal och dolda flaskor har inte importerats och hittas inte på. Nya värden som du matar in här finns bara lokalt. Privat innehåll får inte pushas till det publika kodrepot.

Efter en avbruten operation som lämnar obekräftade flaskfiler vägrar servern starta tills filerna har granskats/återställts i den lokala innehållshistoriken. Detta förhindrar att en halvfärdig ändring behandlas som sparad.

## Säkerhetskopiering och återställning

Kodrepot innehåller inte det privata innehållet. Ta därför en separat kopia av **hela innehållskatalogen inklusive `.git`**, inte bara flaskfilerna. Stoppa CMS-servern och Astro med Ctrl+C i deras terminaler och vänta tills eventuell publicering är klar innan kopieringen. Följande macOS/Linux-exempel utgår från repositoryroten och standardlagringen `.local-cms`:

```sh
CMS_BACKUP_DIR="$HOME/AugustCMS-backup-$(date +%Y%m%d-%H%M%S)"
(umask 077; mkdir "$CMS_BACKUP_DIR" && cp -R .local-cms "$CMS_BACKUP_DIR/content")
git -C "$CMS_BACKUP_DIR/content" fsck --full
git -C .local-cms rev-parse HEAD
git -C "$CMS_BACKUP_DIR/content" rev-parse HEAD
git -C "$CMS_BACKUP_DIR/content" status --porcelain -- bottles content
```

Kontrollera att Git-kontrollen lyckas, att båda commit-ID:n är lika och att sista kommandot inte visar osparade innehållsfiler. Om `CMS_DATA_DIR` används ska den katalogen kopieras i stället. Säkerhetskopian kan innehålla lagerantal och dolda flaskor: håll den utanför det publika kodrepot och förvara en kopia på en separat, åtkomstskyddad eller krypterad lagringsenhet. En kopia på samma disk skyddar inte mot diskhaveri. Inga automatiska säkerhetskopior har konfigurerats.

Återställ i en **ny katalog** och behåll det tidigare innehållet orört. Stoppa servrarna först. Ange sökvägen till den valda säkerhetskopian:

```sh
CMS_BACKUP_DIR="/absolut/sokvag/till/AugustCMS-backup-datum"
CMS_RESTORE_DIR="$HOME/AugustCMS-restored-$(date +%Y%m%d-%H%M%S)"
(umask 077; mkdir "$CMS_RESTORE_DIR" && cp -R "$CMS_BACKUP_DIR/content/." "$CMS_RESTORE_DIR/")
git -C "$CMS_RESTORE_DIR" fsck --full
git -C "$CMS_RESTORE_DIR" status --porcelain -- bottles content
rm -f "$CMS_RESTORE_DIR/publication.json"
CMS_DATA_DIR="$CMS_RESTORE_DIR" npm run dev:cms
```

Fortsätt endast om Git-kontrollen lyckas och innehållsfilerna är rena. Borttagningen ovan gäller enbart publiceringsmarkören i den **nya kopian**, så att CMS:et kräver ny publicering; den återställer inte en gammal byggd webbplats. Starta Astro i en annan terminal, öppna CMS:et, kontrollera flaskor och historik och välj **Publicera lokalt**. Behåll `CMS_DATA_DIR` inställt vid följande starter om den återställda katalogen ska användas. Originalkatalogen finns kvar för felsökning. Återgång till en enskild flaskversion görs via CMS-historiken, följt av separat publicering.

Återställningsförfarandet testas med en isolerad kopia: originalet tas bort, innehållsrepo öppnas från kopian och både aktuell data och en borttagen flaska återställs. Det innebär inte att en faktisk extern säkerhetskopia av dina lokala uppgifter redan har skapats.

## Avgränsning

Sessionen avser datorns lokala redigerare och har HttpOnly-cookie, CSRF-/origin-kontroll samt server-side-validering. Detta är inte extern personalautentisering. Servern ska inte exponeras eller portvidarebefordras. En separat Cloudflare-anpassning med privat Git-lagring är nu implementerad och testad lokalt på användarens begäran; aktivering och kvarvarande credentials beskrivs i [CLOUDFLARE_BETA.md](CLOUDFLARE_BETA.md). Den lokala tjänsten och dess Git förblir separata och fungerar som tidigare.

Den gamla backendkoden finns kvar som referens för Vite-appen men används inte av detta Astro-CMS. Bokningsbackend har inte migrerats; extern autentisering/publicering återstår. Inga databaser används i det nya lokala flödet.
