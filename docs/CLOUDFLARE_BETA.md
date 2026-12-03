# Skyddad beta och publicering

Betan finns på [august-bistro-beta.antwreger.workers.dev](https://august-bistro-beta.antwreger.workers.dev). CMS finns under `/ab-admin-portal/`. Cloudflare Access och Worker kontrollerar åtkomst till sajten. Betan har `noindex` och bokningar är i testläge.

## Åtkomst

- **GitHub.** Kodrepot `antwreger/august_bistro_static` och det privata innehållsrepot `antwreger/august_bistro_beta_content`. Förvaltaren behöver kunna granska Actions-loggar och hantera workflowet i innehållsrepot.
- **Cloudflare.** Åtkomst till Workern `august-bistro-beta`, Access-konfigurationen och möjlighet att rotera dess hemligheter. Använd en separat behörighet för drift. `BETA_ADMIN_EMAIL` styr i dag vilket Access-konto Workern accepterar.
- **Hemligheter.** Workern använder `ACCESS_AUD`, `BETA_ADMIN_EMAIL`, `CMS_SESSION_SECRET` och `GITHUB_CONTENT_TOKEN`. GitHub-nyckeln behöver Contents och Actions för det privata innehållsrepot. Actions använder `CLOUDFLARE_BETA_DEPLOY_TOKEN` för att läsa Worker-inställningar och driftsätta betan. Avgränsa driftnyckeln till betans Worker. Bevara värden i tjänsternas secret storage.

## Publicera och verifiera

Kodrepot har endast `main`. Alla frontend- och designändringar görs där. Workflowet läser aktuell commit på `main` en gång och använder sedan dess fullständiga commit-ID under hela bygget. Den tidigare variabeln `BETA_CODE_COMMIT` används inte längre. Innehållsgrenen är separat från kodbranchen.

1. **Spara** i CMS skapar en revision i det privata repot. **Publicera** registrerar den valda innehållscommiten och dess fingeravtryck och startar Actions. Workflowet låser kodens fullständiga commit-ID från kodrepots `main`.
2. Mallens hem är [publish-beta.yml](../cloudflare/content-repository/publish-beta.yml). Den installerade filen ligger på `.github/workflows/publish-beta.yml` i det privata innehållsrepot. Ändringar i mallen behöver införas där innan de påverkar drift.
3. Båda lägena bygger från låst innehåll. Den uppdaterade mallen läser Worker-versionens aktuella jämförelsetal även vid `validate_only`. Det läget kräver samma driftbehörighet för läsningen och gör ingen deployment. Använd en giltig innehålls-SHA och dess fingeravtryck. En riktig publicering kräver också den aktuella publiceringsbegäran.
4. Kontrollera CMS-status och relevant publik sida. Vid fel, läs den matchande Actions-körningen. Bygg- och valideringsfel lämnar föregående driftsättning aktiv. Större avsiktlig nyhetsminskning kräver godkännande av de exakta före- och efterantalen.

Senast verifierade publicering vid genomgången 2026-12-03 var [47096829963](https://github.com/antwreger/august_bistro_beta_content/actions/runs/47096829963), med kod `00016c4` och innehåll `5f1e732`.

## Automatisk kodpublicering till Cloudflare

En push till kodrepots `main` startar Cloudflare-workflowet när `CLOUDFLARE_AUTODEPLOY` är `true`. GitHub Actions testar koden, bygger Astro och driftsätter den till den befintliga Worker-adressen med CMS-versionen som redan är publicerad. Kod- och innehållspublicering delar kö. CMS-knappen **Publicera ändringar** publicerar sparade innehållsändringar.

Använd en fine-grained GitHub-token med **Actions: Read and write** för endast `august_bistro_beta_content`. Lägg den som Actions-hemligheten `CLOUDFLARE_WORKFLOW_TOKEN` i kodrepot och sätt kodrepots Actions-variabel `CLOUDFLARE_AUTODEPLOY` till `true`. Den uppdaterade workflowmallen installeras på `dashboard-test` i innehållsrepot. **Run workflow** i kodrepots Cloudflare-workflow kan användas för att verifiera kopplingen före nästa push.

## Återställning

- **En post eller ett dokument.** Använd CMS-historiken, kontrollera jämförelsen och publicera separat. En flaska återställs individuellt. Meny, nyheter och provningar återställs som hela dokument.
- **Behåll aktuellt innehåll vid kodrollback.** Bygg den tidigare kodcommiten med den godkända aktuella innehållscommiten. Verifiera kompatibilitet och driftsätt först efter godkännande.
- **Snabb återgång i Cloudflare.** En äldre Worker-version innehåller både dåvarande kod och dåvarande webbplatsinnehåll. Det privata Git-repot påverkas inte. Kontrollera vilka uppgifter besökarna ser efter återgången.
- **Oberoende backup.** Spara det privata repots Git-historik, innehåll och media med åtkomstskydd. En oberoende backup och praktisk återläsning av driftinnehållet behöver verifieras före produktionsövergången.

## Tillfälligt tom dashboard

Den skyddade betan använder endast innehåll från `dashboard-test` under testperioden. Flaskor, meny, öppettider, kontaktuppgifter, nyheter och provningar kan börja tomma där. Testkopian sparar och publicerar till sin egen innehållsgren. Innehållsrepots `main` kan byggvalideras, medan driftsättningskontrollen spärrar publicering därifrån. Godkänd kod förs in på kodrepots `main` och dess verifierade commit används i betan.

Återgå till vanligt innehåll genom att publicera en godkänd innehållscommit från privata `main`. Testversionen bevarar den vanliga betans jämförelsetal, så att de ordinarie byggskydden kan användas direkt vid återgång. CMS-sessionen behöver öppnas på nytt när den aktiva grenen byts.
