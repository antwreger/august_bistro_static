# August Bistro

> **Detta är den enda versionen av August Bistro (sedan 15 december 2026).** Supabase-versionen ligger på `main` i `antwreger/august_bistro_static` och lokalt i `~/Documents/august-bistro/site`. Demon körs på august-bistro-demo.antwreger.workers.dev. Den äldre Cloudflare-betan med Git-baserat CMS (`august_bistro_beta_content`, august-bistro-beta.antwreger.workers.dev) används inte längre: gör inga ändringar där. augustbistro.se kör den äldre Vite-sajten (repot `August-2.0`) tills bytet görs. Läs [CLAUDE.md](CLAUDE.md) och [styrdokumentet](docs/SUPABASE_MIGRATION.md) före arbete. Där de skiljer sig från beskrivningen av betans Git-flöde nedan gäller de.

Läs [README.md](README.md) för startkommandon och filkarta. Läs [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) vid arbete med leverans eller miljöer och [docs/CLOUDFLARE_BETA.md](docs/CLOUDFLARE_BETA.md) vid arbete med publicering eller återställning.

## Aktiv kod och data

- Publika sidor förrenderas i Astro. React hanterar interaktion och CMS. Bevara befintlig design, URL:er och tillgänglighet. Förrenderad meny och katalog ska fungera utan JavaScript och externa API:er.
- `astro/data/` är exempeldata för kodbygget. `.local-cms/` är lokal privat Git-lagring. Betan använder det separata privata betainnehållsrepot. Kontrollera vilken källa en ändring gäller innan du börjar.
- Bevara en fil och ett stabilt ID per flaska. Behåll revisionskontroll, privat index, historik och separata åtgärder för spara och publicera. En ändring eller återställning av en flaska får bara påverka den flaskan och nödvändiga indexposter. Lagerantal, dolda flaskor och revisionsdata hör hemma på den privata sidan.
- `platform-api/` och de äldre Vite-rutterna används vid underhåll av nuvarande produktion. Delade komponenter i `src/` kan användas av båda sajterna.

## Arbetsregler

- All webbplatskod, frontend och design underhålls på `main`, som är den enda kodbranchen. En push till `main` driftsätter ingenting automatiskt. Skapa inga separata design-, test- eller releasebrancher utan uttrycklig instruktion. CMS-innehåll lagras separat i det privata innehållsrepot; byt inte dess aktiva datakälla som en del av en kodändring.
- Håll ändringen liten och använd befintliga lösningar. Nya beroenden, tjänster och lager kräver praktisk nytta.
- Låt beta vara åtkomstskyddad och oindexerbar. Verifiera den genererade webbplatsen före deployment. Håll riktiga bokningsutskick och personuppgifter borta från testmiljön och Git. Lägg hemligheter i tjänsternas secret storage.
- Ändra produktion, DNS, originalrepo, driftkonfiguration eller kunddata bara efter uttryckligt godkännande. Skapa commits, pusha eller publicera efter uttrycklig instruktion.
- Kör relevanta kontroller från repots rot. Använd `npm test` och `npm run build` vid ändringar i katalog, bygg eller CMS. Använd isolerade data i tester. Verifiera berörda användarflöden vid förändringar i gränssnittet.
- Uppdatera projektstatus kort när leveransläge, datakälla eller driftbeslut ändras. Avsluta när den beställda uppgiften är verifierad.
