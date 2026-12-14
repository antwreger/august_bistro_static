# August Bistro · Supabase

Läs först [styrdokumentet](docs/SUPABASE_MIGRATION.md), särskilt överlämningen, lokal start och D3. Senaste produktbesluten där gäller för migrationsgrenen när äldre instruktioner i AGENTS.md och README.md beskriver betans Git-flöde.

- Arbeta i `work/site` på `migration/supabase`. Kontrollera `git status -sb` före arbete. D1 och D2 är klara lokalt. Nästa uppdrag är D3, publik läsning från Supabase.
- Behåll design, komponenter och URL:er. Varje CMS-åtgärd sparas och publiceras separat. Ingen global sparknapp eller publiceringsknapp.
- Använd isolerad lokal miljö och syntetiska data. Inga hemligheter, kunddata eller riktiga utskick. Rör inte produktion, beta, Neat eller DNS. Ingen ny betaltjänst, backupimplementation, push, driftsättning eller merge till main.
- Återanvänd befintliga kontroller. Uppdatera styrdokumentet och redovisa kort resultat, kvarvarande problem och nästa steg. Committa på uppdrag.
