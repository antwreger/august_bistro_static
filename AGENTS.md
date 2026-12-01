# August Bistro Static – Project Instructions

## 1. Bakgrund

August Bistro Static är en separat vidareutveckling av August Bistro 2.0, baserad på branchen Design Revision.

Den befintliga versionen innehåller en uppdaterad design och ett förbättrat användargränssnitt, men använder fortfarande den tidigare backendarkitekturen och databasberoende innehållshanteringen.

Projektet ska moderniseras tekniskt utan att förlora den befintliga visuella identiteten, funktionaliteten eller användarupplevelsen.

Projektet utvecklas isolerat från den befintliga produktionsmiljön och ska först lanseras som en privat betaversion för kunden.

## 2. Projektmål

- Statisk generering av den publika hemsidan.
- Utmärkt teknisk SEO från början.
- Hög prestanda och god tillgänglighet.
- Eliminering av traditionell serverdrift.
- Eliminering av behovet av en separat innehållsdatabas.
- Robust och versionshanterad innehållslagring.
- Enkel och säker administration för restaurangpersonalen.
- Minimala löpande driftkostnader.
- Låg teknisk komplexitet och hög underhållbarhet.
- En arkitektur som kan återanvändas i framtida kundprojekt inom Atreb.

## 3. Målarkitektur

Följande teknikstack är utgångspunkten:

- Astro som huvudsakligt frontendramverk.
- Static Site Generation som standard för publika sidor.
- React för komponenter som behöver klientinteraktivitet.
- JSON och Markdown för strukturerad innehållslagring.
- GitHub för versionshantering av kod och innehåll.
- Befintligt anpassat React-CMS som administrativt gränssnitt.
- Cloudflare Pages för statisk hosting.
- Cloudflare Workers för nödvändiga serverless-funktioner.
- Resend som preliminär tjänst för e-postleverans.
- Cloudflare Turnstile som preliminär lösning för spamskydd.

Exakta tjänsteval ska verifieras när respektive utvecklingsfas påbörjas.

Introducera inte ytterligare ramverk, tjänster eller beroenden utan ett tydligt motiverat behov.

Den publika hemsidan ska inte vara beroende av ett aktivt API, CMS eller en fungerande databas för att kunna visa publicerat innehåll.

## 4. Design och användarupplevelse

Den befintliga designen från Design Revision ska bevaras.

Återanvänd befintliga:

- React-komponenter.
- CSS och designsystem.
- Typografi.
- Färgpalett.
- Layout och spacing.
- Animationer.
- Responsiva anpassningar.
- Interaktionsmönster.
- Affärslogik.

Gör inga oombedda visuella förändringar.

Migreringen är i första hand teknisk. Eventuella designförändringar ska behandlas som separata arbetsuppgifter.

Verifiera att funktionalitet och visuellt resultat överensstämmer med ursprungsversionen efter varje relevant migrationsfas.

## 5. Astro och rendering

Använd Astros statiska generering och islands-arkitektur.

Förrendera publikt innehåll vid build time.

Använd React selektivt för funktioner som kräver klientinteraktivitet, exempelvis:

- Sökning och filtrering.
- Whiskey- och romkataloger.
- Expanderbara produktkort.
- Bokningsformulär.
- Interaktiv navigation där det behövs.
- CMS-dashboard.

Undvik att kapsla in hela den befintliga React-applikationen i en enda klientrenderad komponent.

Centralt innehåll ska finnas i den genererade HTML-koden även när JavaScript är avstängt.

Befintliga komponenter som använder webbläsarspecifika API:er ska hanteras korrekt vid statisk förrendering.

## 6. SEO

SEO är ett obligatoriskt arkitekturkrav och ska beaktas i samtliga relevanta utvecklingsfaser.

Implementera:

- Fullständigt förrenderad HTML för publika sidor.
- Semantisk HTML.
- Korrekt rubrikhierarki.
- Unika sidtitlar och metabeskrivningar.
- Canonical URLs.
- XML-sitemap.
- Robots.txt.
- Open Graph-metadata.
- Strukturerad data i JSON-LD.
- Relevant Restaurant-schema enligt Schema.org.
- Konsekventa företagsuppgifter för lokal SEO.
- Korrekta interna länkar.
- Beskrivande alt-texter.
- Korrekt språkdeklaration.
- Korrekt hantering av 404-sidor och HTTP-statuskoder.

Bevara befintliga publika URL:er där det är möjligt.

Dokumentera nödvändiga URL-förändringar och implementera permanenta 301-omdirigeringar inför produktionssättning.

Matmenyer, dryckesmenyer och katalogernas huvudsakliga innehåll ska vara indexerbara som HTML.

Undvik duplicerat innehåll och onödiga indexerbara filterkombinationer.

Strukturerad data får inte innehålla påhittade företagsuppgifter, recensioner eller annan information som inte kan verifieras.

