# August Bistro · Supabase

Läs först [styrdokumentet](docs/SUPABASE_MIGRATION.md), särskilt överlämningen, lokal start och D3. Detta är den enda versionen av August Bistro. Senaste produktbesluten där gäller när äldre instruktioner i AGENTS.md och README.md beskriver betans Git-flöde.

- Arbeta i `~/Documents/august-bistro/site` på `main` (GitHub `antwreger/august_bistro_static`). Kontrollera `git status -sb` och `git pull` före arbete. Arbeta aldrig i den gamla betan eller i arkiverade kopior. D1 och D2 är klara lokalt. Nästa uppdrag är D3, publik läsning från Supabase.
- Behåll design, komponenter och URL:er. Varje CMS-åtgärd sparas och publiceras separat. Ingen global sparknapp eller publiceringsknapp.
- Använd isolerad lokal miljö och syntetiska data. Inga hemligheter, kunddata eller riktiga utskick. Rör inte produktion, beta, Neat eller DNS. Ingen ny betaltjänst, backupimplementation, push eller driftsättning utan uppdrag.
- Återanvänd befintliga kontroller. Uppdatera styrdokumentet och redovisa kort resultat, kvarvarande problem och nästa steg. Committa på uppdrag.
