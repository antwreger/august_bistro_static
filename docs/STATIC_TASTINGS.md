# Statiska dryckesprovningar

`/dryckesprovningar` och `/tasting/<id>` genereras av Astro från `astro/data/tastings.json`. Fyra kort per sida; ytterligare sidor får `/dryckesprovningar/sida/<nummer>`. Sidindelning, innehåll och bilder fungerar utan JavaScript. Bokningsdialog och mobilmeny använder den befintliga interaktiva ön.

Livesidans publika källa verifierades 2026-12-01: **två poster**, med ID `1793368104770` och `1792664111609`. Båda posterna och deras WebP-bilder är kopierade lokalt. Titel, datum, tid, pris, platser, beskrivning, ingress och ordning bevaras. En post är märkt ”fullbokad” i titeln, den andra har ett passerat datum. Dessa uppgifter ändras eller filtreras inte automatiskt i denna tekniska migrering. Källans ”platser” är inte verifierad aktuell tillgänglighet. Originalets bokningsknapp är bevarad; kapacitetskontroll har inte införts.

Listans presentation delas med Vite/Aktuellt genom `NewsListing`. Detaljsidorna återanvänder befintliga `blob`-klasser, bilder och HTML-sanitizer. ID:n bevaras i URL:erna. Datum/tid, pris, platsantal och unika ID:n valideras vid build; bara publika fält förs vidare. Sidtitel, beskrivning, canonical, Open Graph, språk och noindex förrenderas. Saknade ID:n får HTTP 404 i lokal Astro-preview; extern hosting är inte verifierad.

**Boka plats** fyller i vald provnings datum, tid, titel och bokningstyp. Headerns **Boka** öppnar vanlig bordsbokning med tomma datum-/tidsfält även på en provningssida. Utskicken är fortsatt blockerade av `previewOnly`; ingen backend, databas eller extern tjänst har ändrats. Det nya CMS:et redigerar ännu inte provningar; ändring i JSON kräver ny build.

Kontroller: `node --test qa/tastings-contract.test.mjs`, `node qa/tastings-states.mjs` och Playwright-skriptet `qa/astro-tastings.mjs`. De verifierar dataintegritet, sanering, tom källa, isolerad femposters-sidindelning, jämförelse mot sparad Vite-referens på 1440/390 px, båda detaljsidorna, förval, säkert testutskick, fokusåtergång, mobilmeny, no-JavaScript och 404. Isolerade testposter förs aldrig till riktiga innehållsfiler. Bilder/resultat: `../astro-tastings-checks/`. Safari/Firefox och verkliga mobiler återstår.