Betamiljön och CMS:et får inte indexeras av sökmotorer.

## 7. Prestanda och tillgänglighet

Prioritera:

- Minimal mängd klient-JavaScript.
- Selektiv hydrering.
- Optimerade och responsiva bilder.
- Effektiv fontladdning.
- Stabil layout.
- Effektiv cachehantering.
- Begränsat antal externa beroenden.
- Tangentbordsnavigation.
- Tillgängliga formulär och interaktiva komponenter.
- Respekt för prefers-reduced-motion.

Eftersträva WCAG 2.2 AA.

Eftersträva följande Core Web Vitals vid 75:e percentilen av verkliga sidbesök:

- LCP ≤ 2,5 sekunder.
- INP ≤ 200 millisekunder.
- CLS ≤ 0,1.

Använd Lighthouse som ett diagnostiskt verktyg och eftersträva minst 95 i Performance och 100 i SEO under representativa testförhållanden.

Optimera inte enbart för Lighthouse-poäng. Verklig användarupplevelse är viktigare.

## 8. Innehållslagring

Ersätt databasberoende innehåll med strukturerade, versionshanterade innehållsfiler.

Kartlägg samtliga befintliga innehållstyper innan lagringsmodellen fastställs.

Detta omfattar bland annat:

- Whiskey.
- Rom.
- Övrig dryck.
- Matmenyer.
- Aktuellt.
- Evenemang.
- Öppettider.
- Kontaktuppgifter.
- Bilder och media.
- Övrigt CMS-hanterat innehåll.

Använd stabila unika ID:n för individuella innehållsobjekt.

Överväg separata JSON-filer för individuella katalogobjekt för att möjliggöra säker redigering, historik och återställning.

Använd tydliga innehållsscheman och automatisk validering vid skrivning och build.

Mediahantering ska utformas med hänsyn till filstorlek, versionshantering, prestanda och repositoryts långsiktiga storlek.

## 9. Whiskey- och romkataloger

Bevara samtliga befintliga funktioner och datafält.

Detta inkluderar:

- Sökning.
- Kategorisering.
- Filtrering.
- Antal filtrerade produkter.
- Expanderbara produktkort.
- Produktinformation.
- Responsivt beteende.
- Tangentbordsinteraktion.

Katalogerna ska fungera utan ett aktivt backend-API.

Sökning och filtrering ska kunna utföras lokalt i webbläsaren.

Grundinnehållet ska förrenderas för SEO och tillgänglighet.

Lösningen ska kunna hantera växande kataloger utan orimlig försämring av prestanda.

## 10. CMS

Bevara det befintliga administrativa gränssnittet och personalens arbetsflöde så långt det är möjligt.

Ersätt den befintliga databasbaserade lagringsmekanismen med säker Git-baserad innehållshantering via serverless-funktioner eller annan motiverad lösning.

CMS:et ska stödja:

- Säker autentisering.
- Server-side-behörighetskontroll.
- Individuell redigering av innehåll.
- Skapande och radering av innehåll.
- Validering av data.
- Tydlig spar- och publiceringsstatus.
- Hantering av misslyckade sparningar.
- Versionshistorik.
- Återställning av tidigare innehåll.
- Skydd mot samtidiga ändringar.
- Skydd mot oavsiktlig massradering.

GitHub-credentials och andra hemligheter får aldrig exponeras i klientkoden.

Undvik sparmekanismer där en hel katalog raderas och återskapas vid redigering av ett individuellt objekt.

En ändring av en enskild flaska ska inte kunna påverka orelaterade katalogobjekt.

Inför skydd mot oväntade förändringar av katalogernas storlek.

En misslyckad byggprocess får inte ersätta den senaste fungerande publika versionen.

## 11. Bokningsformulär

Det befintliga bokningssystemet fungerar huvudsakligen som ett formulär som skickar bokningsförfrågningar till restaurangens e-postadress.

Bevara formulärets befintliga design och funktionalitet.

Ersätt traditionell backend med en minimal serverless-funktion.

Implementera:

- Server-side-validering.
- Spamskydd.
- Rate limiting.
- Säker e-postleverans.
- Korrekt hantering av fel.
- Skydd mot oavsiktliga dubbla utskick.
- Tydlig återkoppling till besökaren.
- GDPR-anpassad hantering av personuppgifter.

En skickad bokningsförfrågan får inte presenteras som en bekräftad bokning.

Verifiera om den tidigare backenden sparar bokningsförfrågningar eller utför andra relevanta funktioner innan den avvecklas.

Personuppgifter får aldrig lagras i Git-repositoryt.

Undvik onödig lagring av personuppgifter i loggar.

Betamiljön får inte skicka riktiga bokningsförfrågningar till restaurangen.

## 12. Säkerhet och driftsäkerhet

Tillämpa principen om minsta möjliga behörighet.

Samtliga hemligheter ska hanteras server-side via säkra miljövariabler eller motsvarande secret management.

Implementera:

- Säkra administrativa endpoints.
- Validering av samtliga skrivoperationer.
- Skydd mot obehöriga ändringar.
- Relevant säkerhetskonfiguration och HTTP-headers.
- Versionshantering av innehåll.
- Oberoende säkerhetskopiering.
- Dokumenterad återställningsprocess.
- Atomisk publicering.
- Möjlighet till rollback.

Git-historik är ett viktigt skydd men ska inte betraktas som den enda säkerhetskopian.

Publicerat innehåll ska fortsätta fungera även om GitHub, CMS eller bokningshanteringen tillfälligt är otillgängliga.

## 13. Miljöer

Upprätthåll tydlig separation mellan:

- Lokal utvecklingsmiljö.
- Betamiljö.
- Framtida produktionsmiljö.

Betamiljön ska:

- Vara åtkomstskyddad.
- Vara försedd med noindex.
- Använda separat innehållslagring.
- Använda separata credentials.
- Inte kunna modifiera produktionsdata.
- Inte skicka riktiga bokningsförfrågningar.
- Kunna testas av restaurangpersonalen.

Befintlig produktionsmiljö ska fortsätta fungera oförändrad under hela utvecklingsperioden.

Gör inga förändringar i originalrepositoryt, DigitalOcean, DNS eller augustbistro.se utan uttryckligt godkännande.

## 14. Migrering och dataintegritet

Utgå inte från att den kopierade kodbasen innehåller aktuella produktionsdata.

Verifiera datakällor innan en framtida innehållsmigrering genomförs.

Inventera och jämför innehåll före och efter migrering.

Kontrollera bland annat:

- Antal innehållsobjekt.
- Unika ID:n.
- Obligatoriska fält.
- Relationer mellan innehåll.
- Bilder och media.
- Specialtecken och svenska tecken.
- Befintliga URL:er.

Ingen befintlig backend eller databas ska avvecklas innan motsvarande funktionalitet har ersatts, verifierats och godkänts.

Inför produktionssättning ska det finnas en plan för slutlig innehållssynkronisering och återställning av den tidigare produktionsmiljön.

## 15. Kodkvalitet och underhåll

Prioritera tydlig och lättbegriplig kod framför avancerade abstraktioner.

Undvik:

- Overengineering.
- Onödiga beroenden.
- Duplicerad affärslogik.
- Omotiverade refaktoreringar.
- Omfattande förändringar utanför aktuell arbetsuppgift.
- Onödiga infrastrukturtjänster.

Projektet ska kunna underhållas långsiktigt med AI-assisterad utveckling.

Dokumentera viktiga arkitekturbeslut, miljövariabler, installation, utvecklingsflöde, deployment och återställning.

Håll dokumentationen koncis och uppdaterad.

## 16. Arbetsmetod och resurseffektivitet

Projektet ska genomföras i små, tydligt avgränsade och verifierbara faser.

För varje arbetsuppgift:

1. Läs relevanta delar av AGENTS.md.
2. Inspektera endast kod och dokumentation som är relevanta för aktuell uppgift.
3. Gör minsta nödvändiga förändring.
4. Verifiera resultatet med relevanta tester.
5. Sammanfatta ändringar, testresultat, risker och kvarvarande arbete.
6. Avsluta när den uttryckligen beställda uppgiften är färdig.

Fortsätt aldrig automatiskt till nästa utvecklingsfas.

Undvik upprepade fullständiga analyser av repositoryt.

Undvik långa teoretiska redogörelser och omfattande dokumentation utan praktiskt värde.

Skapa och underhåll en kortfattad docs/PROJECT_STATUS.md med aktuellt projektläge, genomförda faser, viktiga beslut, blockerare och nästa rekommenderade arbetsuppgift.

Syftet är att minimera behovet av att återläsa hela projektet i framtida AI-sessioner.

Gör inga commits eller pushar utan uttrycklig instruktion.

## 17. Övergripande utvecklingsfaser

Fas 1: Avgränsad teknisk inventering och migrationsplan.

Fas 2: Etablering av Astro och migrering av en representativ publik sida.

Fas 3: Migrering av resterande publika sidor, routing och gemensamma komponenter.

Fas 4: Statisk innehållslagring och katalogfunktionalitet.

Fas 5: CMS, autentisering och Git-baserad publicering.

Fas 6: Serverless-bokningsformulär.

Fas 7: SEO-verifiering, prestanda, säkerhet och regressionstester.

Fas 8: Deployment till isolerad betamiljö.

Fas 9: Kundtest och korrigeringar.

Fas 10: Produktionsmigrering, slutlig innehållssynkronisering och rollback-plan.

Varje fas kräver en separat arbetsinstruktion.
